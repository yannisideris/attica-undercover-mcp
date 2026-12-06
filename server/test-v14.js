import { randomUUID } from "node:crypto";
import { buildStartTextV14, openMissionV14, validatePlanV14, parseClocks, decodeKeyV14, DECKS } from "./generator_v14.js";
import { data } from "./generator.js";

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
  if (new Set(parts.map(([mi]) => data.missions[mi].category)).size !== 3) failures.push("trio categories not distinct");
  for (const k of [1, 2, 3]) {
    const brief = openMissionV14(key, k);
    const title = new RegExp(`\\nMISSION ${k}: ([^\\n]+)`).exec(t)[1].trim();
    if (!brief.includes(`MISSION ${k}: ${title}`)) failures.push("brief/title mismatch " + title);
    for (const s of ["UNDERCURRENT:", "PRESSURE:", "WHEN:", "WILDCARD:", "TRUTH", "CLOCKS", "seal_mission_plan"]) if (!brief.includes(s)) failures.push("brief lacks " + s);
    if (openMissionV14(key, k) !== brief) failures.push("brief not deterministic");
    seen.set(title, (seen.get(title) || 0) + 1);
  }
}
if (seen.size < 60) failures.push("too few distinct missions drawn: " + seen.size);

let bad = false;
try { openMissionV14("AU14-zz", 1); } catch { bad = true; }
if (!bad) failures.push("malformed key accepted");

if (!validatePlanV14("TRUTH: short", "A | 4 | x\nB | 6 | y")) failures.push("short plan accepted");
const plan = "TRUTH: the cleaner runs it.\nGROUND: 1 gate, 2 dock, 3 lab.\nCAST: Maria, Bakalis.\nLEVERAGE: ledger in flour sack.\nTURN: Maria offers a deal.\nOUTCOMES: full success = lab burnt and ledger taken." + " detail".repeat(80);
if (!validatePlanV14(plan, "Only one | 4 | x")) failures.push("one clock accepted");
if (validatePlanV14(plan, "Delivery run | 6 | stash leaves\n- Alert | 4 | hunted")) failures.push("good plan rejected: " + validatePlanV14(plan, "Delivery run | 6 | stash leaves\n- Alert | 4 | hunted"));
const clocks = parseClocks("1. Delivery run | 6 | stash leaves | by scooter\nnonsense line\nAlert | 99 | x");
if (clocks.length !== 1 || clocks[0].onFull !== "stash leaves | by scooter") failures.push("clock parsing");
for (const [d, cards] of Object.entries(DECKS)) if (cards.length < 6) failures.push("deck too small: " + d);

if (failures.length) { console.error([...new Set(failures)].join("\n")); process.exit(1); }
console.log(`v14 OK — 500 games, ${seen.size} distinct missions, start text chars min/avg/max:`, Math.min(...lens), Math.round(lens.reduce((a, b) => a + b) / lens.length), Math.max(...lens));
