'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain' };

/**
 * Tiny zero-dependency website server (runs in the SAME process as the bot,
 * so one bot-hosting.net deployment hosts bot + website together).
 * ctx: { client|getClient(), store, getCommands(), startedAt, botControl? }
 * /admin (browser control panel) is delegated to ./admin.js when present.
 */
const liveClientOf = (ctx) => { try { return ctx.getClient ? ctx.getClient() : ctx.client; } catch { return ctx.client; } };
function startWebsite(ctx) {
  const publicDir = path.join(__dirname, '..', '..', 'public');
  // bot-hosting.net assigns the primary (HTTPS-forwarded) port via SERVER_PORT — never hard-code 3000 there.
  const port = Number(process.env.WEB_PORT || process.env.SERVER_PORT || process.env.PORT || 3000);
  if (String(process.env.WEB_ENABLED || 'true').toLowerCase() === 'false') {
    console.log('[web] disabled (WEB_ENABLED=false)');
    return null;
  }
  const clientId = () => process.env.CLIENT_ID || (liveClientOf(ctx) && liveClientOf(ctx).user && liveClientOf(ctx).user.id) || '';
  const inviteUrl = () => {
    const id = clientId();
    if (!id) return null;
    const perms = process.env.BOT_PERMISSIONS || '1099511628219';
    return `https://discord.com/oauth2/authorize?client_id=${id}&permissions=${perms}&scope=bot%20applications.commands`;
  };

  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const p = url.pathname;

      const json = (obj, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };

      if (p === '/admin' || p.startsWith('/admin/')) {
        const { handleAdmin } = require('./admin');
        handleAdmin(req, res, url, ctx).catch(e => { console.error('[admin]', e); if (!res.headersSent) { res.writeHead(500, { 'Content-Type': 'text/plain' }); res.end('Panel error: ' + e.message); } });
        return;
      }
      if (p === '/api/health') return json({ ok: true, uptimeSec: Math.floor((Date.now() - ctx.startedAt) / 1000), ai: Boolean(process.env.AI_API_KEY || process.env.OPENAI_API_KEY) });
      if (p === '/api/stats') {
        const lc = liveClientOf(ctx);
        let users = 0;
        if (lc && lc.guilds) lc.guilds.cache.forEach(g => { users += g.memberCount || 0; });
        return json({
          servers: lc && lc.guilds ? lc.guilds.cache.size : 0,
          users,
          commandsUsed: ctx.store.data.global.commandsUsed || 0,
          aiRequests: ctx.store.data.global.aiRequests || 0,
          commands: (() => { try { return ctx.getCommands ? ctx.getCommands().length : 0; } catch { return 0; } })(),
          uptimeSec: Math.floor((Date.now() - ctx.startedAt) / 1000),
          aiEnabled: Boolean(process.env.AI_API_KEY || process.env.OPENAI_API_KEY),
          inviteUrl: inviteUrl()
        });
      }
      if (p === '/api/commands') return json(ctx.getCommands ? ctx.getCommands() : []);
      if (p === '/api/config') return json({ inviteUrl: inviteUrl(), brand: 'Swotistic Animations', aiEnabled: Boolean(process.env.AI_API_KEY || process.env.OPENAI_API_KEY) });
      if (p === '/invite') {
        const u = inviteUrl();
        if (!u) { res.writeHead(501, { 'Content-Type': 'text/html' }); return res.end('<h1>Invite not configured</h1><p>Set CLIENT_ID in the server environment, then restart.</p>'); }
        res.writeHead(302, { Location: u }); return res.end();
      }

      // static
      let filePath = p === '/' ? '/index.html' : p === '/privacy' ? '/privacy.html' : p;
      const abs = path.normalize(path.join(publicDir, filePath));
      if (!abs.startsWith(path.normalize(publicDir))) { res.writeHead(403); return res.end('Forbidden'); }
      fs.readFile(abs, (err, data) => {
        if (err) { res.writeHead(404, { 'Content-Type': 'text/html' }); return res.end('<h1>404</h1><p>Page not found. <a href="/">Go home</a></p>'); }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(abs)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=300' });
        res.end(data);
      });
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: String(e.message || e) }));
    }
  });

  server.on('error', (e) => { console.error(`[web] server error (bot keeps running): ${e.message}`); });
  server.listen(port, '0.0.0.0', () => console.log(`[web] Swotistic Animations website on port ${port}`));
  return server;
}
module.exports = { startWebsite };
