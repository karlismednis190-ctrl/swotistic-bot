# Deploying on bot-hosting.net — step by step

Everything below matches how [bot-hosting.net](https://bot-hosting.net/docs) deployments work: Node.js runtime, `index.js` entry file at the root, `npm install` from `package.json` at every start, secrets from the **Environment** tab. **Never upload `node_modules` or `.env`.**

## 1. Create the Discord application/bot

1. Go to the [Discord Developer Portal](https://discord.com/developers/applications) → **New Application** (name it e.g. `Swotistic Animations`).
2. **Bot** page → **Reset Token** → copy the token (you'll paste it as `DISCORD_TOKEN` in step 4 — never share it).
3. On the same page, under **Privileged Gateway Intents**, enable:
   - ✅ **Server Members Intent** (welcome/auto-role)
   - ✅ **Message Content Intent** (AI chat when mentioned/DM'd, automod, XP)
4. **OAuth2 → URL Generator**: scopes `bot` + `applications.commands`. Bot permissions: give it a generous set (Administrator is simplest for a community bot you own the server for). Or skip this and use the website's **Add to Discord** button once `CLIENT_ID` is set (step 4).

## 2. Prepare the upload zip

This project folder is already shaped for upload. Zip the **contents** (not a wrapping folder), so `index.js` and `package.json` land at the zip root:

```
index.js
package.json
src/…
public/…
README.md, DEPLOY.md, .env.example
```

Exclude: `node_modules/`, `.env`, `data/`, the `.zip` itself. If you zip the folder around them by accident, after extracting in the panel select everything → **Move** → `/` (root) and delete the empty folder.

## 3. Create the deployment

1. Sign in on bot-hosting.net → **New deployment**.
2. **Type:** Application · **Source:** Archive (upload the zip) · **Runtime:** Node.js **24** · **Entry file:** `index.js`.
3. Launch it. The panel installs `discord.js` from `package.json` at every start — nothing to install by hand.

## 4. Add environment variables

Deployment → **Environment** → Add variable (mark tokens **Secret**):

| Variable | Required | Value |
|---|---|---|
| `DISCORD_TOKEN` | ✅ yes | Bot token from step 1 |
| `CLIENT_ID` | recommended | Discord Application ID (Developer Portal → General Information). Powers the website invite button. |
| `GUILD_ID` | while testing | Your test server ID (right-click server → Copy Server ID; Developer Mode on). Makes slash commands appear **instantly** in that one server. Remove it later for global commands (take up to ~1 hour to appear everywhere). |
| `AI_API_KEY` | for full AI | Your provider key (see table in README). No key = offline brain, everything else still works. |
| `AI_BASE_URL` | with API key | Provider base URL (default OpenAI `https://api.openai.com/v1`) |
| `AI_MODEL` | with API key | e.g. `gpt-4o-mini`, `openai/gpt-oss-120b`, `gemini-2.0-flash`, `deepseek-chat` |
| `AI_IMAGE_MODEL` | optional | Default `dall-e-3` (OpenAI). `/ai image` needs a provider that supports image generation. |
| `ADMIN_USERNAMES` | for /admin panel | Comma-separated Discord usernames allowed into the browser panel, e.g. `yourname,secondadmin` (case-insensitive) |
| `ADMIN_PASSWORD` 🔒 | for /admin panel | Panel password you choose (Secret). Without it, `/admin` refuses logins |
| `SESSION_SECRET` 🔒 | optional | Signing key for panel sessions (defaults to `ADMIN_PASSWORD`) |
| `WEB_ENABLED` | optional | `false` to run bot-only (no website server) |
| `WEB_PORT` | optional, local only | Overrides the website port locally. On bot-hosting.net do **not** set this — the panel assigns the primary port as the system variable `SERVER_PORT` automatically and the bot listens on it. |

## 5. Start & verify

Click **Start**. In the Console you should see:

```
[bot] loaded 5x commands: /ai, /idea, …
[bot] AI: ON (gpt-4o-mini @ https://api.openai.com/v1)   ← or OFFLINE brain
[web] Swotistic Animations website on port <SERVER_PORT from the panel>
[bot] logged in as YourBot#1234 in 1 server(s)
[bot] registered … commands …
```

Then in Discord: `/help` → try `/ai ask hello`, `/idea`, `/setup welcome #welcome`. On the website, stats and the command explorer update live from the bot.

## 6. One-time server setup (in Discord)

```
/setup welcome channel:#welcome
/setup logs channel:#mod-log
/setup showcase channel:#showcase
/setup tickets category:<your 🎫 category> support_role:@Support
/ticket panel channel:#support        ← posts the "Open a ticket" button
/autorole role:@Animator (new members)
/youtube set channel_id:UC… announce_channel:#announcements
/daily set channel:#daily-prompts time:18:00
/ai ask draw me an idea…             ← or just @mention the bot
```

**YouTube channel ID:** open your channel page → About → the ID under the handle starts with `UC`. (Source view also works: search for `channelId`.) The bot checks the official RSS feed every ~2 minutes and posts `@everyone 🎬 New video…` in your announce channel. The first check just sets the baseline (no spam post).

## Troubleshooting

| Symptom | Fix |
|---|---|
| `DISCORD_TOKEN is not set` / `KeyError`-style crash | Add `DISCORD_TOKEN` in **Environment** (Secret) and restart. |
| `Cannot find module 'discord.js'` | Uploaded `package.json` without `discord.js`, or uploaded `node_modules`. Re-upload with our `package.json`, restart (panel runs `npm install`). |
| `Cannot find module '/home/container/index.js'` | Files ended up in a sub-folder. Move them to the root `/` or set Startup → Entry file to the real path (e.g. `src/index.js`). |
| Commands don't appear in Discord | Global commands can take ~1h. For instant testing set `GUILD_ID`, restart, wait a minute, reload Discord (Ctrl+R). |
| Bot online but `/ai` says offline | That's the no-key mode working as designed. Add `AI_API_KEY` (+ `AI_BASE_URL`/`AI_MODEL`) and restart. |
| `AI provider error (401/404)` | Wrong key or model for that base URL. Check the pair matches (README table). |
| `/ai image` fails | Image generation needs a provider with `/images/generations` (OpenAI key + `dall-e-3` works). Other providers just do text. |
| @mention/DM chat does nothing | Enable **Message Content Intent** (step 1), and make sure the bot can read/send in that channel. |
| Welcome/autorole not firing | Server Members intent on; bot role must be above the auto-role; welcome channel set via `/setup welcome`. |
| Website not reachable / "No response on port" in Domains tab | The bot must listen on the panel-assigned `SERVER_PORT` (it does — don't set `WEB_PORT` on hosting). Then open the deployment's **Domains** tab → **Activate domains** → **Copy canonical URL** (a free `https://….apps.bot-hosting.cloud` address) or set a pretty alias like `swotistic-animations`. Nothing is public until you activate domains. Set `WEB_ENABLED=false` in Environment to disable the site entirely. |
| Voice/music commands missing | Intentional — audio streaming (Lavalink) needs ~512MB+ and a second Java process; it doesn't fit free bot tiers. |

## Keeping it updated

Edit files in the panel (Files tab) or re-upload a fresh zip, then **Restart**. Your `data/db.json` (all server settings, XP, warnings…) persists in the deployment across restarts — still keep your own copy of the project folder as the master backup.
