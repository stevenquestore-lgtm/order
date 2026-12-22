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
