// Playtest viewer for v14: downloads the latest sealed mission plans, clocks and
// world logs from the server and writes them as Markdown in state-review/ (git-ignored).
// Usage: node tools/show-states-v14.mjs [limit] [baseUrl]
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const limit = Number(process.argv[2]) || 5;
const base = process.argv[3] || "https://attica-undercover-mcp.onrender.com";
const token = readFileSync(join(root, ".admin-token"), "utf8").trim();

// No process.exit() after fetch: on Windows it trips a libuv assertion.
const res = await fetch(`${base}/admin/runs?v=14&limit=${limit}`, { headers: { "x-admin-token": token } });
const runs = res.ok ? await res.json() : null;
if (!res.ok) {
  console.error(`Request failed: ${res.status}`);
  process.exitCode = 1;
} else if (!runs.length) {
  console.log("No sealed v14 plans yet (the server keeps them only until its next restart).");
} else {
  const out = [`# Attica Undercover v14 — sealed plans (${new Date().toLocaleString("el-GR")})`, ""];
  for (const r of runs) {
    out.push(`## Mission ${r.missionNumber}${r.missionTitle ? " — " + r.missionTitle : ""}`);
    out.push(`run_id \`${r.runId}\` · sealed ${r.sealedAt} · ${(r.log || []).length} log entries`, "");
    out.push("### Plan", "", "```", r.plan, "```", "");
    out.push("### Clocks", "");
    for (const c of r.clocks || []) out.push(`- **${c.name}** ${c.filled}/${c.segments}${c.full ? " (FULL)" : ""} — ${c.onFull}`);
    out.push("", "### World log", "");
    if (!(r.log || []).length) out.push("_(none)_");
    for (const e of r.log || []) out.push(`${e.seq}. \`${String(e.at).slice(11, 19)}\` ${e.text || e.event || JSON.stringify(e)}`);
    out.push("", "---", "");
  }
  const dir = join(root, "state-review");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `v14-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.md`);
  writeFileSync(file, out.join("\n"), "utf8");
  console.log(`${runs.length} run(s) written to ${file}`);
}
