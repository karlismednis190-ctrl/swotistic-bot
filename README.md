# 🎬 Swotistic Animations Bot

A full Discord bot **and** website for the **Swotistic Animations** community — AI assistant, animation studio tools, moderation, tickets, giveaways, polls, XP levels, showcase voting, daily drawing prompts, and automatic YouTube/RSS alerts. Runs as **one deployment on [bot-hosting.net](https://bot-hosting.net)** (Node.js 24): the bot and the website are served by the same process.

```
index.js            ← entry point (bot-hosting default: index.js)
package.json        ← discord.js only; npm install runs at every start
src/
  store.js          ← per-server JSON database (data/db.json, auto-created)
  ai.js             ← AI client (any OpenAI-compatible provider) + agent tools
  features.js       ← offline idea/storyboard/script generators + trivia etc.
  helpers.js
  commands/         ← ai, animation, moderation, community, utility, fun, admin
  web/server.js     ← zero-dependency website server (built-in http)
public/             ← the website (index.html, styles.css, app.js)
test/smoke.test.js  ← offline tests (npm test)
```

## Quick start (local)

```bash
npm install
copy .env.example .env   # then fill DISCORD_TOKEN (see DEPLOY.md)
npm start
# website-only preview, no token needed:
node index.js --web-only   # http://localhost:3000
```

## Commands (50+)

Run `/help` in Discord, or see the command explorer on the website (`/api/commands`).

| Category | Highlights |
|---|---|
| 🤖 AI | `/ai ask` (with memory), `/ai agent` (weather, web search, reminders, dice, server stats tools), `/ai code`, `/ai write`, `/ai summarise`, `/ai image`, `/ai describe`, `/ai clearmemory`. Also: **@mention the bot** or **DM it** to chat. |
| 🎬 Animation | `/idea`, `/storyboard`, `/script`, `/drawprompt`, `/thumbnailidea`, `/caption`, `/resources`, `/schedule` |
| 👥 Community | `/poll`, `/giveaway start/end/reroll`, `/remind`, `/ticket create/panel/close/list`, `/level rank/leaderboard`, `/showcase submit/leaderboard`, `/reactionrole`, `/autorole` |
| 🛡️ Moderation | `/ban /kick /timeout /warn /warnings /clearwarn /clear /lock /unlock /slowmode /automod` (links, invites, spam, caps, banned words) + mod-log channel |
| 🧭 Utility | `/ping /serverinfo /userinfo /avatar /weather /define /snowflake /timestamp /translate /meme /help` |
| 🎉 Fun | `/8ball /coinflip /dice /joke /quote /wyr /ship /trivia /rps` |
| ⚙️ Setup | `/setup welcome/goodbye/logs/tickets/showcase/schedule/resources/announce`, `/config`, `/daily set/off/now`, `/youtube set/off/check`, `/feed add/list/remove`, `/announce` |

Plus automatic behaviour: welcome + auto-role on join, goodbye messages, XP gain with level-up announcements, automod enforcement, reminder & giveaway expiry schedulers, daily prompt posting at your chosen time, and YouTube/RSS polling.

## AI — bring your own key (optional)

Any **OpenAI-compatible** provider works. Set in the environment (bot-hosting → Environment):

| Provider | `AI_BASE_URL` | `AI_MODEL` example |
|---|---|---|
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` (+ `AI_IMAGE_MODEL=dall-e-3`) |
| Groq | `https://api.groq.com/openai/v1` | `openai/gpt-oss-120b` |
| Gemini | `https://generativelanguage.googleapis.com/v1beta/openai/` | `gemini-2.0-flash` |
| OpenRouter | `https://openrouter.ai/api/v1` | `meta-llama/llama-3.3-70b-instruct` |
| DeepSeek | `https://api.deepseek.com` | `deepseek-chat` |

**No key?** The bot still works completely — `/idea`, `/storyboard`, `/script`, summarising, weather and all community/moderation features use built-in generators, and `/ai` explains that full chat needs a key. Image generation needs an OpenAI key (or any provider with an `/images/generations` endpoint).

Safety by design: the AI's tools are read-only/harmless (weather, search, reminders, dice, stats, ideas). It **cannot** ban, kick, delete messages or post videos on its own — those always require a human with the right Discord permission.

## Website

Served by the bot itself: on bot-hosting.net it listens on the panel-assigned `SERVER_PORT` (activate the public address in the deployment's **Domains** tab — you get a free `https://….apps.bot-hosting.cloud` URL); locally it uses `WEB_PORT` (default 3000). Set `WEB_ENABLED=false` to run bot-only. Endpoints: `/` (site), `/api/stats`, `/api/commands`, `/api/health`, `/invite`. The `public/` folder is also a plain static site — drop it on any static host if you prefer.

**🎛️ Browser control panel (`/admin`):** sign in with a username from the `ADMIN_USERNAMES` variable + `ADMIN_PASSWORD` (both env vars, mark the password Secret), then control everything from the browser — per-server settings (welcome/logs/tickets/showcase/daily prompt/YouTube/automod/schedule/resources), post announcements or raw bot messages, fire a drawing prompt, run YouTube/RSS checks, re-register slash commands, restart the bot process, and view recent warnings/tickets/giveaways. JSON API at `/admin/api/state` + `/admin/api/settings` also accepts `X-Admin-Username`/`X-Admin-Password` headers.

## Data

All state lives in `data/db.json` (created automatically): per-server config, warnings, XP, tickets, giveaways, polls, reminders, showcase entries, feeds, AI conversation memory. Keep a backup copy of your project folder — hosting backups don't replace your own copy.

## Testing

```bash
npm test   # offline smoke tests: store, generators, AI fallback, command registry, website API
```
