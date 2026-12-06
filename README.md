# Attica Undercover

A text crime RPG set in present-day Attica, Greece, played in ChatGPT or Claude. The AI runs the
game; this MCP server generates each game's missions, characters' starting points and hidden facts,
so the GM can't just make things up as it goes. You pick a character, pick a mission, and play it
out with d20 rolls.

## How to play

The server is already online at:

```
https://attica-undercover-mcp.onrender.com/mcp-v13
```

**ChatGPT** (web, on a plan that offers Developer mode):
1. *Settings → Apps & Connectors → Advanced settings* and switch on **Developer mode**.
2. Back in *Apps & Connectors*, click **Create**.
3. Name: `Attica Undercover`. MCP server URL: the URL above. Authentication: **No authentication**.
   Tick that you trust the app, then **Create**.
4. In a new chat, click **+** → **Developer mode** and switch on *Attica Undercover*.

OpenAI renames these menus now and then; if a label differs, look for "Connectors", "Apps" or "Developer mode".

**Claude** (claude.ai or the desktop app):
1. *Settings → Connectors → Add custom connector*.
2. Name it `Attica Undercover`, paste the URL, and leave the advanced/OAuth fields empty.
3. In a new chat, open the tools menu and make sure the connector is switched on.

**Claude Code**:
```
claude mcp add --transport http attica https://attica-undercover-mcp.onrender.com/mcp-v13
```

Then type **Start Attica Undercover** in a new chat. Play in whatever language you write in.

The server is on a free plan and sleeps when idle, so the first request can take up to a minute.
If you get a timeout, try again.

## Versions

- `/mcp-v13` (recommended, now serving v14): the GM designs each mission privately from its public
  description alone (what is really going on, places, people, clocks, a held-back turn), seals the
  plan on the server before the first scene, and the world then moves on its own. If the server
  restarts mid-game, the GM rebuilds the plan from the story so far.
- `/mcp-v13-classic`: the previous v13 (prepared dossiers), kept for rollback.
- `/mcp`: v12.2, the original version, unchanged.

## Running your own server

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/yannisideris/attica-undercover-mcp)

Then use `https://<your-service>.onrender.com/mcp-v13`.

Locally (Node 20+):

```
npm install
npm start
```

It listens on port `8787` (or `$PORT`). Claude Code can connect to `http://localhost:8787/mcp-v13`;
web apps can't reach `localhost`, so they need a public URL. Docker:
`docker build -t attica . && docker run -p 8787:8787 attica`.

Tests: `npm test` (v12.2), `node server/test-v13.js` (300 simulated v13 games) and
`node server/test-v14.js` (500 simulated v14 games), `node server/test-v13-compat.js`
(old v13 tool names still work on `/mcp-v13`, for ChatGPT connectors added before the switch).

### Technical notes

- Endpoints: `GET /` health check, `POST /mcp`, `POST /mcp-v13` (v14), `POST /mcp-v13-classic` and
  `POST /mcp-v14` (alias) (stateless Streamable HTTP).
- v14 tools: `start_attica_undercover`, `open_mission`, `seal_mission_plan`, `world_tick`,
  `hidden_roll`, `read_mission_state`.
- v13 (classic) tools: `start_attica_undercover`, `open_mission_dossier`, `initialize_mission_state`,
  `read_mission_state`, `record_mission_event`.
- Hidden state lives in `runtime/attica-hidden-state.json` (last 1000 games) and is wiped when a
  free Render instance restarts.
- Design notes for v13, in Greek: [CHANGES_v13.md](CHANGES_v13.md).
