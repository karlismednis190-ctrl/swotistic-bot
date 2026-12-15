'use strict';
/*
 * Browser control panel for the Swotistic Animations bot  (/admin)
 * ----------------------------------------------------------------
 * Login is gated by environment variables (set them on bot-hosting.net):
 *   ADMIN_USERNAMES  comma-separated Discord usernames allowed in, e.g.
 *                    ADMIN_USERNAMES=yourname,otheradminname
 *                    (case-insensitive; a leading @ is ignored; a full
 *                     legacy tag like  name#1234  also works)
 *   ADMIN_PASSWORD   shared panel password [Secret] — required.
 *   SESSION_SECRET   optional; defaults to deriving from ADMIN_PASSWORD.
 *
 * If ADMIN_PASSWORD is not set, /admin refuses logins and shows setup help.
 * Sessions are signed HttpOnly cookies; form posts are CSRF-checked.
 * The JSON API ( /admin/api/* ) also accepts  X-Admin-Username +
 * X-Admin-Password  headers for curl/scripts.
 */
const crypto = require('crypto');

function cfg() {
  const password = process.env.ADMIN_PASSWORD || '';
  return {
    password,
    usernames: parseAdminList(process.env.ADMIN_USERNAMES || ''),
    secret: process.env.SESSION_SECRET || password
  };
}
function parseAdminList(s) {
  return String(s || '').split(',').map(x => x.trim().toLowerCase().replace(/^@/, '')).filter(Boolean);
}
function normUser(u) { return String(u || '').trim().toLowerCase().replace(/^@/, ''); }
function isAllowedAdmin(input) {
  const name = normUser(input);
  if (!name) return false;
  // exact match, or a plain entry ("boss") also matches a tagged input ("boss#1234")
  return cfg().usernames.some(e => e === name || (!e.includes('#') && e === name.split('#')[0]));
}
function passEq(a, b) {
  try {
    const ba = Buffer.from(String(a || '')), bb = Buffer.from(String(b || ''));
    if (ba.length !== bb.length || ba.length === 0) return false;
    return crypto.timingSafeEqual(ba, bb);
  } catch { return false; }
}
function hmac(secret, data) { return crypto.createHmac('sha256', secret).update(data).digest('hex'); }
function createSessionToken(username) {
  const exp = Date.now() + 7 * 86400000;
  const payload = Buffer.from(JSON.stringify({ u: normUser(username), exp })).toString('base64url');
  return payload + '.' + hmac(cfg().secret, payload);
}
function verifySessionToken(token) {
  try {
    const c = cfg();
    if (!c.secret || !token) return null;
    const [payload, sig] = String(token).split('.');
    if (!payload || !sig) return null;
    const expect = hmac(c.secret, payload);
    if (!passEq(sig, expect)) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!data.u || !data.exp || Date.now() > data.exp) return null;
    if (!isAllowedAdmin(data.u)) return null;
    return data.u;
  } catch { return null; }
}
function csrfFor(username) { return hmac(cfg().secret, 'csrf:' + normUser(username)).slice(0, 32); }

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function getClient(ctx) { try { return ctx.getClient ? ctx.getClient() : ctx.client; } catch { return ctx.client; } }

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', ch => { size += ch.length; if (size > 1024 * 1024) { reject(new Error('Body too large')); req.destroy(); } else chunks.push(ch); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
function cookies(req) {
  const out = {};
  String(req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); });
  return out;
}
function sessionUser(req) {
  const headerUser = req.headers['x-admin-username'];
  const headerPass = req.headers['x-admin-password'];
  if (headerUser && headerPass) {
    const c = cfg();
    if (isAllowedAdmin(headerUser) && passEq(headerPass, c.password)) return { user: normUser(headerUser), via: 'header' };
    return null;
  }
  const t = cookies(req).swot_admin;
  const u = verifySessionToken(t);
  return u ? { user: u, via: 'cookie' } : null;
}
function sendHtml(res, code, html) { res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(html); }
function sendJson(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); }
function redirect(res, loc, extraHeaders = {}) { res.writeHead(302, { Location: loc, ...extraHeaders }); res.end(); }

const SHELL_CSS = `
body{margin:0;font:15px/1.55 system-ui,sans-serif;background:#0b0714;color:#f3efff}
a{color:#c4b5fd} .wrap{max-width:980px;margin:0 auto;padding:24px 18px 60px}
h1{font-size:1.7rem}h2{margin-top:34px} .muted{color:#b9a8d9}
.card{background:#17102a;border:1px solid #35245e;border-radius:14px;padding:18px;margin:14px 0}
label{display:block;font-weight:700;margin:12px 0 4px} input,select,textarea{width:100%;box-sizing:border-box;background:#120b24;color:#f3efff;border:1px solid #35245e;border-radius:8px;padding:9px 11px}
textarea{min-height:70px} .row{display:grid;grid-template-columns:1fr 1fr;gap:14px} @media(max-width:640px){.row{grid-template-columns:1fr}}
.btn{background:linear-gradient(90deg,#8b5cf6,#ec4899);color:#fff;border:0;border-radius:999px;padding:11px 22px;font-weight:700;cursor:pointer;margin-top:14px}
.btn.danger{background:#dc2626} .btn.ghost{background:transparent;border:1px solid #8b5cf6}
.check{display:flex;gap:8px;align-items:center;font-weight:400} .check input{width:auto}
table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #35245e;padding:7px;text-align:left}code{background:#241743;padding:.1em .4em;border-radius:6px}
`;

function layout(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} — Swotistic Animations Admin</title><style>${SHELL_CSS}</style></head><body><div class="wrap">${body}</div></body></html>`;
}

function loginPage(msg = '') {
  const c = cfg();
  if (!c.password) {
    return layout('Panel not set up', `
      <h1>🎬 Swotistic Animations — Control Panel</h1>
      <div class="card"><h2>Panel not set up yet</h2>
      <p>The owner needs to add these variables in <b>bot-hosting.net → Deployment → Environment</b>, then restart:</p>
      <pre>ADMIN_USERNAMES=your_discord_username,another_admin
ADMIN_PASSWORD=choose-a-strong-password</pre>
      <p class="muted">ADMIN_USERNAMES is a comma-separated list of Discord usernames allowed in. ADMIN_PASSWORD is the shared panel password (mark it Secret). No password set = nobody can log in.</p></div>
      <p><a href="/">← Back to website</a></p>`);
  }
  return layout('Sign in', `
    <h1>🎬 Swotistic Animations — Control Panel</h1>
    ${msg ? `<div class="card" style="border-color:#ef4444">⚠️ ${esc(msg)}</div>` : ''}
    <form class="card" method="post" action="/admin/login">
      <label>Discord username</label>
      <input name="username" required autocomplete="username" placeholder="your Discord username">
      <label>Panel password</label>
      <input name="password" type="password" required autocomplete="current-password">
      <p class="muted">Your username must be listed in the <code>ADMIN_USERNAMES</code> variable.</p>
      <button class="btn" type="submit">Sign in</button>
    </form>
    <p><a href="/">← Back to website</a></p>`);
}

function channelOptions(guild, selectedId, { types = [0], noneLabel = '— none —' } = {}) {
  let opts = `<option value=""${!selectedId ? ' selected' : ''}>${esc(noneLabel)}</option>`;
  if (guild) {
    for (const ch of guild.channels.cache.values()) {
      if (!types.includes(ch.type)) continue;
      opts += `<option value="${ch.id}"${selectedId === ch.id ? ' selected' : ''}>#${esc(ch.name)}</option>`;
    }
  }
  return opts;
}
function roleOptions(guild, selectedId) {
  let opts = `<option value=""${!selectedId ? ' selected' : ''}>— none —</option>`;
  if (guild) {
    for (const r of guild.roles.cache.values()) {
      if (r.id === guild.id || r.name === '@everyone') continue;
      opts += `<option value="${r.id}"${selectedId === r.id ? ' selected' : ''}>@${esc(r.name)}</option>`;
    }
  }
  return opts;
}
function dashboardPage(ctx, user, guildId) {
  const client = getClient(ctx);
  const store = ctx.store;
  const guilds = client ? [...client.guilds.cache.values()] : [];
  guildId = guildId || (guilds[0] && guilds[0].id) || '';
  const guild = client ? client.guilds.cache.get(guildId) : null;
  const g = store.getGuild(guildId || 'unselected');
  const c = g.config;
  const csrf = csrfFor(user);
  const sel = (name, val) => `name="${name}" value="${esc(val || '')}"`;
  const textList = [0]; // GuildText
  const chanSelect = (field, value, types = textList) => guild
    ? `<select name="${field}">${channelOptions(guild, value, { types })}</select>`
    : `<input name="${field}" value="${esc(value || '')}" placeholder="channel ID">`;
  const roleSelect = (field, value) => guild
    ? `<select name="${field}">${roleOptions(guild, value)}</select>`
    : `<input name="${field}" value="${esc(value || '')}" placeholder="role ID">`;

  const guildPicker = guilds.length
    ? `<form method="get" action="/admin"><label>Server</label><select name="guild" onchange="this.form.submit()">${guilds.map(x => `<option value="${x.id}"${x.id === guildId ? ' selected' : ''}>${esc(x.name)} (${x.memberCount} members)</option>`).join('')}</select></form>`
    : `<p class="muted">Bot is ${client ? 'online but in no servers yet' : 'offline (web-only mode)'} — settings below apply to guild ID <code>${esc(guildId || '—')}</code>.</p><form method="get" action="/admin"><label>Guild ID</label><input name="guild" value="${esc(guildId)}"><button class="btn" type="submit">Load</button></form>`;

  const resourcesText = (c.resources || []).map(r => `${r.name} | ${r.url}`).join('\n');
  const wordsText = (c.automod.bannedWords || []).join('\n');

  const actionForm = (action, title, inner) => `
    <form class="card" method="post" action="/admin/action">
      <input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="guildId" value="${esc(guildId)}">
      <input type="hidden" name="action" value="${action}">
      <h3 style="margin-top:0">${esc(title)}</h3>${inner}
      <button class="btn" type="submit">Run</button>
    </form>`;

  return layout('Control Panel', `
    <h1>🎬 Control Panel</h1>
    <p class="muted">Signed in as <b>${esc(user)}</b> · <a href="/">Website</a> · <form method="post" action="/admin/logout" style="display:inline"><input type="hidden" name="csrf" value="${csrf}"><button class="btn ghost" style="margin:0;padding:4px 14px" type="submit">Sign out</button></form></p>
    <div class="card"><b>Bot status:</b> ${client && client.user ? `online as ${esc(client.user.tag)} in ${guilds.length} server(s)` : 'offline'} ·
      commands run: ${store.data.global.commandsUsed || 0} · AI requests: ${store.data.global.aiRequests || 0} ·
      AI: ${process.env.AI_API_KEY || process.env.OPENAI_API_KEY ? 'on' : 'offline brain'}</div>
    ${guildPicker}
    <h2>⚙️ Server settings ${guild ? '— ' + esc(guild.name) : ''}</h2>
    <form class="card" method="post" action="/admin/settings">
      <input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="guildId" value="${esc(guildId)}">
      <div class="row"><div><label>Welcome channel</label>${chanSelect('welcomeChannelId', c.welcomeChannelId)}</div>
      <div><label>Mod-log channel</label>${chanSelect('modLogChannelId', c.modLogChannelId)}</div></div>
      <label>Welcome message ({user} {server} {count})</label><textarea name="welcomeMessage">${esc(c.welcomeMessage || '')}</textarea>
      <div class="row"><div><label>Goodbye channel</label>${chanSelect('goodbyeChannelId', c.goodbyeChannelId)}</div>
      <div><label>Auto-role on join</label>${roleSelect('autoRoleId', c.autoRoleId)}</div></div>
      <label>Goodbye message (blank = off)</label><input name="goodbyeMessage" value="${esc(c.goodbyeMessage || '')}">
      <div class="row"><div><label>Ticket category</label>${chanSelect('ticketCategoryId', c.ticketCategoryId, [4])}</div>
      <div><label>Ticket support role</label>${roleSelect('ticketSupportRoleId', c.ticketSupportRoleId)}</div></div>
      <div class="row"><div><label>Ticket log channel</label>${chanSelect('ticketLogChannelId', c.ticketLogChannelId)}</div>
      <div><label>Showcase channel</label>${chanSelect('showcaseChannelId', c.showcaseChannelId)}</div></div>
      <h3>Daily drawing prompt</h3>
      <div class="row"><div><label>Enabled</label><select name="dailyPromptEnabled"><option value="on"${c.dailyPromptEnabled ? ' selected' : ''}>On</option><option value="off"${!c.dailyPromptEnabled ? ' selected' : ''}>Off</option></select></div>
      <div><label>Channel</label>${chanSelect('dailyPromptChannelId', c.dailyPromptChannelId)}</div></div>
      <label>Prompt time (HH:MM, bot time)</label><input name="dailyPromptTime" value="${esc(c.dailyPromptTime || '18:00')}">
      <h3>YouTube alerts</h3>
      <div class="row"><div><label>YouTube channel ID (UC…, blank = off)</label><input name="youtubeChannelId" value="${esc(c.youtubeChannelId || '')}"></div>
      <div><label>Announce channel</label>${chanSelect('youtubeAnnounceChannelId', c.youtubeAnnounceChannelId)}</div></div>
      <h3>Moderation</h3>
      <div class="row"><div><label>Auto-timeout at (warnings)</label><input name="warnTimeoutAt" type="number" min="1" max="20" value="${c.warnTimeoutAt || 3}"></div>
      <div><label>Auto-timeout length (minutes)</label><input name="warnTimeoutMinutes" type="number" min="1" max="40320" value="${c.warnTimeoutMinutes || 60}"></div></div>
      <label class="check"><input type="checkbox" name="automodEnabled" ${c.automod.enabled ? 'checked' : ''}> Automod enabled</label>
      <label class="check"><input type="checkbox" name="automodDeleteLinks" ${c.automod.deleteLinks ? 'checked' : ''}> Delete links from non-mods</label>
      <label class="check"><input type="checkbox" name="automodDeleteInvites" ${c.automod.deleteInvites ? 'checked' : ''}> Delete Discord invite links</label>
      <div class="row"><div><label>Spam limit (msgs)</label><input name="spamLimit" type="number" min="3" max="50" value="${c.automod.spamLimit || 6}"></div>
      <div><label>Spam window (seconds)</label><input name="spamWindowSec" type="number" min="2" max="60" value="${c.automod.spamWindowSec || 5}"></div></div>
      <div class="row"><div><label>Caps % limit</label><input name="maxCapsPercent" type="number" min="40" max="100" value="${c.automod.maxCapsPercent || 70}"></div>
      <div><label>Caps min length</label><input name="maxCapsLength" type="number" min="4" max="100" value="${c.automod.maxCapsLength || 12}"></div></div>
      <label>Banned words (one per line)</label><textarea name="bannedWords">${esc(wordsText)}</textarea>
      <h3>Community pages</h3>
      <label>Schedule text (/schedule)</label><textarea name="schedule">${esc(c.schedule || '')}</textarea>
      <label>Resources — one per line as: Name | https://url</label><textarea name="resources">${esc(resourcesText)}</textarea>
      <button class="btn" type="submit">💾 Save settings</button>
    </form>

    <h2>🚀 Actions</h2>
    ${actionForm('announce', '📢 Post announcement', `
      <label>Channel</label>${chanSelect('channelId', c.announceChannelId)}
      <label>Title</label><input name="title" placeholder="📢 Announcement">
      <label>Message</label><textarea name="message" required></textarea>
      <label class="check"><input type="checkbox" name="pingEveryone"> Ping @everyone</label>`)}
    ${actionForm('rawmessage', '💬 Send a message as the bot', `
      <label>Channel</label>${chanSelect('channelId', '')}
      <label>Message</label><textarea name="message" required></textarea>`)}
    ${actionForm('dailyprompt', '✏️ Post a drawing prompt now', `<label>Channel (blank = daily-prompt channel)</label>${chanSelect('channelId', c.dailyPromptChannelId)}`)}
    ${actionForm('youtube', '▶️ Check YouTube for new videos now', `<p class="muted">Uses this server's configured YouTube channel ID.</p>`)}
    ${actionForm('feeds', '📰 Check RSS feeds now', `<p class="muted">Checks all feeds for this server.</p>`)}
    ${actionForm('reloadcommands', '🔄 Re-register slash commands', `<p class="muted">Pushes the 54 commands to Discord again (global sync can take ~1h; if GUILD_ID is set it syncs there instantly).</p>`)}
    ${actionForm('restart', '↻ Restart bot process', `<p class="muted">Exits the process — bot-hosting restarts it automatically. Bot will be offline for a few seconds.</p>`)}

    <h2>📋 Recent activity (this server)</h2>
    <div class="card">
      <h3 style="margin-top:0">Warnings (${g.warnings.length})</h3>
      ${g.warnings.length ? `<table><tr><th>#</th><th>User</th><th>Reason</th></tr>${g.warnings.slice(-10).reverse().map(w => `<tr><td>${w.id}</td><td><code>${esc(w.userId)}</code></td><td>${esc(w.reason || '')}</td></tr>`).join('')}</table>` : '<p class="muted">None.</p>'}
      <h3>Open tickets (${Object.values(g.tickets || {}).filter(t => t.status === 'open').length})</h3>
      ${Object.values(g.tickets || {}).filter(t => t.status === 'open').length ? `<table><tr><th>#</th><th>Owner</th><th>Reason</th></tr>${Object.values(g.tickets).filter(t => t.status === 'open').map(t => `<tr><td>${t.id}</td><td><code>${esc(t.ownerId)}</code></td><td>${esc(t.reason || '')}</td></tr>`).join('')}</table>` : '<p class="muted">None.</p>'}
      <h3>Giveaways (${(g.giveaways || []).length})</h3>
      ${(g.giveaways || []).length ? `<table><tr><th>#</th><th>Prize</th><th>Status</th></tr>${g.giveaways.slice(-10).reverse().map(x => `<tr><td>${x.id}</td><td>${esc(x.prize)}</td><td>${x.ended ? 'ended' : 'running'}</td></tr>`).join('')}</table>` : '<p class="muted">None.</p>'}
    </div>
    <p><a href="/">← Back to website</a></p>
  `);
}

function num(v, fallback, min, max) {
  const n = parseInt(v, 10);
  if (isNaN(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}
function applyFormSettings(store, guildId, p) {
  const g = store.getGuild(guildId);
  const c = g.config;
  const idOrNull = (v) => { const s = String(v || '').trim(); return s ? s : null; };
  c.welcomeChannelId = idOrNull(p.get('welcomeChannelId'));
  c.welcomeMessage = p.get('welcomeMessage') || '';
  c.goodbyeChannelId = idOrNull(p.get('goodbyeChannelId'));
  c.goodbyeMessage = p.get('goodbyeMessage') || '';
  c.autoRoleId = idOrNull(p.get('autoRoleId'));
  c.modLogChannelId = idOrNull(p.get('modLogChannelId'));
  c.ticketCategoryId = idOrNull(p.get('ticketCategoryId'));
  c.ticketSupportRoleId = idOrNull(p.get('ticketSupportRoleId'));
  c.ticketLogChannelId = idOrNull(p.get('ticketLogChannelId'));
  c.showcaseChannelId = idOrNull(p.get('showcaseChannelId'));
  c.dailyPromptEnabled = p.get('dailyPromptEnabled') === 'on';
  c.dailyPromptChannelId = idOrNull(p.get('dailyPromptChannelId'));
  const t = p.get('dailyPromptTime') || '';
  if (/^\d{1,2}:\d{2}$/.test(t)) c.dailyPromptTime = t.padStart(5, '0');
  c.youtubeChannelId = String(p.get('youtubeChannelId') || '').trim();
  c.youtubeAnnounceChannelId = idOrNull(p.get('youtubeAnnounceChannelId'));
  c.warnTimeoutAt = num(p.get('warnTimeoutAt'), 3, 1, 20);
  c.warnTimeoutMinutes = num(p.get('warnTimeoutMinutes'), 60, 1, 40320);
  c.automod.enabled = p.has('automodEnabled');
  c.automod.deleteLinks = p.has('automodDeleteLinks');
  c.automod.deleteInvites = p.has('automodDeleteInvites');
  c.automod.spamLimit = num(p.get('spamLimit'), 6, 3, 50);
  c.automod.spamWindowSec = num(p.get('spamWindowSec'), 5, 2, 60);
  c.automod.maxCapsPercent = num(p.get('maxCapsPercent'), 70, 40, 100);
  c.automod.maxCapsLength = num(p.get('maxCapsLength'), 12, 4, 100);
  c.automod.bannedWords = String(p.get('bannedWords') || '').split(/[\n,]/).map(s => s.trim().toLowerCase()).filter(Boolean).slice(0, 200);
  c.schedule = p.get('schedule') || '';
  c.resources = String(p.get('resources') || '').split('\n').map(line => {
    const i = line.indexOf('|');
    if (i < 0) return null;
    const name = line.slice(0, i).trim(), url = line.slice(i + 1).trim();
    return name && /^https?:\/\//i.test(url) ? { name, url } : null;
  }).filter(Boolean).slice(0, 50);
  store.saveNow();
  return g;
}

async function handleAdmin(req, res, url, ctx) {
  const p = url.pathname;
  const cfgNow = cfg();
  const session = sessionUser(req);

  if (p === '/admin/login' && req.method === 'GET') {
    if (session) return redirect(res, '/admin');
    return sendHtml(res, 200, loginPage());
  }
  if (p === '/admin/login' && req.method === 'POST') {
    const body = await readBody(req).catch(() => '');
    const form = new URLSearchParams(body);
    const username = form.get('username') || '';
    const password = form.get('password') || '';
    if (!cfgNow.password) return sendHtml(res, 503, loginPage('Panel password is not set on the server.'));
    if (!isAllowedAdmin(username) || !passEq(password, cfgNow.password)) {
      return sendHtml(res, 401, loginPage('Wrong username or password.'));
    }
    const token = createSessionToken(username);
    return redirect(res, '/admin', { 'Set-Cookie': `swot_admin=${encodeURIComponent(token)}; HttpOnly; Path=/admin; Max-Age=${7 * 86400}; SameSite=Lax` });
  }
  if (p === '/admin/logout') {
    if (req.method === 'POST') {
      const body = await readBody(req).catch(() => '');
      const form = new URLSearchParams(body);
      if (!session || form.get('csrf') !== csrfFor(session.user)) return sendHtml(res, 403, layout('Blocked', '<h1>Blocked</h1><p>Bad CSRF token. <a href="/admin">Back</a></p>'));
    }
    return redirect(res, '/admin/login', { 'Set-Cookie': 'swot_admin=; HttpOnly; Path=/admin; Max-Age=0; SameSite=Lax' });
  }

  // JSON API
  if (p.startsWith('/admin/api/')) {
    if (!session) return sendJson(res, 401, { error: 'Not signed in. Use the login page or X-Admin-Username/X-Admin-Password headers.' });
    const client = getClient(ctx);
    if (p === '/admin/api/state' && req.method === 'GET') {
      const guildId = url.searchParams.get('guild') || '';
      const guilds = client ? [...client.guilds.cache.values()].map(x => ({ id: x.id, name: x.name, members: x.memberCount })) : [];
      const g = guildId ? ctx.store.getGuild(guildId) : null;
      return sendJson(res, 200, { bot: client && client.user ? client.user.tag : null, guilds, config: g ? g.config : null, stats: ctx.store.data.global });
    }
    if (p === '/admin/api/settings' && req.method === 'POST') {
      if (session.via === 'cookie' && req.headers['x-csrf'] !== csrfFor(session.user)) return sendJson(res, 403, { error: 'Missing/invalid x-csrf header.' });
      let data; try { data = JSON.parse(await readBody(req)); } catch { return sendJson(res, 400, { error: 'Invalid JSON.' }); }
      const gid = String(data.guildId || '');
      if (!gid) return sendJson(res, 400, { error: 'guildId required.' });
      const g = ctx.store.getGuild(gid);
      const patch = data.config || {};
      for (const k of Object.keys(patch)) {
        if (k === 'automod' && patch.automod) Object.assign(g.config.automod, patch.automod);
        else if (k in g.config) g.config[k] = patch[k];
      }
      ctx.store.saveNow();
      return sendJson(res, 200, { ok: true, config: g.config });
    }
    return sendJson(res, 404, { error: 'Not found.' });
  }

  // everything below needs a session
  if (!session) return redirect(res, '/admin/login');
  if (p === '/admin' && req.method === 'GET') {
    return sendHtml(res, 200, dashboardPage(ctx, session.user, url.searchParams.get('guild') || ''));
  }
  if (p === '/admin/settings' && req.method === 'POST') {
    const form = new URLSearchParams(await readBody(req));
    if (form.get('csrf') !== csrfFor(session.user)) return sendHtml(res, 403, layout('Blocked', '<h1>Blocked</h1><p>Bad CSRF token. <a href="/admin">Back to panel</a></p>'));
    const gid = String(form.get('guildId') || '').trim();
    if (!gid) return sendHtml(res, 400, layout('Error', '<h1>No server selected</h1><p><a href="/admin">Back</a></p>'));
    applyFormSettings(ctx.store, gid, form);
    return redirect(res, '/admin?guild=' + encodeURIComponent(gid));
  }
  if (p === '/admin/action' && req.method === 'POST') {
    const form = new URLSearchParams(await readBody(req));
    if (form.get('csrf') !== csrfFor(session.user)) return sendHtml(res, 403, layout('Blocked', '<h1>Blocked</h1><p>Bad CSRF token. <a href="/admin">Back</a></p>'));
    const gid = String(form.get('guildId') || '').trim();
    const action = form.get('action') || '';
    const back = '/admin?guild=' + encodeURIComponent(gid);
    const done = (msg) => sendHtml(res, 200, layout('Done', `<h1>✅ Done</h1><div class="card">${esc(msg)}</div><p><a href="${esc(back)}">← Back to panel</a></p>`));
    try {
      const bot = ctx.botControl || {};
      if (action === 'announce') await bot.postAnnouncement(gid, form.get('channelId') || '', form.get('title') || '', form.get('message') || '', form.has('pingEveryone'));
      else if (action === 'rawmessage') await bot.postRawMessage(gid, form.get('channelId') || '', form.get('message') || '');
      else if (action === 'dailyprompt') await bot.postDailyPrompt(gid, form.get('channelId') || '');
      else if (action === 'youtube') await bot.checkYouTubeNow(gid);
      else if (action === 'feeds') await bot.checkFeedsNow(gid);
      else if (action === 'reloadcommands') await bot.reloadCommands();
      else if (action === 'restart') { done('Restarting bot process — bot-hosting will restart it. Panel back in a few seconds.'); setTimeout(() => process.exit(0), 600); return; }
      else return sendHtml(res, 400, layout('Error', '<h1>Unknown action</h1><p><a href="/admin">Back</a></p>'));
      return done(`Action “${action}” completed for server ${gid}.`);
    } catch (e) {
      return sendHtml(res, 500, layout('Error', `<h1>❌ Action failed</h1><div class="card">${esc(e.message)}</div><p><a href="${esc(back)}">← Back to panel</a></p>`));
    }
  }
  return sendHtml(res, 404, layout('Not found', '<h1>404</h1><p><a href="/admin">Panel</a></p>'));
}

module.exports = { handleAdmin, cfg, parseAdminList, isAllowedAdmin, createSessionToken, verifySessionToken, csrfFor, applyFormSettings };
