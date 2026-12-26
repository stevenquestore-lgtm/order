import http from "node:http";
import { URL } from "node:url";
import pg from "pg";

const { Pool } = pg;
const PORT = Number(process.env.PORT || 3000);
const PIXABAY_API_KEY = String(process.env.PIXABAY_API_KEY || "").trim();
const pool = process.env.DATABASE_URL ? new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSLMODE === "disable" ? false : { rejectUnauthorized: false },
  max: 3,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 5000
}) : null;

const GROUPS = [
  { id:"learning", label:"ЗНАНИЯ", terms:["science experiment demonstration","astronomy space documentary","educational physics experiment","how things work engineering"] },
  { id:"nature", label:"ПРИРОДА", terms:["wildlife documentary","ocean life underwater documentary","forest wildlife nature","birds of prey in nature"] },
  { id:"engineering", label:"ИНЖЕНЕРИЯ", terms:["robotics engineering demonstration","industrial machine process","bridge construction engineering","precision manufacturing process"] },
  { id:"travel", label:"МИР ВОКРУГ", terms:["world landmarks travel documentary","mountain landscape aerial","historic architecture city tour","underwater diving exploration"] },
  { id:"craft", label:"МАСТЕРСТВО", terms:["woodworking craft process","blacksmith metalworking process","pottery making craft","painting art process"] },
  { id:"sport", label:"СПОРТ И НАВЫКИ", terms:["athlete training technique","basketball skills training","football skills training","martial arts training technique"] },
  { id:"automotive", label:"АВТО И ТЕХНИКА", terms:["classic car restoration process","automotive engineering workshop","motorsport racing","motorcycle engineering maintenance"] },
  { id:"design", label:"ДИЗАЙН", terms:["industrial product design process","interior architecture design","3d printing design process","graphic art creative process"] }
];
const cache = new Map();
// Pixabay API terms require caching results for 24 hours.
const TTL = 24 * 60 * 60 * 1000;
const shuffle = a => { const x=[...a]; for(let i=x.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[x[i],x[j]]=[x[j],x[i]];} return x; };
const headers = {
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Methods":"GET, OPTIONS",
  "Access-Control-Allow-Headers":"content-type",
  "Content-Type":"application/json; charset=utf-8"
};
function send(res,status,body,extra={}) {
  res.writeHead(status,{...headers,...extra});
  res.end(JSON.stringify(body));
}
function selectVideo(hit, group) {
  const variants=Object.values(hit?.videos||{}).filter(v=>v&&typeof v.url==="string"&&v.url.startsWith("https://")&&Number(v.width)>0&&Number(v.height)>0);
  const hd=variants.filter(v=>Math.min(Number(v.width),Number(v.height))>=720&&Math.max(Number(v.width),Number(v.height))<=1920);
  if(!hd.length)return null;
  const portrait=hd.filter(v=>Number(v.height)>Number(v.width));
  const list=(portrait.length?portrait:hd).sort((a,b)=>Number(a.width)*Number(a.height)-Number(b.width)*Number(b.height));
  const v=list[list.length-1];
  return {id:String(hit.id),url:v.url,width:Number(v.width),height:Number(v.height),thumbnail:String(v.thumbnail||""),tags:String(hit.tags||"Pixabay video"),duration:Number(hit.duration||0),author:String(hit.user||"Pixabay creator"),source:String(hit.pageURL||"https://pixabay.com/videos/"),portrait:Number(v.height)>Number(v.width),category:group.id,categoryLabel:group.label};
}
async function queryPixabay(group,term,order,page) {
  const u=new URL("https://pixabay.com/api/videos/");
  u.searchParams.set("key",PIXABAY_API_KEY);u.searchParams.set("q",term);u.searchParams.set("lang","en");
  u.searchParams.set("safesearch","true");u.searchParams.set("per_page","200");u.searchParams.set("page",String(page));u.searchParams.set("order",order);
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),9000);
  try {
    const r=await fetch(u,{headers:{Accept:"application/json"},signal:controller.signal});
    if(!r.ok)throw new Error("Pixabay upstream HTTP "+r.status);
    const data=await r.json();
    return (Array.isArray(data.hits)?data.hits:[]).map(h=>selectVideo(h,group)).filter(v=>v&&v.duration>=30);
  } finally {clearTimeout(timer);}
}
async function feed(category,exclude,refresh) {
  const groups=category==="all"?shuffle(GROUPS).slice(0,5):[GROUPS.find(g=>g.id===category)].filter(Boolean);
  if(category!=="all"&&!groups.length)throw Object.assign(new Error("Неизвестный жанр ленты."),{status:400});
  // Cache the provider result by category, not by the caller's exclusion list.
  // Otherwise every scroll creates a fresh Pixabay request and defeats caching.
  const key=category;
  const saved=cache.get(key);
  if(!refresh&&saved&&saved.until>Date.now()){
    const videos=saved.body.videos.filter(v=>!exclude.has(v.id));
    return {...saved.body,videos,count:videos.length,cached:true};
  }
  if(!PIXABAY_API_KEY)throw Object.assign(new Error("PIXABAY_API_KEY is not configured"),{status:503});
  const jobs=groups.flatMap(g=>{
    const terms=category==="all"?[shuffle(g.terms)[0]]:shuffle(g.terms).slice(0,3);
    return terms.map((term,i)=>queryPixabay(g,term,i===2?"popular":"latest",1+Math.floor(Math.random()*3)));
  });
  const results=await Promise.allSettled(jobs);
  const selected=[];
  for(const r of results)if(r.status==="fulfilled")selected.push(...shuffle(r.value.filter(v=>!exclude.has(v.id))).slice(0,24));
  const unique=[...new Map(selected.map(v=>[v.id,v])).values()];
  if(!unique.length)throw Object.assign(new Error("Новые ролики пока недоступны. Повторите поиск позже."),{status:503});
  const body={videos:shuffle(unique).slice(0,120),categories:GROUPS.map(({id,label})=>({id,label})),activeCategory:category==="all"?null:category,cached:false,count:Math.min(unique.length,120),generatedAt:new Date().toISOString()};
  cache.set(key,{until:Date.now()+TTL,body});
  if(cache.size>100)cache.delete(cache.keys().next().value);
  const videos=body.videos.filter(v=>!exclude.has(v.id));
  return {...body,videos,count:videos.length};
}
const server=http.createServer(async(req,res)=>{
  const u=new URL(req.url,"http://localhost");
  if(req.method==="OPTIONS"){res.writeHead(204,headers);return res.end();}
  if(req.method==="GET"&&u.pathname==="/health")return send(res,200,{ok:true,service:"bloodchaos-api",databaseConfigured:!!pool,pixabayConfigured:!!PIXABAY_API_KEY});
  if(req.method==="GET"&&u.pathname==="/health/db"){
    if(!pool)return send(res,503,{ok:false,error:"DATABASE_URL is not configured"});
    try{const r=await pool.query("select 1 as ok");return send(res,200,{ok:r.rows[0]?.ok===1});}
    catch(e){return send(res,503,{ok:false,error:"Database connection failed"});}
  }
  if(req.method==="GET"&&u.pathname==="/api/tik-blood/feed"){
    try{
      const category=u.searchParams.get("category")||"all";
      const exclude=new Set((u.searchParams.get("exclude")||"").split(",").filter(Boolean).slice(0,100));
      const body=await feed(category,exclude,u.searchParams.get("refresh")==="1");
      return send(res,200,body,{"Cache-Control":"public, max-age=120, stale-while-revalidate=300"});
    }catch(e){return send(res,e.status||502,{error:e.message||"Feed unavailable"},{"Retry-After":e.status===429?"30":"8","Cache-Control":"no-store"});}
  }
  return send(res,404,{error:"Not found"});
});
server.listen(PORT,"0.0.0.0",()=>console.log("BLOODCHAOS API listening on "+PORT));
process.on("SIGTERM",async()=>{server.close();if(pool)await pool.end();process.exit(0);});
