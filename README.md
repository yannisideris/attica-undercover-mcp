# Attica Undercover — an AI-run crime RPG (MCP server)

A text RPG set in present-day Attica, Greece, played inside Claude or ChatGPT. The AI is your
Game Master; this MCP server feeds it a freshly generated **sealed scenario**. That scenario holds
three possible missions, casting seeds, hidden facts and off-screen clocks the GM must respect, so
the story can't simply bend to whatever you type. You pick a character, pick a mission, and play
it out with d20 rolls.

## Connect & Play (about 1 minute)

A public server is already running. You don't need to install anything.

**1. Copy the server URL**

```
https://attica-undercover-mcp.onrender.com/mcp-v13
```

**2. Add it to your AI app**

**ChatGPT** (web, on a plan that offers Developer mode):
1. *Settings → Apps & Connectors → Advanced settings* and switch on **Developer mode**.
2. Back in *Apps & Connectors*, click **Create**.
3. Name: `Attica Undercover`. MCP server URL: the URL above. Authentication: **No authentication**.
   Tick that you trust the app, then **Create**.
4. In a new chat, click **+** → **Developer mode** and switch on *Attica Undercover*.

(OpenAI renames these menus from time to time. If a label differs, look for "Connectors", "Apps" or "Developer mode".)

**Claude** (claude.ai or the desktop app):
1. *Settings → Connectors → Add custom connector*.
2. Name it `Attica Undercover`, paste the URL, and leave the advanced/OAuth fields empty.
3. In a new chat, open the tools menu and make sure the connector is switched on.

**Claude Code**:
```
claude mcp add --transport http attica https://attica-undercover-mcp.onrender.com/mcp-v13
```

**3. Start a game**

In a new chat, type:

> Start Attica Undercover

The GM introduces three characters to choose from, then three missions. After that, just play:
say what you do, and the GM narrates and asks for rolls. Write in the language you want to play in.

> **First connection slow?** The server runs on a free hosting plan that sleeps when idle.
> The first request can take 20–60 seconds while it wakes up. If the AI reports a timeout, just
> ask it again.

## Two versions

| URL path | Version | Notes |
|---|---|---|
| `/mcp-v13` | **v13 (recommended)** | Only the chosen mission's dossier enters the chat, so play is less noisy. Locations, NPC motives and an off-screen timeline are fixed before the first scene. If the server restarts mid-game, the GM rebuilds the state from the story so far. |
| `/mcp` | v12.2 (classic) | The original version, kept unchanged. All three missions are sealed in the first prompt. |

### Tools (v13)

| Tool | What it does |
|---|---|
| `start_attica_undercover` | Generates a new sealed game: rules, casting seeds and three public mission descriptions. |
| `open_mission_dossier` | Opens the full sealed dossier for the mission the player picked. |
| `initialize_mission_state` | Locks the scenario's structure (map, key NPCs, timeline) before the first scene. |
| `read_mission_state` / `record_mission_event` | Let the GM read the hidden state and log what happened after each scene. |

You never call these yourself. The AI calls them as the game goes on.

## Run your own server

**Deploy to Render (free):**

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/yannisideris/attica-undercover-mcp)

Then use `https://<your-service>.onrender.com/mcp-v13` as the connector URL.

**Run locally** (Node 20+):

```
npm install
npm start
```

The server listens on port `8787` (or `$PORT`). Connect with
`claude mcp add --transport http attica http://localhost:8787/mcp-v13`.
Web apps such as claude.ai can't reach `localhost`, so for those you need a public URL.

Or use Docker: `docker build -t attica . && docker run -p 8787:8787 attica`.

**Tests:** `npm test` runs the v12.2 generator tests. `node server/test-v13.js` simulates 300 v13 games.

## Endpoints

- `GET /`: health check
- `POST /mcp`: v12.2, Streamable HTTP MCP (stateless)
- `POST /mcp-v13`: v13, Streamable HTTP MCP (stateless)

Hidden game state is kept in `runtime/attica-hidden-state.json` and is capped at the last 1000 runs.
On free hosting this file is wiped on restart. v13 handles that by having the GM rebuild the state.

See [CHANGES_v13.md](CHANGES_v13.md) for the v13 design notes (in Greek).
