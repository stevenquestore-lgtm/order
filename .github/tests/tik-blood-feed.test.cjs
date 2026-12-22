const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const html = read("bloodchaos-ban/app/src/main/assets/www/index.html");
const js = read("bloodchaos-ban/app/src/main/assets/www/tik-blood.js");
const edge = read("bloodchaos-ban/supabase/functions/tik-blood-feed/index.ts");
const css = read("bloodchaos-ban/app/src/main/assets/www/style.css");
const ids = ["all","automotive","sport","nature","travel","learning","engineering","craft","design"];
for (const id of ids) {
  if (id !== "all" && !edge.includes('id: "' + id + '"')) throw new Error("Missing feed group: " + id);
  if (!html.includes('data-tb-category="' + id + '"')) throw new Error("Missing category control: " + id);
}
if (!js.includes('feedRequestUrl.searchParams.set("category", activeCategory)')) throw new Error("Client does not pass selected category");
if (!edge.includes('searchParams.get("category")')) throw new Error("Edge Function does not read selected category");
if (!edge.includes("chosenGroup ? shuffle(group.terms).slice(0, 2)")) throw new Error("Category feed does not sample multiple terms");
if (!css.includes(".tb-category-strip button.is-active")) throw new Error("Category active state styling missing");
if (!js.includes("window.BCTikBloodSetCategory = setFeedCategory")) throw new Error("Category controller missing");
if (html.includes('id="tbPlayPause"')) throw new Error("Tik Blood pause overlay must be removed");
if (!js.includes('event.key === "ArrowRight"')) throw new Error("Keyboard navigation missing");
if (!js.includes('event.target.closest("button,a,input,textarea,select,[contenteditable=\\"true\\"]")')) throw new Error("Keyboard shortcuts must not steal focused control keys");
if (css.includes(".tb-play-toggle")) throw new Error("Tik Blood pause overlay styling must be removed");
if (js.includes('tbPlayPause')) throw new Error("Tik Blood runtime must not bind the removed pause control");
console.log("Tik Blood 2.0 feed checks passed: " + ids.length + " category states, server filtering, client routing and responsive UI.");


// Exit lifecycle: Tik Blood must stop its own feed, media and automatic pack transfer.
{
 const js=read("bloodchaos-ban/app/src/main/assets/www/tik-blood.js");
 const pack=read("bloodchaos-ban/app/src/main/assets/www/music-pack.js");
 const native=read("bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java");
 const css=read("bloodchaos-ban/app/src/main/assets/www/style.css");
 const cleanup=js.slice(js.indexOf("function deactivateFeed()"),js.indexOf("window.BCTikBloodCleanup"));
 if(!cleanup.includes("feedController.abort()"))throw new Error("Tik Blood exit must abort feed requests");
 if(!cleanup.includes("clearMedia(video)")||!cleanup.includes("clearMedia(standby)"))throw new Error("Tik Blood exit must release both video elements");
 if(!cleanup.includes("soundtrack.pause()")||!cleanup.includes('soundtrack.removeAttribute("src")'))throw new Error("Tik Blood exit must stop and release soundtrack audio");
 if(!cleanup.includes("Let an already-started verified download finish"))throw new Error("Tik Blood exit must let the app-owned offline music archive finish installing");
 if(!pack.includes("native.cancelTikBloodMusicPackDownload()")||!pack.includes("owner==='tikblood'")||!pack.includes("tikBloodDownloadGeneration++")||!pack.includes("requestGeneration!==tikBloodDownloadGeneration"))throw new Error("Music pack cancellation must be owner-scoped and invalidate pending setup");
 if(!native.includes("musicPackStartedByTikBlood")||!native.includes("cancelTikBloodMusicPackDownload()")||!native.includes("ensureMusicPackDownloadActive()"))throw new Error("Native music pack transfer must support cooperative cancellation");
 if(!css.includes("object-fit:cover!important"))throw new Error("Tik Blood video must fill the player without letterbox bars");
}


{
 const edge=read("bloodchaos-ban/supabase/functions/tik-blood-feed/index.ts");
 if(!edge.includes("const hdCandidates = candidates.filter(v =>"))throw new Error("Tik Blood must select HD variants first");
 if(!edge.includes("Math.max(Number(v.width), Number(v.height)) <= 1920"))throw new Error("Tik Blood HD selection must cap at Full HD");
 if(!edge.includes("hdCandidates[hdCandidates.length - 1]"))throw new Error("Tik Blood must choose the highest available HD rendition");
 if(!edge.includes("curated-v6-quality-min30|"))throw new Error("Tik Blood HD feed cache namespace must be refreshed");
}
