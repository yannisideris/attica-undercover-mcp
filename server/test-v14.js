import { randomUUID } from "node:crypto";
import { buildStartTextV14, openMissionV14, validatePlanV14, parseClocks, decodeKeyV14 } from "./generator_v14.js";
import { data } from "./generator.js";
import { MISSIONS_V14 } from "./missions_v14.js";

const failures = [];
const lens = [];
const seen = new Map();
for (let n = 0; n < 500; n++) {
  const t = buildStartTextV14(randomUUID());
  lens.push(t.length);
  if (!t.startsWith("SEALED SYSTEM PROMPT FOR ATTICA UNDERCOVER")) failures.push("start");
  if (/sealed in this file|sealed director|DOSSIER/.test(t)) failures.push("v13 dossier wording left in start text");
  if ((t.match(/\nMISSION [123]: /g) || []).length !== 3) failures.push("trio count");
  if (/PRIVATE GM DOSSIER|UNDERCURRENT:|WILDCARD:/.test(t)) failures.push("private material in start text");
  const seeds = t.match(/- Character \d: (woman|man)/g) || [];
  if (seeds.length !== 3 || !seeds.some((s) => s.endsWith("woman"))) failures.push("casting seeds");
  const key = /MISSION KEY: (\S+)/.exec(t)[1];
  const parts = decodeKeyV14(key);
  if (new Set(parts.map((mi) => MISSIONS_V14[mi].category)).size !== 3) failures.push("trio categories not distinct");
  for (const k of [1, 2, 3]) {
    const brief = openMissionV14(key, k);
    const title = new RegExp(`\\nMISSION ${k}: ([^\\n]+)`).exec(t)[1].trim();
    if (!brief.includes(`MISSION ${k}: ${title}`)) failures.push("brief/title mismatch " + title);
    for (const s of ["TRUTH", "CLOCKS", "seal_mission_plan"]) if (!brief.includes(s)) failures.push("brief lacks " + s);
    if (openMissionV14(key, k) !== brief) failures.push("brief not deterministic");
    seen.set(title, (seen.get(title) || 0) + 1);
  }
}
if (seen.size < 60) failures.push("too few distinct missions drawn: " + seen.size);

// v14 catalogue = original Missions Document text, not the later edited data.js text.
if (MISSIONS_V14.length !== 72 || new Set(MISSIONS_V14.map((m) => m.title)).size !== 72) failures.push("v14 catalogue: 72 unique titles");
if (new Set(MISSIONS_V14.map((m) => m.category)).size !== 9) failures.push("v14 catalogue: 9 categories");
const byTitle = (re) => MISSIONS_V14.find((m) => re.test(m.title))?.description || "";
if (!/Athens Metro tunnels/.test(byTitle(/Metro/)) || /supplied/.test(byTitle(/Metro/))) failures.push("v14 Metro text is not the original");
if (/mezzanine/.test(byTitle(/Kifissia High-End/))) failures.push("v14 Kifissia club text is not the original");
if (!/Sepolia/.test(MISSIONS_V14.map((m) => m.title).join("|"))) failures.push("v14 Sepolia title missing");

// Every mission: the brief carries its full public description verbatim and
// nothing from the old private dossiers (mission_blocks) reaches the GM.
const nlz = (s) => String(s).replace(/\r\n?/g, "\n").trim();
const privateLines = new Set();
for (const m of data.missions) {
  const pub = nlz(m.description);
  for (const block of data.mission_blocks[m.title] || []) {
    for (const line of nlz(block).split("\n")) {
      const l = line.trim();
      if (l.length >= 40 && !pub.includes(l) && !/^MISSION \d|^Category:|^Public description/.test(l)) privateLines.add(l);
    }
  }
}
const all = MISSIONS_V14.map((_, i) => i);
for (let i = 0; i < all.length; i += 3) {
  const trio = [all[i], all[(i + 1) % all.length], all[(i + 2) % all.length]];
  const key = "AU14-" + trio.map((n) => n.toString(36)).join("-");
  trio.forEach((mi, k) => {
    const brief = openMissionV14(key, k + 1);
    const m = MISSIONS_V14[mi];
    if (!brief.includes(nlz(m.description))) failures.push("brief lacks full public description: " + m.title);
    for (const l of privateLines) if (brief.includes(l)) { failures.push("dossier text leaked into brief: " + m.title); break; }
  });
}
const sample = buildStartTextV14("leak-check");
for (const l of privateLines) if (sample.includes(l)) { failures.push("dossier text leaked into start text"); break; }

let bad = false;
try { openMissionV14("AU14-zz", 1); } catch { bad = true; }
if (!bad) failures.push("malformed key accepted");

if (!validatePlanV14("TRUTH: short", "A | 4 | x\nB | 6 | y")) failures.push("short plan accepted");
const plan = "TRUTH: the cleaner runs it.\nGROUND: 1 gate, 2 dock, 3 lab.\nCAST: Maria, Bakalis.\nLEVERAGE: ledger in flour sack.\nTURN: Maria offers a deal.\nOUTCOMES: full success = lab burnt and ledger taken." + " detail".repeat(80);
for (const none of [undefined, "", "none"]) if (validatePlanV14(plan, none)) failures.push("plan without clocks rejected: " + JSON.stringify(none));
if (validatePlanV14(plan, "Only one | 4 | x")) failures.push("plan with one clock rejected");
if (!validatePlanV14(plan, "a clock with no segments")) failures.push("malformed clock line accepted");
if (!validatePlanV14("TRUTH: the cleaner runs it." + " detail".repeat(80), "")) failures.push("plan without OUTCOMES accepted");
const sampleBrief = openMissionV14("AU14-0-1-2", 1);
if (/e\.g\.|for example|Example:|Three to six|Two to four|guard|camera|courier/i.test(sampleBrief)) failures.push("brief still has examples or fixed counts");
if (validatePlanV14(plan, "Delivery run | 6 | stash leaves\n- Alert | 4 | hunted")) failures.push("good plan rejected: " + validatePlanV14(plan, "Delivery run | 6 | stash leaves\n- Alert | 4 | hunted"));
const clocks = parseClocks("1. Delivery run | 6 | stash leaves | by scooter\nnonsense line\nAlert | 99 | x");
if (clocks.length !== 1 || clocks[0].onFull !== "stash leaves | by scooter") failures.push("clock parsing");

if (failures.length) { console.error([...new Set(failures)].join("\n")); process.exit(1); }
console.log(`v14 OK — 500 games, ${seen.size} distinct missions, start text chars min/avg/max:`, Math.min(...lens), Math.round(lens.reduce((a, b) => a + b) / lens.length), Math.max(...lens));
