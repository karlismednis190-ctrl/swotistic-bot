'use strict';
/* AI client — any OpenAI-compatible provider (OpenAI, Groq, Gemini, OpenRouter,
   DeepSeek, Together, local Ollama…). Configured purely by env vars:
     AI_API_KEY, AI_BASE_URL (default https://api.openai.com/v1), AI_MODEL (default gpt-4o-mini)
   Falls back to the built-in offline brain (features.js) when no key is set. */

const features = require('./features');

const SYSTEM = `You are the Swotistic Animations assistant — a friendly AI inside a Discord server for an animation studio/community. You help with: animation ideas, storyboards, scripts, thumbnails/titles, captions, coding, homework-style explanations, summaries, translations, brainstorming, and answering general questions. Be concise, warm, and practical. Use light formatting that reads well in Discord (bold, short lists, line breaks; avoid huge tables and markdown headings). If asked something you don't know, say so honestly instead of inventing facts. Never claim you can do things outside this chat (e.g. ban users, delete messages, post videos) — use your tools for concrete actions like weather, reminders, dice, idea generation and server info.`;

function cfg() {
  return {
    key: process.env.AI_API_KEY || process.env.OPENAI_API_KEY || '',
    base: (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
    model: process.env.AI_MODEL || process.env.OPENAI_MODEL || 'gpt-4o-mini',
    imageModel: process.env.AI_IMAGE_MODEL || 'dall-e-3'
  };
}
function isEnabled() { const c = cfg(); return Boolean(c.key); }

async function fetchJson(url, opts, timeoutMs = 60000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...opts, signal: ctl.signal });
    const text = await res.text();
    let json; try { json = JSON.parse(text); } catch { json = { raw: text }; }
    if (!res.ok) {
      const msg = (json.error && (json.error.message || json.error)) || json.message || text.slice(0, 300) || `HTTP ${res.status}`;
      throw new Error(`AI provider error (${res.status}): ${String(msg).slice(0, 400)}`);
    }
    return json;
  } finally { clearTimeout(t); }
}

/**
 * Chat with tool-calling loop.
 * @param messages [{role,content}]
 * @param opts {tools, toolExecutor(name,argsObj)->string, temperature}
 */
async function chat(messages, opts = {}) {
  const c = cfg();
  if (!c.key) {
    const lastUser = [...messages].reverse().find(m => m.role === 'user');
    const content = typeof (lastUser && lastUser.content) === 'string' ? lastUser.content : 'Tell me what you need help with!';
    return { content: features.offlineChat(content), offline: true, model: 'offline' };
  }
  const msgs = [{ role: 'system', content: SYSTEM }, ...messages];
  let rounds = 0;
  while (true) {
    rounds++;
    const body = { model: c.model, messages: msgs, temperature: opts.temperature ?? 0.7 };
    if (opts.tools && opts.tools.length && rounds <= 5) body.tools = opts.tools;
    const json = await fetchJson(`${c.base}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.key}` },
      body: JSON.stringify(body)
    });
    const msg = json.choices && json.choices[0] && json.choices[0].message;
    if (!msg) throw new Error('AI provider returned no message. Check AI_MODEL / AI_BASE_URL.');
    if (msg.tool_calls && msg.tool_calls.length && opts.toolExecutor && rounds < 5) {
      msgs.push(msg);
      for (const call of msg.tool_calls) {
        let args = {};
        try { args = JSON.parse(call.function.arguments || '{}'); } catch { args = {}; }
        let result;
        try { result = await opts.toolExecutor(call.function.name, args); }
        catch (e) { result = `Tool error: ${e.message}`; }
        msgs.push({ role: 'tool', tool_call_id: call.id, content: String(result).slice(0, 4000) });
      }
      continue;
    }
    return { content: (msg.content || '').trim() || '(the AI returned an empty reply)', offline: false, model: c.model };
  }
}

async function generateImage(prompt) {
  const c = cfg();
  if (!c.key) throw new Error('No AI key configured. Owner: set AI_API_KEY in bot-hosting.net → Environment (image generation works with an OpenAI key; see DEPLOY.md).');
  const json = await fetchJson(`${c.base}/images/generations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.key}` },
    body: JSON.stringify({ model: c.imageModel, prompt: String(prompt).slice(0, 1000), n: 1, size: '1024x1024' })
  }, 120000);
  const item = json.data && json.data[0];
  if (!item) throw new Error('Image provider returned no image.');
  if (item.url) return { url: item.url };
  if (item.b64_json) return { buffer: Buffer.from(item.b64_json, 'base64') };
  throw new Error('Image provider returned an unexpected response.');
}

async function describeImage(imageUrl, prompt) {
  const c = cfg();
  const q = prompt || 'Describe this image in detail: what\'s happening, style, colours, and anything an animator should note.';
  if (!c.key) return { content: `🖼️ I can't view images in offline mode. Owner: add an AI_API_KEY with a vision-capable model (e.g. gpt-4o-mini) in bot-hosting.net → Environment, then restart.\n\nDirect link: ${imageUrl}`, offline: true };
  return chat([{ role: 'user', content: [{ type: 'text', text: q }, { type: 'image_url', image_url: { url: imageUrl } }] }]);
}

// ---- external free helpers (no key) ----
async function weather(city) {
  const url = `https://wttr.in/${encodeURIComponent(city)}?format=j1`;
  const json = await fetchJson(url, { headers: { 'Accept': 'application/json' } }, 20000);
  const cur = json.current_condition && json.current_condition[0];
  const area = json.nearest_area && json.nearest_area[0];
  if (!cur) throw new Error(`Couldn't find weather for "${city}".`);
  const v = (x) => (x && typeof x === 'object' ? (x.value || '') : (x || ''));
  const place = area ? `${v(area.areaName[0] || area.areaName)}, ${v(area.country[0] || area.country)}`.replace(/^, |, $/g, '') : city;
  return `${place}: ${cur.weatherDesc[0].value}, ${cur.temp_C}°C (feels like ${cur.FeelsLikeC}°C), humidity ${cur.humidity}%, wind ${cur.windspeedKmph} km/h.`;
}

async function webSearch(query) {
  try {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
    const json = await fetchJson(url, {}, 20000);
    const parts = [];
    if (json.AbstractText) parts.push(json.AbstractText);
    const rel = (json.RelatedTopics || []).slice(0, 5);
    for (const r of rel) { if (r.Text) parts.push(`• ${r.Text}`); else if (r.Topics) for (const t of r.Topics.slice(0, 3)) if (t.Text) parts.push(`• ${t.Text}`); }
    if (parts.length) return parts.join('\n').slice(0, 3500);
  } catch { /* fall through to lite html */ }
  try {
    const res = await fetch(`https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`, { headers: { 'User-Agent': 'SwotisticBot/1.0' } });
    const html = await res.text();
    const links = [...html.matchAll(/<a[^>]*class=['"]result-link['"][^>]*>(.*?)<\/a>/g)].slice(0, 5).map(m => m[1].replace(/<[^>]+>/g, '').trim());
    if (links.length) return 'Search results:\n' + links.map(l => `• ${l}`).join('\n');
  } catch { /* ignore */ }
  return `I couldn't fetch live search results for "${query}" right now (the search service may be blocking bots). Try again in a moment, or rephrase.`;
}

const TOOLS = [
  { type: 'function', function: { name: 'get_weather', description: 'Get current weather for a city.', parameters: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] } } },
  { type: 'function', function: { name: 'web_search', description: 'Search the web for current facts.', parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } } },
  { type: 'function', function: { name: 'roll_dice', description: 'Roll dice fairly.', parameters: { type: 'object', properties: { sides: { type: 'integer' }, count: { type: 'integer' } } } } },
  { type: 'function', function: { name: 'random_animation_idea', description: 'Generate a random animation idea (optional theme).', parameters: { type: 'object', properties: { theme: { type: 'string' } } } } },
  { type: 'function', function: { name: 'server_stats', description: 'Get stats about this Discord server (members, channels, XP leaders).', parameters: { type: 'object', properties: {} } } },
  { type: 'function', function: { name: 'set_reminder', description: 'Set a reminder for the requesting user in this channel.', parameters: { type: 'object', properties: { minutesFromNow: { type: 'number' }, message: { type: 'string' } }, required: ['minutesFromNow', 'message'] } } },
  { type: 'function', function: { name: 'current_time', description: 'Get the current date and time (UTC).', parameters: { type: 'object', properties: {} } } }
];

function makeToolExecutor(ctx) {
  // ctx: {interaction?, guild, channelId, userId, store}
  return async (name, args) => {
    switch (name) {
      case 'get_weather': return weather(args.city || 'London');
      case 'web_search': return webSearch(args.query || '');
      case 'roll_dice': {
        const sides = Math.max(2, Math.min(1000, args.sides || 6));
        const count = Math.max(1, Math.min(20, args.count || 1));
        const rolls = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * sides));
        return `Rolled ${count}d${sides}: ${rolls.join(', ')} (total ${rolls.reduce((a, b) => a + b, 0)})`;
      }
      case 'random_animation_idea': return features.randomIdea(args.theme || undefined);
      case 'current_time': return new Date().toUTCString();
      case 'server_stats': {
        const g = ctx.guild;
        if (!g) return 'This is a DM — no server stats available.';
        const top = Object.entries(ctx.store.getGuild(g.id).xp).sort((a, b) => b[1].xp - a[1].xp).slice(0, 3)
          .map(([uid, v]) => `<@${uid}> level ${v.level} (${v.xp} XP)`).join(', ') || 'no XP yet';
        return `Server: ${g.name} | members: ${g.memberCount} | channels: ${g.channels.cache.size} | top XP: ${top}`;
      }
      case 'set_reminder': {
        const mins = Math.max(1, Math.min(60 * 24 * 30, Number(args.minutesFromNow) || 10));
        const due = Date.now() + mins * 60000;
        const gd = ctx.store.getGuild(ctx.guild ? ctx.guild.id : 'dm');
        gd.reminders.push({ id: 'r' + Date.now().toString(36), userId: ctx.userId, channelId: ctx.channelId, guildId: ctx.guild ? ctx.guild.id : null, dueAt: due, message: args.message || 'Reminder!' });
        ctx.store.save();
        return `Reminder set for ${Math.round(mins)} minute(s) from now in this channel.`;
      }
      default: return `Unknown tool: ${name}`;
    }
  };
}

/** Offline-capable simple tool handling for /ai agent when no key is set. */
async function offlineToolAnswer(prompt, ctx) {
  const p = String(prompt).toLowerCase();
  const exec = makeToolExecutor(ctx);
  if (/weather/.test(p)) {
    const m = prompt.match(/weather(?:\s+in)?\s+([a-zA-Z ]+?)(?:\?|$)/i);
    return '🌦️ ' + await exec('get_weather', { city: m ? m[1].trim() : 'London' });
  }
  if (/roll|dice/.test(p)) return '🎲 ' + await exec('roll_dice', {});
  if (/idea/.test(p)) return features.randomIdea();
  if (/time|date/.test(p)) return '🕐 ' + await exec('current_time', {});
  if (/server stats|how many members/.test(p)) return '📊 ' + await exec('server_stats', {});
  return features.offlineChat(prompt);
}

module.exports = { cfg, isEnabled, chat, generateImage, describeImage, weather, webSearch, TOOLS, makeToolExecutor, offlineToolAnswer, SYSTEM };
