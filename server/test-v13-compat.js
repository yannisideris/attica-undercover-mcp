// /mcp-v13 serves v14, but clients that cached the v13 tool list still call the v13 names.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createAtticaServerV14 } from "./server_v14.js";

const failures = [];
async function connect(opts) {
  const server = createAtticaServerV14(opts);
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  const c = new Client({ name: "t", version: "1" });
  await c.connect(b);
  return c;
}
const txt = (r) => r.content.map((x) => x.text).join("\n");

const fresh = await connect();
const legacy = await connect({ legacyV13: true });
const v14Tools = (await fresh.listTools()).tools.map((t) => t.name).sort().join(",");
const legacyTools = (await legacy.listTools()).tools.map((t) => t.name).sort().join(",");
if (v14Tools !== legacyTools) failures.push("legacy route lists different tools: " + legacyTools);
if (/dossier|initialize|record_mission/.test(legacyTools)) failures.push("legacy names visible");
const freshErr = await fresh.callTool({ name: "open_mission_dossier", arguments: { dossier_key: "AU14-0-1-2", mission_number: 1 } }).catch((e) => ({ isError: true, content: [{ text: e.message }] }));
if (!freshErr.isError) failures.push("legacy name callable on /mcp-v14");

const start = txt(await legacy.callTool({ name: "start_attica_undercover", arguments: {} }));
const key = /MISSION KEY: (\S+)/.exec(start)[1];
const runId = /run_id[^0-9a-f]*([0-9a-f-]{36})/i.exec(start)[1];
if (!/open_mission_dossier/.test(start)) failures.push("start text lacks the legacy hint");
const brief = txt(await legacy.callTool({ name: "open_mission_dossier", arguments: { dossier_key: key, mission_number: 2 } }));
if (!/TRUTH/.test(brief) || !/initialize_mission_state/.test(brief)) failures.push("legacy brief");
const plan = "TRUTH: the cleaner runs it.\nCAST: Maria at the bar, Bakalis upstairs.\nOUTCOMES: full success = ledger taken." + " detail".repeat(60) +
  "\n\nCLOCKS\nDelivery run | 6 | stash leaves by scooter\nAlert | 4 | the owner locks the stair";
const sealed = txt(await legacy.callTool({ name: "initialize_mission_state", arguments: { run_id: runId, mission_number: 2, state: plan } }));
if (!/Plan sealed/.test(sealed) || !/Delivery run/.test(sealed) || !/Alert/.test(sealed)) failures.push("legacy seal: " + sealed);
const tick = txt(await legacy.callTool({ name: "record_mission_event", arguments: { run_id: runId, event: "Maria saw the player at the stair.\nClocks: Alert +4" } }));
if (!/CLOCK FULL — Alert/.test(tick)) failures.push("legacy tick: " + tick);
const plain = txt(await legacy.callTool({ name: "record_mission_event", arguments: { run_id: runId, event: "The van left early." } }));
if (!/Recorded/.test(plain)) failures.push("legacy plain event");
const state = txt(await legacy.callTool({ name: "read_mission_state", arguments: { run_id: runId } }));
if (!/Maria saw the player at the stair\. \[clocks: Alert \+4\]/.test(state) || !/The van left early/.test(state) || /\| 6 \|/.test(state.split("CLOCKS")[0])) failures.push("state:\n" + state);
const roll = txt(await legacy.callTool({ name: "hidden_roll", arguments: { run_id: runId, what: "Maria spots him", dc: 12 } }));
if (!/vs DC 12/.test(roll)) failures.push("hidden_roll on legacy route");

if (failures.length) { console.error(failures.join("\n")); process.exit(1); }
console.log("v13 compat OK —", legacyTools);
