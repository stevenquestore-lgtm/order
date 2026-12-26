/* BLOODCHAOS · OWNER-ONLY TECHNICAL DIAGNOSTICS
 * Strict allowlist only: no UI text, URLs, account identifiers, credentials,
 * messages, form values, or arbitrary error text.
 */
(function () {
 'use strict';
 const MAX_QUEUE=60, BATCH_SIZE=20, MAX_EVENTS_PER_MINUTE=30;
 const FLUSH_INTERVAL_MS=15000, RETRY_INTERVAL_MS=30000;
 const schemas={
  'network.response':{category:['auth','profile','rest','functions','other'],method:['GET','POST','PUT','PATCH','DELETE'],status:'number',duration_ms:'number'},
  'network.error':{category:['auth','profile','rest','functions','other'],method:['GET','POST','PUT','PATCH','DELETE'],error_name:['AbortError','TimeoutError','TypeError','Error'],timeout:'boolean'},
  'network.probe':{state:['not_configured','reachable','service_error','timeout','connection_error'],http_status:'number',error_class:['none','timeout','dns_tls_cors_or_connection'],validated:'boolean',vpn:'boolean',transport:['wifi','cellular','vpn','ethernet','none']},
  'network.webview.failure':{category:['dns','tls','timeout','connect','http','other'],code:'number',http_status:'number',main_frame:'boolean'},
  'hikari.tts.response':{attempt:'number',status:'number',duration_ms:'number',bytes:'number',mime:['audio/mpeg','audio/wav','audio/ogg','audio/webm','other']},
  'hikari.tts.failure':{attempt:'number',status:'number',duration_ms:'number',error_name:['AbortError','TimeoutError','TypeError','Error']},
  'tik.feed.response':{status:'number',duration_ms:'number',count:'number'},
  'tik.feed.failure':{duration_ms:'number',error_name:['AbortError','TimeoutError','TypeError','Error']},
  'tik.media.state':{slot:['active','standby'],state:['loadstart','canplay','waiting','stalled','playing','ended','error'],ready_state:'number',network_state:'number',error_code:'number'},
  'app.visibility':{state:['visible','hidden']},
  'js.error':{error_name:['AbortError','TimeoutError','TypeError','ReferenceError','SyntaxError','Error']},
  'js.rejection':{error_name:['AbortError','TimeoutError','TypeError','ReferenceError','SyntaxError','Error']}
 };
 let client=null,ownerId=null,timer=0,busy=false,queue=[];
 let minuteStart=0,minuteCount=0,generation=0;
 function reset(){
  generation++;
  if(timer)clearTimeout(timer);
  timer=0;client=null;ownerId=null;queue=[];minuteStart=0;minuteCount=0;busy=false;
 }
 function clean(event,details){
  const schema=schemas[event];if(!schema)return null;
  const out={};if(!details||typeof details!=='object')return out;
  for(const [key,rule] of Object.entries(schema)){
   const value=details[key];
   if(rule==='number'&&Number.isFinite(Number(value)))out[key]=Math.max(0,Math.min(120000,Math.round(Number(value))));
   else if(rule==='boolean'&&typeof value==='boolean')out[key]=value;
   else if(Array.isArray(rule)&&rule.includes(value))out[key]=value;
  }
  return out;
 }
 function schedule(delay=FLUSH_INTERVAL_MS){
  if(timer||!client||!ownerId||!queue.length||document.hidden)return;
  timer=setTimeout(()=>{timer=0;void flush()},delay);
 }
 async function flush(){
  if(busy||!client||!ownerId||!queue.length)return false;
  const activeClient=client,activeOwner=ownerId,activeGeneration=generation;
  const batch=queue.splice(0,BATCH_SIZE);busy=true;
  try{
   const rows=batch.map(item=>({user_id:activeOwner,event:item.event,details:item.details,created_at:item.created_at}));
   const {error}=await activeClient.from('bc_admin_diagnostics').insert(rows);
   if(error)throw error;
   return true;
  }catch(_){
   if(generation===activeGeneration&&client===activeClient&&ownerId===activeOwner)queue=batch.concat(queue).slice(-MAX_QUEUE);
   return false;
  }finally{
   if(generation===activeGeneration){busy=false;if(queue.length)schedule(RETRY_INTERVAL_MS)}
  }
 }
 function log(event,details={}){
  if(!client||!ownerId)return false;
  const safe=clean(event,details);if(!safe)return false;
  const time=Date.now();
  if(!minuteStart||time-minuteStart>=60000){minuteStart=time;minuteCount=0}
  if(minuteCount>=MAX_EVENTS_PER_MINUTE)return false;
  minuteCount++;
  queue.push({event,details:safe,created_at:new Date(time).toISOString()});
  if(queue.length>MAX_QUEUE)queue.shift();
  if(queue.length>=BATCH_SIZE)void flush();else schedule();
  return true;
 }
 function configure(nextClient,userId,role){
  if(role!=='owner'||!nextClient||typeof nextClient.from!=='function'||typeof userId!=='string'||!userId){reset();return false}
  if(client!==nextClient||ownerId!==userId)reset();
  client=nextClient;ownerId=userId;
  if(queue.length)schedule();
  return true;
 }
 window.BloodChaosDiagnostics=Object.freeze({configure,log,flush,reset});
 window.addEventListener('error',event=>{
  const name=['AbortError','TimeoutError','TypeError','ReferenceError','SyntaxError'].includes(event?.error?.name)?event.error.name:'Error';
  log('js.error',{error_name:name});
 });
 window.addEventListener('bc:webview-network-error',event=>{
  const detail=event?.detail||{},code=Number(detail.code)||0,httpStatus=Number(detail.httpStatus)||0;
  const category=httpStatus>=400?'http':code===-2?'dns':code===-11?'tls':code===-8?'timeout':code===-6||code===-7?'connect':'other';
  log('network.webview.failure',{category,code,http_status:httpStatus,main_frame:detail.mainFrame===true});
 });
 window.addEventListener('unhandledrejection',event=>{
  const name=['AbortError','TimeoutError','TypeError','ReferenceError','SyntaxError'].includes(event?.reason?.name)?event.reason.name:'Error';
  log('js.rejection',{error_name:name});
 });
 document.addEventListener('visibilitychange',()=>{
  log('app.visibility',{state:document.hidden?'hidden':'visible'});
  if(!document.hidden&&queue.length)schedule(0);
 });
})();