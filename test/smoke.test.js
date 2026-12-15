'use strict';
/* Smoke tests — no Discord token, no AI key, no network required.
   Run: npm test */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.WEB_PORT = '18741';
delete process.env.AI_API_KEY; delete process.env.OPENAI_API_KEY; delete process.env.DISCORD_TOKEN;
delete process.env.WEB_ENABLED;

(async () => {
  // helpers
  const h = require('../src/helpers');
  assert.strictEqual(h.parseDuration('5m'), 300000);
  assert.strictEqual(h.parseDuration('1h'), 3600000);
  assert.strictEqual(h.parseDuration('2d'), 172800000);
  assert.strictEqual(h.parseDuration('nonsense'), null);
  assert.ok(h.chunk('x'.repeat(5000)).length >= 3);
  assert.ok(h.snowflakeToDate('0') instanceof Date);
  console.log('✓ helpers');

  // store
  const { Store } = require('../src/store');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'swot-'));
  const store = new Store(path.join(tmp, 'db.json'));
  const g = store.getGuild('123');
  assert.strictEqual(g.config.automod.enabled, true);
  g.xp.u1 = { xp: 250, level: 2 };
  store.saveNow();
  const store2 = new Store(path.join(tmp, 'db.json'));
  assert.strictEqual(store2.getGuild('123').xp.u1.xp, 250);
  store2.pushMemory('c:u', 'user', 'hello');
  assert.strictEqual(store2.getMemory('c:u').length, 1);
  console.log('✓ store persistence');

  // features (offline generators)
  const f = require('../src/features');
  assert.match(f.randomIdea('robot chef'), /robot chef/);
  assert.match(f.storyboard('A cat astronaut', 4), /Scene 1/);
  assert.match(f.script('Lost umbrella', 'Sam, Bea', 2), /SAM|Sam/);
  const sum = f.extractiveSummary('Cats sleep a lot. Cats sleep sixteen hours a day. Dogs bark at mail carriers. Birds migrate south in winter. Cats dream in REM sleep like humans.', 2);
  assert.ok(sum.length > 10 && sum.length < 300, 'summary: ' + sum);
  const t = f.triviaQuestion();
  assert.strictEqual(t.options.length, 4);
  assert.ok(t.answer >= 0 && t.answer < 4);
  assert.ok(f.shipPercent('a', 'b') >= 0 && f.shipPercent('a', 'b') <= 100);
  assert.ok(f.dailyPrompt().length > 10);
  console.log('✓ features');

  // AI offline fallback
  const ai = require('../src/ai');
  assert.strictEqual(ai.isEnabled(), false);
  const r = await ai.chat([{ role: 'user', content: 'give me an animation idea about a dragon chef' }]);
  assert.strictEqual(r.offline, true);
  assert.match(r.content, /idea/i);
  const tool = await ai.offlineToolAnswer('roll dice please', { store, guild: null, channelId: 'c1', userId: 'u1' });
  assert.match(tool, /Rolled/);
  console.log('✓ ai offline fallback + tools');

  // commands load + registry sanity
  const files = ['aiCommands', 'animation', 'moderation', 'community', 'utility', 'fun', 'admin'];
  const all = [];
  for (const file of files) for (const c of require(path.join('..', 'src', 'commands', file + '.js'))) all.push(c);
  const names = all.map(c => c.data.name);
  assert.strictEqual(new Set(names).size, names.length, 'duplicate command names: ' + names);
  assert.ok(all.length >= 40, 'expected >=40 commands, got ' + all.length);
  for (const need of ['ai', 'idea', 'storyboard', 'script', 'showcase', 'ticket', 'poll', 'giveaway', 'remind', 'level', 'ban', 'warn', 'setup', 'youtube', 'feed', 'weather', 'help']) {
    assert.ok(names.includes(need), 'missing command /' + need);
  }
  // every command must serialize for Discord registration (catches missing descriptions etc.)
  for (const c of all) { const j = c.data.toJSON(); assert.ok(j.name && j.description, 'bad command payload: ' + c.data.name); }
  console.log(`✓ ${all.length} commands registered: ${names.join(', ')}`);

  // index.js loads without a token (does not auto-login when required)
  const main = require('../index.js');
  assert.ok(Array.isArray(main.allCommands) && main.allCommands.length === all.length);
  console.log('✓ index.js loads');

  // website server
  const { startWebsite } = require('../src/web/server');
  const srv = startWebsite({ client: null, store, startedAt: Date.now(), getCommands: () => all.map(c => { const j = c.data.toJSON(); return { name: j.name, description: j.description, category: c.category }; }) });
  assert.ok(srv, 'website server should start');
  await new Promise(res => srv.once('listening', res));
  const base = 'http://127.0.0.1:18741';
  const home = await (await fetch(base + '/')).text();
  assert.match(home, /Swotistic Animations/);
  const stats = await (await fetch(base + '/api/stats')).json();
  assert.strictEqual(stats.commands, all.length);
  const cmds = await (await fetch(base + '/api/commands')).json();
  assert.ok(cmds.some(c => c.name === 'ai'));
  const health = await (await fetch(base + '/api/health')).json();
  assert.strictEqual(health.ok, true);
  const notFound = await fetch(base + '/nope.txt');
  assert.strictEqual(notFound.status, 404);
  console.log('✓ website + api');
  srv.close();
  await new Promise(r => setTimeout(r, 200));

  // bot-hosting path: panel assigns SERVER_PORT; ensure the site binds to it when WEB_PORT is unset
  delete process.env.WEB_PORT;
  process.env.SERVER_PORT = '18742';
  const srv2 = startWebsite({ client: null, store, startedAt: Date.now(), getCommands: () => [] });
  await new Promise(res => srv2.once('listening', res));
  const h2 = await (await fetch('http://127.0.0.1:18742/api/health')).json();
  assert.strictEqual(h2.ok, true);
  console.log('✓ SERVER_PORT fallback (bot-hosting primary port)');
  srv2.close();
  delete process.env.SERVER_PORT;

  // ---- browser control panel (/admin) ----
  process.env.ADMIN_USERNAMES = 'testboss,otheradmin';
  process.env.ADMIN_PASSWORD = 'testpass123';
  const admin = require('../src/web/admin');
  assert.strictEqual(admin.isAllowedAdmin('TestBoss'), true);
  assert.strictEqual(admin.isAllowedAdmin('testboss#9999'), true);
  assert.strictEqual(admin.isAllowedAdmin('rando'), false);
  const tok = admin.createSessionToken('TestBoss');
  assert.strictEqual(admin.verifySessionToken(tok), 'testboss');
  assert.strictEqual(admin.verifySessionToken(tok + 'x'), null);
  process.env.WEB_PORT = '18743';
  let rawCalled = false;
  const srv3 = startWebsite({ client: null, getClient: () => null, store, startedAt: Date.now(), getCommands: () => [], botControl: { postRawMessage: async () => { rawCalled = true; } } });
  await new Promise(res => srv3.once('listening', res));
  const A = 'http://127.0.0.1:18743';
  let rr = await fetch(A + '/admin', { redirect: 'manual' });
  assert.strictEqual(rr.status, 302);
  rr = await fetch(A + '/admin/login', { method: 'POST', body: new URLSearchParams({ username: 'testboss', password: 'wrong' }), redirect: 'manual' });
  assert.strictEqual(rr.status, 401);
  rr = await fetch(A + '/admin/login', { method: 'POST', body: new URLSearchParams({ username: 'TestBoss', password: 'testpass123' }), redirect: 'manual' });
  assert.strictEqual(rr.status, 302);
  const cookie = (rr.headers.get('set-cookie') || '').split(';')[0];
  assert.ok(cookie.startsWith('swot_admin='), 'session cookie set');
  const dash = await (await fetch(A + '/admin?guild=999888', { headers: { Cookie: cookie } })).text();
  assert.match(dash, /Control Panel/); assert.match(dash, /Save settings/);
  const csrf = (dash.match(/name="csrf" value="([^"]+)"/) || [])[1];
  assert.ok(csrf, 'csrf token present');
  // settings without CSRF -> blocked
  rr = await fetch(A + '/admin/settings', { method: 'POST', body: new URLSearchParams({ guildId: '999888', welcomeMessage: 'hacked' }), headers: { Cookie: cookie }, redirect: 'manual' });
  assert.strictEqual(rr.status, 403);
  // settings with CSRF -> saved
  rr = await fetch(A + '/admin/settings', { method: 'POST', body: new URLSearchParams({ csrf, guildId: '999888', welcomeMessage: 'Hello {user}!' }), headers: { Cookie: cookie }, redirect: 'manual' });
  assert.strictEqual(rr.status, 302);
  assert.strictEqual(store.getGuild('999888').config.welcomeMessage, 'Hello {user}!');
  // api state + action
  const state = await (await fetch(A + '/admin/api/state?guild=999888', { headers: { Cookie: cookie } })).json();
  assert.strictEqual(state.config.welcomeMessage, 'Hello {user}!');
  rr = await fetch(A + '/admin/action', { method: 'POST', body: new URLSearchParams({ csrf, guildId: '999888', action: 'rawmessage', channelId: '123', message: 'hi there' }), headers: { Cookie: cookie } });
  assert.strictEqual(rr.status, 200); assert.strictEqual(rawCalled, true);
  console.log('✓ browser control panel (login, CSRF, settings, actions, api)');
  srv3.close();
  delete process.env.ADMIN_USERNAMES; delete process.env.ADMIN_PASSWORD; delete process.env.WEB_PORT;

  console.log('\nALL SMOKE TESTS PASSED ✅');
  process.exit(0);
})().catch(e => { console.error('\n❌ TEST FAILED:', e); process.exit(1); });
