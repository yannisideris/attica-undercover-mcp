import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { buildStartTextV14, openMissionV14, validatePlanV14, parseClocks, secureInt, V14_VERSION } from "./generator_v14.js";
import { sealPlanV14, readRunV14, updateRunV14 } from "./state-store.js";

const text = (t, isError = false) => ({ ...(isError ? { isError: true } : {}), content: [{ type: "text", text: t }] });

const NO_RUN =
  "No sealed plan exists for this run_id. If you already sealed one, the server has restarted and lost it: call seal_mission_plan once more, rebuilt from your design and everything already narrated (current clock levels included in the plan text), without changing any established fact. Then continue play.";

const bar = (c) => `${c.name} [${"#".repeat(c.filled)}${".".repeat(c.segments - c.filled)}] ${c.filled}/${c.segments}${c.full ? " FULL" : ""}`;

function findClock(clocks, name) {
  const n = name.trim().toLowerCase();
  return (
    clocks.find((c) => c.name.toLowerCase() === n) ||
    clocks.find((c) => c.name.toLowerCase().startsWith(n) || n.startsWith(c.name.toLowerCase())) ||
    clocks.find((c) => c.name.toLowerCase().includes(n) || n.includes(c.name.toLowerCase()))
  );
}

// "Suspicion +2, Ferry +1, Patience -1" -> [[name, delta], ...]
function parseTicks(s) {
  const out = [];
  for (const part of String(s || "").split(/[,;\n]/)) {
    const m = /^\s*(.+?)\s*([+-]\s*\d+)\s*$/.exec(part);
    if (m) out.push([m[1], parseInt(m[2].replace(/\s/g, ""), 10)]);
    else if (part.trim()) out.push([part.trim(), 1]);
  }
  return out;
}

function stateText(run) {
  const lines = [
    "HIDDEN MISSION STATE — GM ONLY, NEVER REVEAL",
    `run_id: ${run.runId}`,
    `mission: ${run.missionNumber}${run.missionTitle ? " — " + run.missionTitle : ""}`,
    "",
    "SEALED PLAN",
    run.plan,
    "",
    "CLOCKS",
    ...(run.clocks.length ? run.clocks.map((c) => `- ${bar(c)} — when full: ${c.onFull}`) : ["(none)"]),
    "",
    "RECORD SINCE THE PLAN WAS SEALED"
  ];
  if (!run.log.length) lines.push("(nothing yet)");
  else for (const e of run.log) lines.push(`${String(e.seq).padStart(3, "0")}. ${e.text}`);
  return lines.join("\n");
}

// Clients that connected to /mcp-v13 before it served v14 (ChatGPT keeps the tool list it saw
// when the connector was added) still call the v13 tool names. On that route those names stay
// callable, mapped onto v14, but are left out of tools/list so fresh clients see only v14.
const LEGACY_NAMES = new Set(["open_mission_dossier", "initialize_mission_state", "record_mission_event"]);

const LEGACY_BRIEF_NOTE = `

ON THIS CONNECTION
If seal_mission_plan is not among your tools, save the design with initialize_mission_state instead: the whole plan goes in state, with the clocks, if any, at its end under the heading CLOCKS, one per line as Name | segments | what happens when it fills. If world_tick is not among your tools, use record_mission_event, and to move clocks end the event with a line: Clocks: Name +1, Other +2. If hidden_roll is not among your tools, settle hidden uncertainty with a fair d20 of your own.`;

function applyTick(run_id, event, clock_ticks, new_clock) {
  const result = updateRunV14(run_id, (run) => {
    const notes = [];
    const fired = [];
    if (new_clock) {
      const [c] = parseClocks(new_clock);
      if (c && !findClock(run.clocks, c.name)) {
        run.clocks.push(c);
        notes.push("New clock: " + bar(c));
      } else if (!c) notes.push("New clock ignored: write it as Name | segments | what happens when it fills.");
    }
    for (const [name, delta] of parseTicks(clock_ticks)) {
      const c = findClock(run.clocks, name);
      if (!c) {
        notes.push(`No clock called "${name}". Existing: ${run.clocks.map((x) => x.name).join(", ")}.`);
        continue;
      }
      if (c.full && delta > 0) continue;
      c.filled = Math.max(0, Math.min(c.segments, c.filled + delta));
      if (c.filled >= c.segments && !c.full) {
        c.full = true;
        fired.push(c);
      } else if (c.filled < c.segments) c.full = false;
    }
    const ticked = parseTicks(clock_ticks).length > 0;
    run.quiet = ticked ? 0 : (run.quiet || 0) + 1;
    const seq = run.log.length ? run.log[run.log.length - 1].seq + 1 : 1;
    run.log.push({ seq, at: new Date().toISOString(), text: event + (clock_ticks ? ` [clocks: ${clock_ticks}]` : "") });
    for (const [i, c] of fired.entries()) run.log.push({ seq: seq + 1 + i, at: new Date().toISOString(), text: `CLOCK FULL: ${c.name} — ${c.onFull}` });
    return { run, notes, fired };
  });
  if (!result) return text(NO_RUN, true);
  const { run, notes, fired } = result;
  const out = ["Recorded.", "Clocks: " + (run.clocks.length ? run.clocks.map(bar).join("; ") : "none")];
  for (const c of fired)
    out.push(`CLOCK FULL — ${c.name}: ${c.onFull}\nThis happens now, wherever the player is. Let them meet it through what their character can notice.`);
  if (run.clocks.length && run.quiet >= 3 && !fired.length)
    out.push("Note: no clock has moved for several beats. If time has passed or risks were taken, the world should be closing in.");
  out.push(...notes);
  return text(out.join("\n"));
}

function sealPlan({ run_id, mission_number, mission_title, plan, clocks }) {
  const problem = validatePlanV14(plan, clocks);
  if (problem) return text(problem, true);
  const parsed = parseClocks(clocks);
  const r = sealPlanV14({ runId: run_id, missionNumber: mission_number, missionTitle: mission_title, plan, clocks: parsed });
  if (r.status === "already_sealed") return text("A plan is already sealed for this run and stays as it is. Continue play; use world_tick for changes.");
  return text(
    "Plan sealed. Clocks:" + (parsed.length ? "\n" + parsed.map((c) => "- " + bar(c)).join("\n") : " none") +
      "\nNow open the first scene, in motion. Keep this bookkeeping out of the prose."
  );
}

// A legacy state text carries its clocks inside it, under a CLOCKS heading (or anywhere, as clock lines).
function splitLegacyState(state) {
  const lines = String(state).split(/\r?\n/);
  const clockLines = lines.filter((l) => parseClocks(l).length);
  const plan = lines.filter((l) => !parseClocks(l).length).join("\n").trim();
  return { plan, clocks: clockLines.join("\n") };
}

function registerLegacyTools(server) {
  server.registerTool(
    "open_mission_dossier",
    {
      title: "Open the chosen mission",
      description: "Older name of open_mission, kept for existing connections.",
      inputSchema: {
        dossier_key: z.string().min(8).max(200).describe("The MISSION KEY from the start prompt."),
        mission_number: z.number().int().min(1).max(3).describe("The chosen mission number, 1-3.")
      },
      annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false }
    },
    async ({ dossier_key, mission_number }) => {
      try {
        return text(openMissionV14(dossier_key, mission_number) + LEGACY_BRIEF_NOTE);
      } catch (e) {
        return text("Could not open the mission: " + e.message + ". Re-check the MISSION KEY exactly as written in the start prompt.", true);
      }
    }
  );

  server.registerTool(
    "initialize_mission_state",
    {
      title: "Seal the mission plan",
      description: "Older name of seal_mission_plan, kept for existing connections. The plan goes in state, with any clocks at its end under CLOCKS.",
      inputSchema: {
        run_id: z.string().uuid().describe("The run_id from the start prompt."),
        mission_number: z.number().int().min(1).max(3).describe("The chosen mission number, 1-3."),
        mission_title: z.string().min(1).max(240).optional().describe("The mission title."),
        state: z.string().min(40).max(30000).describe("The full private design, with any clocks at its end under CLOCKS.")
      },
      annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false }
    },
    async ({ run_id, mission_number, mission_title, state }) => {
      const { plan, clocks } = splitLegacyState(state);
      return sealPlan({ run_id, mission_number, mission_title, plan, clocks });
    }
  );

  server.registerTool(
    "record_mission_event",
    {
      title: "Advance the hidden world",
      description: "Older name of world_tick, kept for existing connections. To move clocks, end the event with: Clocks: Name +1, Other +2.",
      inputSchema: {
        run_id: z.string().uuid().describe("The run_id from the start prompt."),
        event: z.string().min(3).max(4000).describe("What changed, in one or two factual sentences, optionally ending with a Clocks: line.")
      },
      annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false }
    },
    async ({ run_id, event }) => {
      const m = /^([\s\S]*?)[\s\[(]*clocks?\s*:\s*([^\])\n]+)[\])]?\s*$/i.exec(event);
      return m ? applyTick(run_id, m[1].trim() || event, m[2].trim()) : applyTick(run_id, event);
    }
  );

  // Hide the legacy names from tools/list; they stay callable for clients that cached them.
  const handlers = server.server._requestHandlers;
  const list = handlers?.get?.("tools/list");
  if (list)
    handlers.set("tools/list", async (req, extra) => {
      const r = await list(req, extra);
      return { ...r, tools: r.tools.filter((t) => !LEGACY_NAMES.has(t.name)) };
    });
}

export function createAtticaServerV14({ legacyV13 = false } = {}) {
  const server = new McpServer(
    { name: "attica-undercover", version: V14_VERSION },
    {
      instructions:
        "Use start_attica_undercover for a new game and follow the prompt it returns. After the player's final mission choice, call open_mission, design the mission privately, and seal it with seal_mission_plan before the first scene. During play use world_tick to advance clocks and record structural changes, hidden_roll for uncertain world/NPC actions, and read_mission_state for continuity. Keep all tool use out of player-facing prose."
    }
  );

  server.registerTool(
    "start_attica_undercover",
    {
      title: "Start Attica Undercover",
      description: "Start a new game of Attica Undercover: rules, casting seeds and three public mission descriptions.",
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false }
    },
    async () =>
      text(
        buildStartTextV14(randomUUID()) +
          (legacyV13
            ? "\n\n(If your tool list has open_mission_dossier, initialize_mission_state and record_mission_event instead of open_mission, seal_mission_plan and world_tick, use those: they do the same jobs here.)"
            : "")
      )
  );

  server.registerTool(
    "open_mission",
    {
      title: "Open the chosen mission",
      description:
        "Use once, after the player's final mission choice. Returns the private design brief for that mission: its public description and what the plan must contain. Never reveal it to the player.",
      inputSchema: {
        mission_key: z.string().min(8).max(200).describe("The MISSION KEY from the start prompt."),
        mission_number: z.number().int().min(1).max(3).describe("The chosen mission number, 1-3.")
      },
      annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false }
    },
    async ({ mission_key, mission_number }) => {
      try {
        return text(openMissionV14(mission_key, mission_number));
      } catch (e) {
        return text("Could not open the mission: " + e.message + ". Re-check the MISSION KEY exactly as written in the start prompt.", true);
      }
    }
  );

  server.registerTool(
    "seal_mission_plan",
    {
      title: "Seal the mission plan",
      description:
        "Use once, after open_mission and before the first scene. Saves your private mission design and its clocks, if it has any, on the server. A sealed plan is not replaced; later changes go through world_tick.",
      inputSchema: {
        run_id: z.string().uuid().describe("The run_id from the start prompt."),
        mission_number: z.number().int().min(1).max(3).describe("The chosen mission number, 1-3."),
        mission_title: z.string().max(240).optional().describe("The mission title."),
        plan: z.string().min(40).max(30000).describe("The full private design: TRUTH, OUTCOMES and whatever else this mission needs."),
        clocks: z
          .string()
          .max(4000)
          .optional()
          .describe("The mission's clocks, if it has any, one per line: Name | segments (2-12) | what happens when it fills. Leave empty for none.")
      },
      annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false }
    },
    async (args) => sealPlan(args)
  );

  server.registerTool(
    "world_tick",
    {
      title: "Advance the hidden world",
      description:
        "Use after a scene, when time passes, or when the player's actions or an NPC's agenda move things. Advances clocks and records what changed in the world (including anything structural you improvised: a new person with an agenda, a new route, a new threat). Returns the clocks and any consequence that fires now.",
      inputSchema: {
        run_id: z.string().uuid().describe("The run_id from the start prompt."),
        event: z.string().min(3).max(4000).describe("What changed, in one or two factual sentences."),
        clock_ticks: z
          .string()
          .max(500)
          .optional()
          .describe("Clocks to move, by their exact names, each with a signed number, separated by commas. Negative values wind a clock back when the fiction earns it."),
        new_clock: z
          .string()
          .max(800)
          .optional()
          .describe("Optional new clock for a threat born in play: Name | segments | what happens when it fills.")
      },
      annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false }
    },
    async ({ run_id, event, clock_ticks, new_clock }) => applyTick(run_id, event, clock_ticks, new_clock)
  );

  server.registerTool(
    "hidden_roll",
    {
      title: "Hidden world roll",
      description:
        "Roll a hidden d20 for an uncertain NPC or world action that the plan and established facts do not settle. Decide the DC from the fiction before calling. Never for the player character's own actions: those use the player's d20.",
      inputSchema: {
        run_id: z.string().uuid().describe("The run_id from the start prompt."),
        what: z.string().min(3).max(400).describe("Who is attempting what."),
        dc: z.number().int().min(2).max(30).describe("The difficulty, chosen before rolling."),
        modifier: z.number().int().min(-10).max(10).optional().describe("The actor's modifier, if any.")
      },
      annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false }
    },
    async ({ run_id, what, dc, modifier = 0 }) => {
      const d20 = secureInt(20) + 1;
      const total = d20 + modifier;
      const verdict = d20 === 20 ? "SUCCESS (natural 20)" : d20 === 1 ? "FAILURE (natural 1)" : total >= dc ? "SUCCESS" : "FAILURE";
      const margin = total - dc;
      updateRunV14(run_id, (run) => {
        const seq = run.log.length ? run.log[run.log.length - 1].seq + 1 : 1;
        run.log.push({ seq, at: new Date().toISOString(), text: `Hidden roll: ${what} — d20 ${d20}${modifier ? (modifier > 0 ? "+" : "") + modifier : ""} = ${total} vs DC ${dc}: ${verdict}` });
      });
      return text(`${verdict}. d20 ${d20}${modifier ? ` ${modifier > 0 ? "+" : ""}${modifier}` : ""} = ${total} vs DC ${dc} (margin ${margin >= 0 ? "+" : ""}${margin}). Never reveal the roll; narrate only its result.`);
    }
  );

  server.registerTool(
    "read_mission_state",
    {
      title: "Read the hidden mission state",
      description:
        "Read the sealed plan, the clocks and the record of changes. Use whenever continuity is unsure: entering a planned space, after time has passed, when a planned person reappears. Never quote it to the player.",
      inputSchema: { run_id: z.string().uuid().describe("The run_id from the start prompt.") },
      annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false }
    },
    async ({ run_id }) => {
      const run = readRunV14(run_id);
      return run?.plan ? text(stateText(run)) : text(NO_RUN, true);
    }
  );

  if (legacyV13) registerLegacyTools(server);
  return server;
}
