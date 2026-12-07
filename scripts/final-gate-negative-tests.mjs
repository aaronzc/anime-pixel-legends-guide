// Final artifact regressions: real isolated exports, real full smoke, mandatory proofs.
import { readFileSync, writeFileSync, readdirSync, existsSync, cpSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { parse, serialize, parseFragment } from "parse5";
import { blockTexts } from "./copy-truth.mjs";
const ROOT = process.cwd();
const OUT = join(ROOT, "out");
const outArg = process.argv.find((arg) => arg.startsWith("--output="));
const OUTPUT = outArg ? resolve(outArg.slice(9)) : null;
const injection = process.argv.find((arg) => arg.startsWith("--inject-proof-failure="))?.split("=")[1];
const attr = (node, name) => node.attrs?.find((a) => !a.prefix && !a.namespace && a.name === name)?.value;
function nodes(node, predicate, found = []) { if (predicate(node)) found.push(node); for (const child of node.childNodes || []) nodes(child, predicate, found); return found; }
function text(node) { return node.nodeName === "#text" ? node.value : (node.childNodes || []).filter((n) => n.nodeName !== "script" && n.nodeName !== "style").map(text).join(""); }
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
function digest(dir) { const h = createHash("sha256"); function walk(p) { for (const f of readdirSync(p, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name))) { const q=join(p,f.name); if(f.isDirectory())walk(q);else{h.update(q.slice(dir.length));h.update(readFileSync(q));} } } walk(dir); return h.digest("hex"); }
function page(dir, route) { return join(dir, "out", route === "/" ? "index.html" : `${route.slice(1)}.html`); }
function modifyPage(dir, route, change) { const p=page(dir,route); const before=readFileSync(p,"utf8"); const doc=parse(before); change(doc); const after=serialize(doc); if(after===before)throw Error("case is a no-op"); writeFileSync(p,after); }
function injectText(dir, content, raw = false) {
  if (raw) { const p=join(dir,"out/llms.txt"); writeFileSync(p,readFileSync(p,"utf8")+`\n${content}\n`); return; }
  modifyPage(dir,"/about",doc=>{const main=nodes(doc,n=>n.nodeName==="main")[0];if(!main)throw Error("main missing");const frag=parseFragment("<p data-final-probe='copy'></p>");const p=frag.childNodes[0];p.parentNode=main;p.childNodes=[{nodeName:"#text",value:content,parentNode:p}];main.childNodes.push(p);});
}
function proveText(dir, content, raw=false) { if(raw)return readFileSync(join(dir,"out/llms.txt"),"utf8").endsWith(`\n${content}\n`);const doc=parse(readFileSync(page(dir,"/about"),"utf8"));const p=nodes(doc,n=>n.nodeName==="p"&&attr(n,"data-final-probe")==="copy");return p.length===1&&text(p[0])===content; }
const cases=[];
function prose(id, content, error, raw=false, positive=false) { cases.push({id,positive,error,mutate:d=>injectText(d,content,raw),proof:d=>proveText(d,content,raw)}); }
for (const [id,s,err] of [
  ["r-dollar-end","The bundle costs 1234 R$.",/Robux amount/],
  ["r-dollar-comma","For 1234 R$, buy it.",/Robux amount/],
  ["r-dollar-attached","The bundle costs 1234 R$each.",/Robux amount/],
  ["thirteen-working","Thirteen active codes.",/code count/],
  ["twenty-working","Twenty active codes.",/code count/],
  ["dozen-working","A dozen reported working codes.",/code count/],
  ["bare-working-total","Twelve reported working.",/code count/],
  ["pass-total-which","All twenty-two are currently for sale, which is odd.",/game pass count/],
  ["pass-total-every","Every one of the twenty-two game passes costs Robux.",/game pass count/],
  ["gem-total-item","The reported Robux total is 10,000 Robux.",/Robux total/],
  ["robux-total-item","All five together cost 299 Robux.",/Robux total|not in the frozen payload/i],
  ["curly-dont","We don’t publish numbers.",/research-process denial/],
  ["curly-wont","We won’t guess the cash total.",/research-process denial/],
  ["no-subject-denial","Never guess the amounts.",/research-process denial/],
  ["plural-official","Use the official codes list.",/official code claim/],
  ["visible-double-entity","The game&apos;s menu.",/entity leak/],
]) prose(id,s,err);
prose("llms-cheapest-subject","VIP is the cheapest pass at 49 R$.",/cheapest/,true);
prose("llms-cheapest-price","The cheapest pass costs 49 R$.",/cheapest/,true);
for (const [id,s] of [
  ["valid-code-subset","The active launch code still redeems for Coins."],
  ["valid-pass-subset","VIP and INSTANT CREST ROLL are both listed on the official record."],
  ["valid-no-price","HATCH ALL is listed but not for sale in this store record."],
  ["valid-normal-apostrophe","The game's shop uses codes."],
]) prose(id,s,null,false,true);
for (const [key,value] of [["keywords","unofficial fan site"],["author","We do not publish numbers we cannot check"],["og:site_name","not affiliated with Roblox"],["og:image:alt","We won’t guess the cash total."]]) {
  cases.push({id:`meta-${key}`,error:/public copy|banned string/,mutate(dir){modifyPage(dir,"/about",doc=>{const head=nodes(doc,n=>n.nodeName==="head")[0];const fragment=parseFragment("<meta>");const node=fragment.childNodes[0];node.attrs=[{name:"name",value:key},{name:"content",value}];node.parentNode=head;head.childNodes.push(node);});},proof(dir){return nodes(parse(readFileSync(page(dir,"/about"),"utf8")),n=>n.nodeName==="meta"&&attr(n,"name")===key&&attr(n,"content")===value).length===1;}});
}
// Review A round v16: eight false passes found by independent review, each
// reproduced against a real export before it was fixed.
cases.push({id:"aggregate-postfix-total",error:/Robux amount|not in the frozen payload/i,mutate(dir){modifyPage(dir,"/game-passes",doc=>{const main=nodes(doc,n=>n.nodeName==="main")[0];if(!main)throw Error("main missing");const p=parseFragment("<p data-final-probe='agg-total'></p>").childNodes[0];p.parentNode=main;p.childNodes=[{nodeName:"#text",value:"All on-sale passes together would cost 9,999 R$.",parentNode:p}];main.childNodes.push(p);});},proof(dir){return blockTexts(readFileSync(page(dir,"/game-passes"),"utf8")).filter(s=>s.includes("would cost 9,999 R$")).length===1;}});
cases.push({id:"whole-list-relative-clause-count",error:/code count/,mutate(dir){modifyPage(dir,"/about",doc=>{const main=nodes(doc,n=>n.nodeName==="main")[0];const p=parseFragment("<p data-final-probe='count'></p>").childNodes[0];p.parentNode=main;p.childNodes=[{nodeName:"#text",value:"There are thirteen reported working codes that are listed below.",parentNode:p}];main.childNodes.push(p);});},proof(dir){const p=nodes(parse(readFileSync(page(dir,"/about"),"utf8")),n=>n.nodeName==="p"&&attr(n,"data-final-probe")==="count");return p.length===1&&text(p[0])==="There are thirteen reported working codes that are listed below.";}});
cases.push({id:"expired-faq-quantity",error:/code count/,mutate(dir){modifyPage(dir,"/codes",doc=>{const main=nodes(doc,n=>n.nodeName==="main")[0];const needle="each code redeems once per Roblox account";const targets=nodes(main,n=>n.nodeName==="#text"&&n.value.includes(needle)&&n.parentNode?.nodeName!=="script");if(targets.length<1)throw Error("wrong pristine control: "+targets.length);targets[0].value=targets[0].value.replace(needle,"Thirteen active codes.");});},proof(dir){return blockTexts(readFileSync(page(dir,"/codes"),"utf8")).filter(s=>s.includes("Thirteen active codes")).length>=1;}});
cases.push({id:"all-the-pass-count",error:/game pass count/,mutate(dir){modifyPage(dir,"/about",doc=>{const main=nodes(doc,n=>n.nodeName==="main")[0];const p=parseFragment("<p data-final-probe='passes'></p>").childNodes[0];p.parentNode=main;p.childNodes=[{nodeName:"#text",value:"All the four game passes are in this list.",parentNode:p}];main.childNodes.push(p);});},proof(dir){const p=nodes(parse(readFileSync(page(dir,"/about"),"utf8")),n=>n.nodeName==="p"&&attr(n,"data-final-probe")==="passes");return p.length===1&&text(p[0])==="All the four game passes are in this list.";}});
cases.push({id:"daily-cadence-promise",error:/cadence stamp|banned string/,mutate(dir){modifyPage(dir,"/codes",doc=>{const main=nodes(doc,n=>n.nodeName==="main")[0];const p=parseFragment("<p data-final-probe='cadence'></p>").childNodes[0];p.parentNode=main;p.childNodes=[{nodeName:"#text",value:"We re-check the codes daily.",parentNode:p}];main.childNodes.push(p);});},proof(dir){const p=nodes(parse(readFileSync(page(dir,"/codes"),"utf8")),n=>n.nodeName==="p"&&attr(n,"data-final-probe")==="cadence");return p.length===1&&text(p[0]).includes("re-check the codes daily");}});
cases.push({id:"cheapest-price-decoy",error:/cheapest|Robux amount/,mutate(dir){modifyPage(dir,"/about",doc=>{const main=nodes(doc,n=>n.nodeName==="main")[0];const p=parseFragment("<p data-final-probe='price'></p>").childNodes[0];p.parentNode=main;p.childNodes=[{nodeName:"#text",value:"At 49 R$, the cheapest pass costs 99 R$.",parentNode:p}];main.childNodes.push(p);});},proof(dir){const p=nodes(parse(readFileSync(page(dir,"/about"),"utf8")),n=>n.nodeName==="p"&&attr(n,"data-final-probe")==="price");return p.length===1&&text(p[0])==="At 49 R$, the cheapest pass costs 99 R$.";}});
cases.push({id:"cheapest-comparison-subject",error:/cheapest/,mutate(dir){modifyPage(dir,"/about",doc=>{const main=nodes(doc,n=>n.nodeName==="main")[0];const p=parseFragment("<p data-final-probe='subject'></p>").childNodes[0];p.parentNode=main;p.childNodes=[{nodeName:"#text",value:"VIP, compared with Hard Mode, is the cheapest pass at 65 R$.",parentNode:p}];main.childNodes.push(p);});},proof(dir){const p=nodes(parse(readFileSync(page(dir,"/about"),"utf8")),n=>n.nodeName==="p"&&attr(n,"data-final-probe")==="subject");return p.length===1&&text(p[0])==="VIP, compared with Hard Mode, is the cheapest pass at 65 R$.";}});
cases.push({id:"schema-caption-public-copy",error:/public copy/,mutate(dir){modifyPage(dir,"/about",doc=>{const head=nodes(doc,n=>n.nodeName==="head")[0];const script=parseFragment("<script type='application/ld+json' data-final-probe='caption'></script>").childNodes[0];script.parentNode=head;script.childNodes=[{nodeName:"#text",parentNode:script,value:JSON.stringify({"@context":"https://schema.org","@type":"WebPage",primaryImageOfPage:{caption:"We won’t guess the cash total."}})}];head.childNodes.push(script);});},proof(dir){const scripts=nodes(parse(readFileSync(page(dir,"/about"),"utf8")),n=>n.nodeName==="script"&&attr(n,"data-final-probe")==="caption");return scripts.length===1&&JSON.parse(scripts[0].childNodes.map(n=>n.value||"").join("")).primaryImageOfPage.caption==="We won’t guess the cash total.";}});
cases.push({id:"invented-price-in-pass-cell",error:/Robux amount/,mutate(dir){modifyPage(dir,"/game-passes",doc=>{const row=nodes(doc,n=>n.nodeName==="tr"&&(n.childNodes||[]).some(c=>c.nodeName==="th"&&text(c).includes("VIP")))[0];if(!row)throw Error("wrong pristine control: no row");const cells=(row.childNodes||[]).filter(n=>["td","th"].includes(n.nodeName));if(cells.length<2)throw Error("wrong pristine control: no price cell");cells[1].childNodes=[{nodeName:"#text",value:"9999 R$",parentNode:cells[1]}];});},proof(dir){return blockTexts(readFileSync(page(dir,"/game-passes"),"utf8")).filter(s=>s.includes("9999 R$")).length===1;}});
cases.push({id:"schema-nested-public-description",error:/public copy/,mutate(dir){modifyPage(dir,"/about",doc=>{const head=nodes(doc,n=>n.nodeName==="head")[0];const script=parseFragment("<script type='application/ld+json' data-final-probe='schema'></script>").childNodes[0];script.parentNode=head;script.childNodes=[{nodeName:"#text",parentNode:script,value:JSON.stringify({"@context":"https://schema.org","@type":"WebPage",publisher:{author:{description:"We won’t guess the cash total."}}})}];head.childNodes.push(script);});},proof(dir){const scripts=nodes(parse(readFileSync(page(dir,"/about"),"utf8")),n=>n.nodeName==="script"&&attr(n,"data-final-probe")==="schema");return scripts.length===1&&JSON.parse(scripts[0].childNodes.map(n=>n.value||"").join("")).publisher.author.description==="We won’t guess the cash total.";}});
cases.push({id:"valid-normal-encoded-apostrophe",positive:true,mutate(dir){const p=page(dir,"/about");const before=readFileSync(p,"utf8");const after=before.replace("</main>","<p data-final-probe='encoded'>The game&#x27;s menu uses codes.</p></main>");if(after===before)throw Error("encoded case is a no-op");writeFileSync(p,after);},proof(dir){const source=readFileSync(page(dir,"/about"),"utf8");const p=nodes(parse(source),n=>n.nodeName==="p"&&attr(n,"data-final-probe")==="encoded");return source.includes("game&#x27;s")&&p.length===1&&text(p[0])==="The game's menu uses codes.";}});
for(const hidden of [false,true]) cases.push({id:`tier-duplicate-${hidden}`,error:/duplicate declared image/,auditError:/duplicate declared image/,mutate(dir){modifyPage(dir,"/wiki",doc=>{const all=nodes(doc,n=>n.nodeName==="img"&&attr(n,"src")==="/media/listing-hero.png");if(all.length!==1)throw Error("expected one wiki listing hero");const image=all[0];const copy={...image,attrs:image.attrs.map(a=>({...a})),childNodes:[]};if(hidden)copy.attrs.push({name:"hidden",value:""});image.parentNode.childNodes.push(copy);});},proof(dir){return nodes(parse(readFileSync(page(dir,"/wiki"),"utf8")),n=>n.nodeName==="img"&&attr(n,"src")==="/media/listing-hero.png").length===2;}});
cases.push({id:"second-main",error:/exactly one main DOM/,mutate(dir){modifyPage(dir,"/codes",doc=>{const body=nodes(doc,n=>n.nodeName==="body")[0];const node=parseFragment("<main hidden></main>").childNodes[0];node.parentNode=body;body.childNodes.push(node);});},proof(dir){return nodes(parse(readFileSync(page(dir,"/codes"),"utf8")),n=>n.nodeName==="main").length===2;}});
for (const changedLabel of [true,false]) cases.push({id:`wrong-favicon-${changedLabel}`,error:/favicon SVG (?:identity|bytes)|ICON_VERSION|missing/,mutate(dir){const path=join(dir,"out/favicon.svg");const s=readFileSync(path,"utf8");const next=changedLabel?s.replace("Anime Pixel Legends Guide","Other Guide"):s.replace("#F4C542","#FF0000");if(next===s)throw Error("favicon case was a no-op");writeFileSync(path,next);},proof(dir){const buf=readFileSync(join(dir,"out/favicon.svg"));const mark=join(dir,"public/mark.svg");return !existsSync(mark)||hash(buf)!==hash(readFileSync(mark));}});
cases.push({id:"child-stale-icon-token",error:/icon cache URL/,mutate(dir){modifyPage(dir,"/modes",doc=>{for(const node of nodes(doc,n=>n.nodeName==="link"&&/icon/.test(attr(n,"rel")||""))){const h=node.attrs.find(a=>!a.namespace&&!a.prefix&&a.name==="href");if(h)h.value=h.value.replace(/\?v=.*$/,"?v=v-deadbeef");}});},proof(dir){return nodes(parse(readFileSync(page(dir,"/modes"),"utf8")),n=>n.nodeName==="link"&&/icon/.test(attr(n,"rel")||"")).every(n=>(attr(n,"href")||"").endsWith("v=v-deadbeef"));}});
if (injection === "missing") cases[0].proof = undefined;
if (injection === "false") cases[0].proof = () => false;
for(const c of cases)if(typeof c.proof!=="function"||typeof c.mutate!=="function")throw Error(`missing mandatory case proof: ${c.id}`);
const original=digest(OUT);
const temp=mkdtempSync(join(tmpdir(),"final-gates-"));
const report={declared:cases.length,results:[],baseline:null,restored:false};
function save(){if(OUTPUT){mkdirSync(resolve(OUTPUT,".."),{recursive:true});writeFileSync(OUTPUT,JSON.stringify(report,null,2));}}
function copy(name="repo"){const d=join(temp,name);rmSync(d,{recursive:true,force:true});mkdirSync(d,{recursive:true});for(const folder of ["src","scripts","public","out","docs"])cpSync(join(ROOT,folder),join(d,folder),{recursive:true});for(const file of ["package.json","package-lock.json","next.config.ts"])if(existsSync(join(ROOT,file)))cpSync(join(ROOT,file),join(d,file));mkdirSync(join(d,"node_modules"),{recursive:true});for(const dep of ["parse5","entities","css-tree","mdn-data","source-map-js"])cpSync(join(ROOT,"node_modules",dep),join(d,"node_modules",dep),{recursive:true});return d;}
function runGate(d,script){const r=spawnSync(process.execPath,[join(d,"scripts",script)],{cwd:d,encoding:"utf8",env:process.env});if(r.error||!Number.isInteger(r.status))throw Error("unreadable real smoke exit status");const output=`${r.stdout}\n${r.stderr}`;return {exit:r.status,output,failures:output.split("\n").filter(s=>s.startsWith("FAIL"))};}
function smoke(d){if(injection)console.log("COSTLY_SMOKE");return runGate(d,"static-smoke.mjs");}
let failed=false;
try{
  // Prove every case before invoking any expensive gate, including baseline.
  const prepared = cases.map((c, i) => {
    const d = copy(`case-${i}`);
    c.mutate(d);
    if (c.proof(d) !== true) throw Error(`case proof returned false: ${c.id}`);
    return { c, d };
  });
  const baseline=smoke(copy("baseline"));report.baseline={exit:baseline.exit,failures:baseline.failures};save();if(baseline.exit!==0)throw Error(`pristine full smoke failed: ${baseline.failures.join(" | ")}`);
  for(const {c,d} of prepared){const result=smoke(d);const audit=c.auditError?runGate(d,"media-footer-audit.mjs"):null;const passed=(c.positive?result.exit===0:result.exit!==0&&c.error.test(result.output))&&(!audit||(audit.exit!==0&&c.auditError.test(audit.output)));report.results.push({id:c.id,positive:!!c.positive,mutation_proved:true,exit:result.exit,audit_exit:audit?.exit??null,passed,failures:result.failures});save();if(!passed)failed=true;console.log(`${passed?"PASS":"FAIL"} ${c.id}: smoke exit ${result.exit} audit exit ${audit?.exit??null}`);if(!passed){console.log("  smoke FAIL lines:",JSON.stringify(result.failures.slice(0,4)));if(audit)console.log("  audit output:",JSON.stringify(audit.output.split("\n").filter(l=>l.startsWith("FAIL")).slice(0,4)));}}
  report.restored=digest(OUT)===original;if(!report.restored)throw Error("original export bytes changed");
}finally{rmSync(temp,{recursive:true,force:true});save();}
const passed=report.results.filter(r=>r.passed).length;console.log(JSON.stringify({declared:cases.length,ran:report.results.length,passed,restored:report.restored}));
if(failed||report.results.length!==cases.length)process.exitCode=1;
