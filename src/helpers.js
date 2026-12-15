'use strict';
const { EmbedBuilder, PermissionFlagsBits } = require('discord.js');

const BRAND = 0x8b5cf6; // violet
const BRAND2 = 0xec4899; // pink accent

function okEmbed(title, description, color = BRAND) {
  return new EmbedBuilder().setColor(color).setTitle(title).setDescription(description || '').setTimestamp();
}
function errEmbed(description) {
  return new EmbedBuilder().setColor(0xef4444).setTitle('⚠️ Something went wrong').setDescription(String(description).slice(0, 1500));
}
function brandFooter(embed) { return embed.setFooter({ text: 'Swotistic Animations • /ai ask — ask me anything' }); }

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

function parseDuration(input, defaultUnit = 'm') {
  if (input == null) return null;
  if (typeof input === 'number') return input * 60000;
  const s = String(input).trim().toLowerCase();
  if (!s) return null;
  const m = s.match(/^(\d+(?:\.\d+)?)\s*(ms|s|sec|secs|m|min|mins|h|hr|hrs|d|day|days|w)?$/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  const unit = m[2] || defaultUnit;
  const mult = { ms: 1, s: 1000, sec: 1000, secs: 1000, m: 60000, min: 60000, mins: 60000, h: 3600000, hr: 3600000, hrs: 3600000, d: 86400000, day: 86400000, days: 86400000, w: 604800000 };
  return Math.round(n * (mult[unit] || 60000));
}

function fmtDuration(ms) {
  if (!ms || ms < 0) return '0s';
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60); if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60); if (h < 24) return `${h}h ${m % 60}m`;
  const d = Math.floor(h / 24); return `${d}d ${h % 24}h`;
}

function chunk(text, size = 1900) {
  const str = String(text || '');
  const out = [];
  let rest = str;
  while (rest.length > size) {
    let cut = rest.lastIndexOf('\n', size);
    if (cut < size * 0.4) cut = rest.lastIndexOf('. ', size);
    if (cut < size * 0.4) cut = size;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out.length ? out : ['(empty)'];
}

// Reply with long text split across messages, respecting ephemeral flag.
async function replyLong(interaction, text, ephemeral = false) {
  const parts = chunk(text);
  for (let i = 0; i < parts.length; i++) {
    const opts = { content: parts[i], ephemeral };
    if (i === 0 && parts.length > 1) opts.content = parts[i]; // plain text keeps code fences sane
    if (!interaction.replied && !interaction.deferred) await interaction.reply(opts);
    else await interaction.followUp(opts);
  }
}

function hasPerm(interaction, perm, member) {
  const m = member || interaction.member;
  if (!m) return false;
  if (typeof m.permissions?.has === 'function') return m.permissions.has(perm, true);
  return false;
}

async function requirePerm(interaction, perm, label) {
  if (interaction.inGuild && interaction.inGuild() && !hasPerm(interaction, perm)) {
    await interaction.reply({ content: `❌ You need the **${label || 'permission'}** permission to use this.`, ephemeral: true });
    return false;
  }
  return true;
}

async function logToModLog(guild, store, embed) {
  try {
    const g = store.getGuild(guild.id);
    const chId = g.config.modLogChannelId;
    if (!chId) return;
    const ch = await guild.channels.fetch(chId).catch(() => null);
    if (ch && ch.isTextBased()) await ch.send({ embeds: [embed] });
  } catch (e) { /* logging must never crash actions */ }
}

function timeUntil(ts) { return fmtDuration(ts - Date.now()); }

function snowflakeToDate(id) {
  try {
    const n = BigInt(id);
    const epoch = 1420070400000n;
    return new Date(Number((n >> 22n) + epoch));
  } catch { return null; }
}

function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

if (typeof module !== 'undefined') {
  module.exports = { BRAND, BRAND2, okEmbed, errEmbed, brandFooter, pick, parseDuration, fmtDuration, chunk, replyLong, hasPerm, requirePerm, logToModLog, timeUntil, snowflakeToDate, clamp };
}
