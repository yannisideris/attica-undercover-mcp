import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const stateFile = process.env.ATTICA_STATE_FILE || join(__dirname, "..", "runtime", "attica-hidden-state.json");
const MAX_RUNS = 1000;

function emptyDb() {
  return { version: 1, runs: {} };
}

function loadDb() {
  try {
    if (!existsSync(stateFile)) return emptyDb();
    const parsed = JSON.parse(readFileSync(stateFile, "utf8"));
    if (!parsed || typeof parsed !== "object" || !parsed.runs) return emptyDb();
    return parsed;
  } catch {
    return emptyDb();
  }
}

function saveDb(db) {
  mkdirSync(dirname(stateFile), { recursive: true });
  const tmp = stateFile + ".tmp";
  writeFileSync(tmp, JSON.stringify(db, null, 2), "utf8");
  renameSync(tmp, stateFile);
}

function pruneRuns(db) {
  const entries = Object.entries(db.runs);
  if (entries.length <= MAX_RUNS) return;
  entries.sort((a, b) => String(a[1].createdAt).localeCompare(String(b[1].createdAt)));
  for (const [runId] of entries.slice(0, entries.length - MAX_RUNS)) delete db.runs[runId];
}

export function initializeMissionState({ runId, missionNumber, missionTitle, initialState }) {
  const db = loadDb();
  const existing = db.runs[runId];
  if (existing?.initialState) {
    return {
      status: "already_initialized",
      run: existing
    };
  }

  const now = new Date().toISOString();
  const run = {
    runId,
    createdAt: existing?.createdAt || now,
    initializedAt: now,
    missionNumber,
    missionTitle: missionTitle || null,
    initialState,
    events: existing?.events || []
  };
  db.runs[runId] = run;
  pruneRuns(db);
  saveDb(db);
  return { status: "initialized", run };
}

export function readMissionState(runId) {
  const db = loadDb();
  return db.runs[runId] || null;
}

export function recordMissionEvent({ runId, event }) {
  const db = loadDb();
  const run = db.runs[runId];
  if (!run?.initialState) return { status: "not_initialized", run: null };
  const entry = {
    seq: run.events.length ? run.events[run.events.length - 1].seq + 1 : 1,
    at: new Date().toISOString(),
    event
  };
  run.events.push(entry);
  db.runs[runId] = run;
  saveDb(db);
  return { status: "recorded", entry, run };
}

export function listRuns(limit = 10) {
  const runs = Object.values(loadDb().runs);
  runs.sort((a, b) => String(b.initializedAt || b.createdAt).localeCompare(String(a.initializedAt || a.createdAt)));
  return runs.slice(0, limit);
}

export function stateFilePath() {
  return stateFile;
}

// ---------------------------------------------------------------- v14 runs
// Same file, separate key space: a v14 run carries a plan, live clocks and a log.
export function sealPlanV14({ runId, missionNumber, missionTitle, plan, clocks }) {
  const db = loadDb();
  db.v14 ||= {};
  const existing = db.v14[runId];
  if (existing?.plan) return { status: "already_sealed", run: existing };
  const now = new Date().toISOString();
  const run = { runId, createdAt: now, sealedAt: now, missionNumber, missionTitle: missionTitle || null, plan, clocks, log: [] };
  db.v14[runId] = run;
  const entries = Object.entries(db.v14);
  if (entries.length > MAX_RUNS) {
    entries.sort((a, b) => String(a[1].createdAt).localeCompare(String(b[1].createdAt)));
    for (const [id] of entries.slice(0, entries.length - MAX_RUNS)) delete db.v14[id];
  }
  saveDb(db);
  return { status: "sealed", run };
}

export function readRunV14(runId) {
  return loadDb().v14?.[runId] || null;
}

// Mutates one run through fn(run) and saves; returns fn's result, or null if no run.
export function updateRunV14(runId, fn) {
  const db = loadDb();
  const run = db.v14?.[runId];
  if (!run?.plan) return null;
  const result = fn(run);
  saveDb(db);
  return result;
}

export function listRunsV14(limit = 10) {
  const runs = Object.values(loadDb().v14 || {});
  runs.sort((a, b) => String(b.sealedAt).localeCompare(String(a.sealedAt)));
  return runs.slice(0, limit);
}
