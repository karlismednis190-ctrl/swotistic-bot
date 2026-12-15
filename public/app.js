// Swotistic Animations website — live stats + command explorer (no dependencies)
(function () {
  // animated background: floating film-frames / sparkles
  var cv = document.getElementById('bg'), cx = cv.getContext('2d'), W, H, parts = [];
  function resize() { W = cv.width = innerWidth; H = cv.height = innerHeight; }
  addEventListener('resize', resize); resize();
  for (var i = 0; i < 70; i++) parts.push({ x: Math.random(), y: Math.random(), s: Math.random() * 3 + 1, v: Math.random() * .0006 + .0002, hue: Math.random() < .5 ? '139,92,246' : '236,72,153', a: Math.random() * .5 + .15, rect: Math.random() < .3 });
  (function tick() {
    cx.clearRect(0, 0, W, H);
    var g = cx.createRadialGradient(W * .2, H * .1, 0, W * .2, H * .1, W * .7);
    g.addColorStop(0, 'rgba(139,92,246,.16)'); g.addColorStop(1, 'rgba(11,7,20,0)');
    cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    parts.forEach(function (p) {
      p.y -= p.v; if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
      cx.fillStyle = 'rgba(' + p.hue + ',' + p.a + ')';
      if (p.rect) cx.fillRect(p.x * W, p.y * H, p.s * 9, p.s * 6);
      else { cx.beginPath(); cx.arc(p.x * W, p.y * H, p.s, 0, 7); cx.fill(); }
    });
    requestAnimationFrame(tick);
  })();

  function fmtUptime(s) { if (!s) return '—'; var d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return (d ? d + 'd ' : '') + h + 'h ' + m + 'm'; }
  function set(k, v) { var el = document.querySelector('[data-k="' + k + '"]'); if (el) el.textContent = v; }

  fetch('/api/stats').then(function (r) { return r.json(); }).then(function (s) {
    set('servers', s.servers); set('users', s.users.toLocaleString()); set('commands', s.commands);
    set('commandsUsed', s.commandsUsed.toLocaleString()); set('uptime', fmtUptime(s.uptimeSec));
    var st = document.getElementById('aiStatus');
    if (st) st.textContent = s.aiEnabled ? '🤖 AI is ON — full chat, code, writing & image generation enabled.' : '🤖 AI is in offline-brain mode — add an AI_API_KEY (see Setup) to unlock full conversational AI. Everything else works now.';
    if (s.inviteUrl) ['inviteTop', 'inviteHero'].forEach(function (id) { var a = document.getElementById(id); if (a) a.href = s.inviteUrl; });
  }).catch(function () { set('servers', '—'); set('users', '—'); set('commands', '—'); set('commandsUsed', '—'); set('uptime', '—'); });

  var all = [], activeCat = 'All';
  var list = document.getElementById('cmdList'), q = document.getElementById('q'), catsEl = document.getElementById('cats'), countEl = document.getElementById('cmdCount');
  function render() {
    var term = (q.value || '').toLowerCase();
    var shown = all.filter(function (c) { return (activeCat === 'All' || c.category === activeCat) && (!term || (c.name + ' ' + c.description).toLowerCase().indexOf(term) > -1); });
    countEl.textContent = '(' + shown.length + ' / ' + all.length + ')';
    list.innerHTML = shown.length ? shown.map(function (c) {
      return '<article class="cmd"><span class="cat">' + c.category + '</span><br><code class="cmdname">/' + c.name + '</code><p>' + c.description + '</p></article>';
    }).join('') : '<p class="sub">No commands match that search.</p>';
  }
  function renderCats() {
    var cats = ['All'].concat(Array.from(new Set(all.map(function (c) { return c.category; }))));
    catsEl.innerHTML = cats.map(function (c) { return '<button class="chip' + (c === activeCat ? ' active' : '') + '" data-cat="' + c.replace(/"/g, '') + '">' + c + '</button>'; }).join('');
    catsEl.querySelectorAll('.chip').forEach(function (b) { b.onclick = function () { activeCat = b.getAttribute('data-cat'); renderCats(); render(); }; });
  }
  q.addEventListener('input', render);
  fetch('/api/commands').then(function (r) { return r.json(); }).then(function (cmds) {
    all = cmds; renderCats(); render();
  }).catch(function () { list.innerHTML = '<p class="sub">Couldn\'t load the live command list — run <code>/help</code> in Discord, or serve this page through the bot (same deployment).</p>'; });
})();
