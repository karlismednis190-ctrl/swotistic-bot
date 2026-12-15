'use strict';
/*
 * 🎬 Swotistic Animations Bot — entry point (index.js at project root for bot-hosting.net)
 * Bot + AI + website in ONE process / ONE deployment.
 * Local preview without a token:  node index.js --web-only
 */
try { process.loadEnvFile('.env'); } catch { /* on hosting, env comes from the panel */ }

const fs = require('fs');
const path = require('path');
const { Client, GatewayIntentBits, Partials, Events, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, REST, Routes, AttachmentBuilder, ActivityType, PermissionFlagsBits } = require('discord.js');

const { Store } = require('./src/store');
const { BRAND, brandFooter, chunk, errEmbed } = require('./src/helpers');
const features = require('./src/features');
const ai = require('./src/ai');
const { startWebsite } = require('./src/web/server');

const startedAt = Date.now();
const store = new Store();
const commandFiles = ['aiCommands', 'animation', 'moderation', 'community', 'utility', 'fun', 'admin'];
let allCommands = [];
for (const f of commandFiles) {
  const arr = require(path.join(__dirname, 'src', 'commands', f + '.js'));
  for (const c of arr) allCommands.push(c);
}
const commandMap = new Map(allCommands.map(c => [c.data.name, c]));
console.log(`[bot] loaded ${allCommands.length} commands: ${allCommands.map(c => '/' + c.data.name).join(', ')}`);
console.log(`[bot] AI: ${ai.isEnabled() ? `ON (${ai.cfg().model} @ ${ai.cfg().base})` : 'OFFLINE brain (no AI_API_KEY set)'}`);

// ---------------------------------------------------------------- utilities
function stripTags(s) { return String(s || '').replace(/<[^>]+>/g, '').trim(); }
function xmlTag(block, tag) { const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`)); return m ? stripTags(m[1]) : ''; }
function cdata(s) { return String(s || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim(); }

async function checkYouTube(guildId, mode) {
  const g = store.getGuild(guildId);
  const chId = g.config.youtubeChannelId;
  if (!chId) return null;
  const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(chId)}`, { headers: { 'User-Agent': 'SwotisticBot/1.0' } });
  if (!res.ok) return null;
  const xml = await res.text();
  const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(m => m[1]);
  if (!entries.length) return null;
  const first = entries[0];
  const videoId = xmlTag(first, 'yt:videoId');
  const title = cdata(xmlTag(first, 'title'));
  const link = (first.match(/<link[^>]*href="([^"]+)"/) || [])[1] || `https://youtu.be/${videoId}`;
  const info = `${title} — ${link}`;
  if (!g.config.youtubeLastVideoId) { g.config.youtubeLastVideoId = videoId; store.save(); return info; }
  if (mode === 'announce' && g.config.youtubeLastVideoId !== videoId) {
    g.config.youtubeLastVideoId = videoId; store.save();
    const guild = client.guilds.cache.get(guildId);
    const ch = g.config.youtubeAnnounceChannelId && guild ? await guild.channels.fetch(g.config.youtubeAnnounceChannelId).catch(() => null) : null;
    if (ch) {
      const e = new EmbedBuilder().setColor(BRAND).setTitle('▶️ New Swotistic Animations video!').setDescription(`**${title}**\n${link}`).setTimestamp();
      await ch.send({ content: '@everyone 🎬 New video just dropped!', embeds: [brandFooter(e)] }).catch(() => {});
    }
    return info;
  }
  if (mode === true || mode === 'peek') return info;
  return null;
}

async function checkRssFeeds(onlyGid) {
  for (const gid of (onlyGid ? [onlyGid] : store.guildIds())) {
    const g = store.getGuild(gid);
    for (const f of (g.feeds || [])) {
      try {
        const res = await fetch(f.url, { headers: { 'User-Agent': 'SwotisticBot/1.0' } });
        if (!res.ok) continue;
        const xml = await res.text();
        const blocks = [...xml.matchAll(/<(item|entry)>([\s\S]*?)<\/\1>/g)].map(m => m[2]);
        if (!blocks.length) continue;
        const b = blocks[0];
        const guid = cdata(xmlTag(b, 'guid')) || cdata(xmlTag(b, 'id')) || ((b.match(/<link[^>]*href="([^"]+)"/) || [])[1]) || cdata(xmlTag(b, 'link'));
        const title = cdata(xmlTag(b, 'title')) || 'New post';
        const link = ((b.match(/<link[^>]*href="([^"]+)"/) || [])[1]) || cdata(xmlTag(b, 'link')) || f.url;
        if (!f.lastGuid) { f.lastGuid = guid; store.save(); continue; }
        if (f.lastGuid !== guid) {
          f.lastGuid = guid; store.save();
          const guild = client.guilds.cache.get(gid);
          const ch = guild ? await guild.channels.fetch(f.announceChannelId).catch(() => null) : null;
          if (ch) await ch.send({ content: `📰 **${f.name}** — ${title}\n${link}` }).catch(() => {});
        }
      } catch (e) { console.error('[feed]', f.url, e.message); }
    }
  }
}

async function endGiveaway(gw, interaction) {
  const guild = interaction && interaction.guild ? interaction.guild : client.guilds.cache.get(gwGuildId(gw));
  const channel = guild ? await guild.channels.fetch(gw.channelId).catch(() => null) : await client.channels.fetch(gw.channelId).catch(() => null);
  if (!channel) return;
  const msg = await channel.messages.fetch(gw.messageId).catch(() => null);
  if (!msg) return;
  let entrants = [];
  const r = msg.reactions.cache.get('🎉');
  if (r) { const users = await r.users.fetch(); entrants = [...users.values()].filter(u => !u.bot); }
  const winners = [];
  const pool = [...entrants];
  while (winners.length < Math.min(gw.winnerCount, pool.length) && pool.length) winners.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  const e = new EmbedBuilder().setColor(0xec4899).setTitle('🎉 Giveaway ended!').setDescription(`**Prize:** ${gw.prize}\n**Winner(s):** ${winners.length ? winners.map(w => `${w}`).join(', ') : 'no entries 😢'}`).setTimestamp();
  await msg.edit({ content: '', embeds: [e] }).catch(() => {});
  await channel.send({ content: winners.length ? `🎊 Congratulations ${winners.map(w => `${w}`).join(', ')} — you won **${gw.prize}**!` : 'Giveaway ended with no entries.' }).catch(() => {});
  if (interaction && interaction.followUp) await interaction.followUp({ content: `✅ Giveaway ended. Winners: ${winners.map(w => `${w}`).join(', ') || 'none'}` }).catch(() => {});
}
function gwGuildId(gw) { return gw.guildId || null; }

async function createTicket(interaction, reason) {
  if (!interaction.guild) return interaction.reply({ content: 'Server only.', ephemeral: true });
  const g = store.getGuild(interaction.guildId);
  const existing = Object.values(g.tickets).find(t => t.ownerId === interaction.user.id && t.status === 'open');
  if (existing) return interaction.reply({ content: `🎫 You already have an open ticket: <#${existing.channelId}>`, ephemeral: true });
  await interaction.deferReply({ ephemeral: true }).catch(() => {});
  g.ticketCounter++;
  const name = ('ticket-' + interaction.user.username).toLowerCase().replace(/[^a-z0-9-_]/g, '').slice(0, 90) || ('ticket-' + g.ticketCounter);
  const overwrites = [
    { id: interaction.guild.id, deny: [PermissionFlagsBits.ViewChannel] },
    { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
    { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels] }
  ];
  if (g.config.ticketSupportRoleId) overwrites.push({ id: g.config.ticketSupportRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] });
  const ch = await interaction.guild.channels.create({
    name, type: ChannelType.GuildText, parent: g.config.ticketCategoryId || undefined,
    topic: `Ticket #${g.ticketCounter} for ${interaction.user.tag} — ${reason || ''}`, permissionOverwrites: overwrites
  }).catch(() => null);
  if (!ch) return interaction.followUp({ content: '❌ I couldn\'t create the ticket channel (check my Manage Channels permission / category).', ephemeral: true });
  g.tickets[ch.id] = { id: g.ticketCounter, channelId: ch.id, ownerId: interaction.user.id, status: 'open', reason: reason || '', createdAt: Date.now() };
  store.save();
  const e = new EmbedBuilder().setColor(BRAND).setTitle(`🎫 Ticket #${g.ticketCounter}`).setDescription(`Hi ${interaction.user}, welcome to your private ticket.\n${reason ? '**Reason:** ' + reason + '\n' : ''}Describe your issue and the team will be with you shortly.\n\nClick **Close ticket** when you're done.`).setTimestamp();
  const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('ticket_close').setLabel('Close ticket').setEmoji('🔒').setStyle(ButtonStyle.Danger));
  const supportMention = g.config.ticketSupportRoleId ? ` <@&${g.config.ticketSupportRoleId}>` : '';
  await ch.send({ content: `${interaction.user}${supportMention}`, embeds: [e], components: [row] });
  return interaction.followUp({ content: `✅ Ticket created: ${ch}`, ephemeral: true });
}

async function closeTicket(interaction, reason) {
  const g = store.getGuild(interaction.guildId);
  const t = g.tickets[interaction.channelId];
  if (!t || t.status !== 'open') return interaction.reply({ content: 'This isn\'t an open ticket channel.', ephemeral: true });
  const isOwner = t.ownerId === interaction.user.id;
  const isMod = interaction.member && interaction.member.permissions.has(PermissionFlagsBits.ManageGuild, true);
  const isSupport = g.config.ticketSupportRoleId && interaction.member && interaction.member.roles.cache.has(g.config.ticketSupportRoleId);
  if (!isOwner && !isMod && !isSupport) return interaction.reply({ content: '❌ Only the ticket owner, support team or admins can close this ticket.', ephemeral: true });
  await interaction.deferReply({ ephemeral: true }).catch(() => {});
  t.status = 'closed'; t.closedAt = Date.now(); t.closeReason = reason || '';
  store.save();
  // transcript
  let transcript = `Ticket #${t.id} — owner ${t.ownerId} — reason: ${t.reason}\nClosed by ${interaction.user.tag}: ${reason || ''}\n\n`;
  try {
    const msgs = await interaction.channel.messages.fetch({ limit: 100 });
    transcript += [...msgs.values()].reverse().map(m => `[${new Date(m.createdTimestamp).toISOString()}] ${m.author.tag}: ${m.content}`).join('\n');
  } catch {}
  const logId = g.config.ticketLogChannelId || g.config.modLogChannelId;
  if (logId) {
    const lch = await interaction.guild.channels.fetch(logId).catch(() => null);
    if (lch) await lch.send({ content: `🎫 Ticket #${t.id} closed by ${interaction.user} 😊\nReason: ${reason || '—'}`, files: [new AttachmentBuilder(Buffer.from(transcript, 'utf8'), { name: `ticket-${t.id}-transcript.txt` })] }).catch(() => {});
  }
  await interaction.followUp({ content: '🔒 Closing ticket… transcript saved to the log channel. This channel will be deleted.', ephemeral: true });
  setTimeout(() => interaction.channel.delete('Ticket closed').catch(() => {}), 2500);
}

const ctx = { client: null, store, allCommands, startedAt, trivia: new Map(), createTicket, closeTicket, endGiveaway, checkYouTube };

// ---------------------------------------------------------------- schedulers
function startSchedulers() {
  // reminders + giveaway expiry (every 15s)
  setInterval(async () => {
    try {
      for (const gid of store.guildIds()) {
        const g = store.getGuild(gid);
        const now = Date.now();
        const due = g.reminders.filter(r => r.dueAt <= now);
        if (due.length) {
          g.reminders = g.reminders.filter(r => r.dueAt > now);
          store.save();
          for (const r of due) {
            const ch = await client.channels.fetch(r.channelId).catch(() => null);
            if (ch) await ch.send({ content: `⏰ <@${r.userId}> — reminder: **${r.message}**` }).catch(() => {});
          }
        }
        for (const gw of g.giveaways.filter(x => !x.ended && x.endsAt <= now)) {
          gw.ended = true; gw.guildId = gid; store.save();
          await endGiveaway(gw, null).catch(e => console.error('[giveaway]', e.message));
        }
      }
    } catch (e) { console.error('[scheduler]', e.message); }
  }, 15000);

  // daily prompts (every 30s check HH:MM)
  setInterval(async () => {
    try {
      const now = new Date();
      const hhmm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
      for (const gid of store.guildIds()) {
        const g = store.getGuild(gid);
        if (g.config.dailyPromptEnabled && g.config.dailyPromptChannelId && g.config.dailyPromptTime === hhmm && g.config.lastDailyPromptDate !== now.toDateString()) {
          g.config.lastDailyPromptDate = now.toDateString(); store.save();
          const ch = await client.channels.fetch(g.config.dailyPromptChannelId).catch(() => null);
          if (ch) await ch.send({ content: `@everyone ✏️ **Today's drawing prompt:** ${features.dailyPrompt()}\nPost yours with \`/showcase submit\` — ⭐ votes decide today's favourite!` }).catch(() => {});
        }
      }
    } catch (e) { console.error('[daily]', e.message); }
  }, 30000);

  // YouTube + RSS (every 2 min)
  const pollFeeds = async () => {
    try {
      for (const gid of store.guildIds()) {
        const g = store.getGuild(gid);
        if (g.config.youtubeChannelId) await checkYouTube(gid, 'announce').catch(e => console.error('[yt]', e.message));
      }
      await checkRssFeeds();
    } catch (e) { console.error('[feeds]', e.message); }
  };
  setTimeout(pollFeeds, 30000);
  setInterval(pollFeeds, 120000);
}

// ---------------------------------------------------------------- automod + XP state
const xpCooldown = new Map(); // guild:user -> ts
const spamTrack = new Map(); // guild:user:channel -> [ts]
function spamKey(msg) { return `${msg.guildId}:${msg.author.id}:${msg.channelId}`; }

async function automodCheck(message, g) {
  const a = g.config.automod;
  if (!a.enabled || !message.guild) return false;
  if (message.member && message.member.permissions.has(PermissionFlagsBits.ManageMessages, true)) return false;
  const content = message.content || '';
  const lower = content.toLowerCase();
  let reason = null;
  if (a.bannedWords && a.bannedWords.some(w => w && lower.includes(w))) reason = 'banned word';
  else if (a.deleteInvites && /(discord\.gg|discord\.com\/invite|discordapp\.com\/invite)/i.test(content)) reason = 'invite link';
  else if (a.deleteLinks && /https?:\/\/|www\./i.test(content)) reason = 'link';
  else {
    const letters = content.replace(/[^A-Za-z]/g, '');
    if (letters.length >= (a.maxCapsLength || 12)) {
      const caps = (content.match(/[A-Z]/g) || []).length;
      if (letters.length && (caps / letters.length) * 100 >= (a.maxCapsPercent || 70)) reason = 'excessive caps';
    }
  }
  // spam tracking independent of above
  const key = spamKey(message);
  const now = Date.now();
  const arr = (spamTrack.get(key) || []).filter(t => now - t < (a.spamWindowSec || 5) * 1000);
  arr.push(now); spamTrack.set(key, arr);
  if (!reason && arr.length >= (a.spamLimit || 6)) reason = 'spam';

  if (!reason) return false;
  try { await message.delete(); } catch {}
  // record a warning against the user
  g.warnCounter++;
  g.warnings.push({ id: g.warnCounter, userId: message.author.id, moderatorId: client.user.id, reason: `Automod: ${reason}`, ts: now });
  store.save();
  const logId = g.config.modLogChannelId;
  if (logId) {
    const ch = await message.guild.channels.fetch(logId).catch(() => null);
    if (ch) await ch.send({ embeds: [new EmbedBuilder().setColor(0xf59e0b).setTitle('🤖 Automod').setDescription(`${message.author} — ${reason}\n"${content.slice(0, 300)}"`)] }).catch(() => {});
  }
  return true;
}

// ---------------------------------------------------------------- AI chat from message (mention / DM)
async function aiChatFromMessage(message, prompt) {
  const key = `${message.channelId}:${message.author.id}`;
  const history = store.getMemory(key);
  let result;
  const toolCtx = { guild: message.guild, channelId: message.channelId, userId: message.author.id, store };
  if (!ai.isEnabled() && /weather|roll|dice|server stats/i.test(prompt)) {
    result = { content: await ai.offlineToolAnswer(prompt, toolCtx), offline: true };
  } else {
    const msgs = [...history, { role: 'user', content: prompt }];
    result = await ai.chat(msgs, { tools: ai.TOOLS, toolExecutor: ai.makeToolExecutor(toolCtx) });
  }
  store.bumpAi();
  if (!result.offline) { store.pushMemory(key, 'user', prompt); store.pushMemory(key, 'assistant', result.content); }
  const footer = result.offline ? '\n\n— offline brain (owner: add AI_API_KEY)' : '';
  for (const p of chunk(result.content + footer, 1900)) await message.reply({ content: p }).catch(() => {});
}

// ---------------------------------------------------------------- browser panel actions (used by /admin)
let discordToken = '';
async function registerCommands() {
  if (!client || !discordToken) throw new Error('Bot is not logged in yet.');
  const body = allCommands.map(c => c.data.toJSON());
  const rest = new REST({ version: '10' }).setToken(discordToken);
  if (process.env.GUILD_ID) {
    await rest.put(Routes.applicationGuildCommands(client.user.id, process.env.GUILD_ID), { body });
    console.log(`[bot] registered ${body.length} commands in guild ${process.env.GUILD_ID} (fast sync)`);
  } else {
    await rest.put(Routes.applicationCommands(client.user.id), { body });
    console.log(`[bot] registered ${body.length} global commands (may take up to ~1h to appear everywhere)`);
  }
  return body.length;
}
async function panelChannel(guildId, channelId) {
  if (!client) throw new Error('Bot is offline (web-only mode).');
  const guild = client.guilds.cache.get(guildId) || await client.guilds.fetch(guildId).catch(() => null);
  if (!guild) throw new Error('Server not found (is the bot in it?).');
  if (!channelId) throw new Error('No channel selected.');
  const ch = await guild.channels.fetch(channelId).catch(() => null);
  if (!ch || !ch.isTextBased()) throw new Error('Channel not found or not a text channel.');
  return ch;
}
const botControl = {
  async postAnnouncement(guildId, channelId, title, message, pingEveryone) {
    const ch = await panelChannel(guildId, channelId);
    const e = new EmbedBuilder().setColor(BRAND).setTitle(title || '📢 Announcement').setDescription(String(message || '').slice(0, 4000)).setTimestamp();
    await ch.send({ content: pingEveryone ? '@everyone' : undefined, embeds: [brandFooter(e)], allowedMentions: pingEveryone ? { parse: ['everyone'] } : { parse: [] } });
  },
  async postRawMessage(guildId, channelId, message) {
    const ch = await panelChannel(guildId, channelId);
    for (const p of chunk(message, 1900)) await ch.send({ content: p, allowedMentions: { parse: [] } });
  },
  async postDailyPrompt(guildId, channelId) {
    const g = store.getGuild(guildId);
    const ch = await panelChannel(guildId, channelId || g.config.dailyPromptChannelId);
    await ch.send({ content: `✏️ **Drawing prompt:** ${features.dailyPrompt()}\nPost yours with \`/showcase submit\`` });
  },
  async checkYouTubeNow(guildId) { return checkYouTube(guildId, 'announce'); },
  async checkFeedsNow(guildId) { return checkRssFeeds(guildId || undefined); },
  async reloadCommands() { return registerCommands(); }
};

// ---------------------------------------------------------------- main
async function main() {
  const webOnly = process.argv.includes('--web-only');
  startWebsite({ client: null, getClient: () => client, store, startedAt, botControl, getCommands: () => allCommands.map(c => { const j = c.data.toJSON(); return { name: j.name, description: j.description, category: c.category }; }) });
  if (webOnly) { console.log('[bot] --web-only: website running, Discord login skipped. Ctrl+C to stop.'); return; }

  const token = process.env.DISCORD_TOKEN;
  discordToken = token || '';
  if (!token) {
    console.error('\n❌ DISCORD_TOKEN is not set.\n  • On bot-hosting.net: Deployment → Environment → Add variable DISCORD_TOKEN (Secret), then restart.\n  • Locally: copy .env.example to .env and fill it in.\n');
    process.exit(1);
  }

  client = new Client({
    intents: [
      GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent, GatewayIntentBits.GuildMessageReactions, GatewayIntentBits.DirectMessages
    ],
    partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.User]
  });
  ctx.client = client;

  client.once(Events.ClientReady, async () => {
    console.log(`[bot] logged in as ${client.user.tag} in ${client.guilds.cache.size} server(s)`);
    // register slash commands (guild = fast sync for testing, global = everywhere)
    try { await registerCommands(); } catch (e) { console.error('[bot] command registration failed:', e.message); }
    // adopt this server's tag (e.g. [SWOT]) if configured — server must have the
    // Server Tag perk unlocked (3 boosts, desktop) and the bot must be a member
    if (process.env.BOT_TAG_GUILD_ID) {
      const gid = String(process.env.BOT_TAG_GUILD_ID).trim();
      const tagHeaders = { Authorization: `Bot ${discordToken}`, 'Content-Type': 'application/json' };
      try {
        let res = await fetch('https://discord.com/api/v10/users/@me/clan', {
          method: 'PUT', headers: tagHeaders,
          body: JSON.stringify({ identity_guild_id: gid, identity_enabled: true })
        });
        let data = await res.json().catch(() => ({}));
        let tag = data.primary_guild && data.primary_guild.tag;
        console.log(`[bot] server tag adopt (PUT clan): HTTP ${res.status} tag=${tag || '(none)'}${data.message ? ` discord="${data.message}" code=${data.code}` : ''}`);
        if (!tag) {
          // newer documented route: PATCH current user with primary_guild
          res = await fetch('https://discord.com/api/v10/users/@me', {
            method: 'PATCH', headers: tagHeaders,
            body: JSON.stringify({ primary_guild: { identity_guild_id: gid, identity_enabled: true } })
          });
          data = await res.json().catch(() => ({}));
          tag = data.primary_guild && data.primary_guild.tag;
          console.log(`[bot] server tag adopt (PATCH @me): HTTP ${res.status} tag=${tag || '(none)'}${data.message ? ` discord="${data.message}" code=${data.code}` : ''}`);
        }
        if (!tag) console.log('[bot] server tag still none — paste BOTH lines above; usual causes: tag perk not actually enabled (needs 3 boosts), wrong server ID, or Discord does not allow bots to wear tags');
      } catch (e) { console.error('[bot] server tag adopt failed:', e.message); }
    }
    const activities = [`/ai ask anything`, `🎬 Swotistic Animations`, `frame by frame ✏️`, `making ideas with /idea`];
    let aiIdx = 0;
    const setPresence = () => client.user.setPresence({ activities: [{ name: activities[aiIdx++ % activities.length], type: ActivityType.Watching }], status: 'online' });
    setPresence(); setInterval(setPresence, 60000);
    startSchedulers();
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      if (interaction.isChatInputCommand()) {
        const cmd = commandMap.get(interaction.commandName);
        if (!cmd) return;
        store.bumpCommand();
        await cmd.execute(interaction, ctx);
        return;
      }
      if (interaction.isButton()) {
        const id = interaction.customId;
        if (id === 'ticket_create') return createTicket(interaction, '');
        if (id === 'ticket_close') return closeTicket(interaction, '');
        if (id.startsWith('poll:')) {
          const idx = Number(id.split(':')[1]);
          const g = store.getGuild(interaction.guildId);
          const poll = g.polls[interaction.message.id];
          if (!poll) return interaction.reply({ content: 'This poll has expired.', ephemeral: true });
          poll.votes[interaction.user.id] = idx; store.save();
          const counts = poll.options.map(() => 0);
          Object.values(poll.votes).forEach(v => { if (counts[v] !== undefined) counts[v]++; });
          const e = new EmbedBuilder().setColor(BRAND).setTitle(`📊 ${poll.question}`)
            .setDescription(poll.options.map((o, i) => `${['1️⃣', '2️⃣', '3️⃣', '4️⃣'][i]} ${o} — ${counts[i]} vote(s)`).join('\n'))
            .setFooter({ text: 'Click a button to vote (you can change your vote)' }).setTimestamp();
          await interaction.update({ embeds: [e] }).catch(() => {});
          return interaction.reply({ content: `✅ You voted **${poll.options[idx]}**.`, ephemeral: true });
        }
        if (id.startsWith('trivia_')) {
          const parts = id.split(':');
          const key = parts[0], choice = Number(parts[1]);
          const t = ctx.trivia.get(key);
          if (!t) return interaction.reply({ content: '⏰ Time\'s up for that question!', ephemeral: true });
          if (t.host !== interaction.user.id) return interaction.reply({ content: 'Wait for your turn — run /trivia yourself!', ephemeral: true });
          const ok = choice === t.answer;
          ctx.trivia.delete(key);
          const row = new ActionRowBuilder().addComponents(interaction.message.components[0].components.map((b, i) => {
            const nb = ButtonBuilder.from(b);
            nb.setDisabled(true);
            if (i === t.answer) nb.setStyle(ButtonStyle.Success); else if (i === choice) nb.setStyle(ButtonStyle.Danger);
            return nb;
          }));
          await interaction.update({ components: [row] }).catch(() => {});
          return interaction.reply({ content: ok ? '🎉 Correct! Animation brain: activated.' : `❌ Nope! Correct answer was option ${t.answer + 1}.` });
        }
      }
    } catch (e) {
      store.bumpError();
      console.error('[interaction]', e);
      const payload = { content: `❌ ${String(e.message || e).slice(0, 800)}`, ephemeral: true };
      if (interaction.isRepliable && interaction.isRepliable()) {
        if (interaction.deferred || interaction.replied) await interaction.followUp(payload).catch(() => {});
        else await interaction.reply(payload).catch(() => {});
      }
    }
  });

  client.on(Events.MessageCreate, async (message) => {
    try {
      if (!message.author || message.author.bot) return;
      // DMs -> AI chat
      if (!message.guild) {
        const prompt = (message.content || '').trim();
        const att = message.attachments && message.attachments.first();
        await message.channel.sendTyping().catch(() => {});
        if (att && /image|describe|look|what.*(in|is)|analys/i.test(prompt + ' ' + att.contentType)) {
          const r = await ai.describeImage(att.url, prompt || undefined);
          store.bumpAi();
          for (const p of chunk(r.content, 1900)) await message.reply({ content: p }).catch(() => {});
          return;
        }
        if (prompt) await aiChatFromMessage(message, prompt);
        else await message.reply({ content: '👋 Hi! Ask me anything — animation ideas, storyboards, scripts, code, weather… (try `/ai` commands in a server, or just talk to me here).' }).catch(() => {});
        return;
      }
      const g = store.getGuild(message.guildId);
      // XP gain (60s cooldown)
      const xk = `${message.guildId}:${message.author.id}`;
      if (!xpCooldown.has(xk) || Date.now() - xpCooldown.get(xk) > 60000) {
        xpCooldown.set(xk, Date.now());
        const rec = g.xp[message.author.id] || (g.xp[message.author.id] = { xp: 0, level: 1, lastGain: 0 });
        const before = Math.floor(Math.sqrt(rec.xp / 100)) + 1;
        rec.xp += 15 + Math.floor(Math.random() * 11);
        rec.level = Math.floor(Math.sqrt(rec.xp / 100)) + 1;
        rec.lastGain = Date.now();
        store.save();
        if (rec.level > before) await message.channel.send({ content: `🎉 ${message.author} levelled up to **level ${rec.level}**!` }).catch(() => {});
      }
      if (await automodCheck(message, g)) return;
      // @mention AI
      if (client.user && message.mentions.has(client.user)) {
        const prompt = (message.content || '').replace(new RegExp(`<@!?${client.user.id}>`, 'g'), '').trim();
        await message.channel.sendTyping().catch(() => {});
        if (!prompt) {
          await message.reply({ content: '👋 Ask me anything! e.g. “give me an animation idea about a robot chef”, “weather in Tokyo?”, or use `/ai ask`, `/ai agent`, `/idea`, `/storyboard`.' }).catch(() => {});
          return;
        }
        await aiChatFromMessage(message, prompt);
      }
    } catch (e) { console.error('[message]', e.message); }
  });

  client.on(Events.GuildMemberAdd, async (member) => {
    try {
      const g = store.getGuild(member.guild.id);
      if (g.config.autoRoleId) {
        const role = member.guild.roles.cache.get(g.config.autoRoleId);
        if (role) await member.roles.add(role).catch(() => {});
      }
      const chId = g.config.welcomeChannelId;
      if (chId && g.config.welcomeMessage) {
        const ch = await member.guild.channels.fetch(chId).catch(() => null);
        if (ch) {
          const text = g.config.welcomeMessage.replace(/\{user\}/g, `${member}`).replace(/\{server\}/g, member.guild.name).replace(/\{count\}/g, `${member.guild.memberCount}`);
          await ch.send({ content: text }).catch(() => {});
        }
      }
    } catch (e) { console.error('[join]', e.message); }
  });

  client.on(Events.GuildMemberRemove, async (member) => {
    try {
      const g = store.getGuild(member.guild.id);
      if (g.config.goodbyeChannelId && g.config.goodbyeMessage) {
        const ch = await member.guild.channels.fetch(g.config.goodbyeChannelId).catch(() => null);
        if (ch) await ch.send({ content: g.config.goodbyeMessage.replace(/\{user\}/g, member.user ? member.user.tag : 'Someone').replace(/\{server\}/g, member.guild.name) }).catch(() => {});
      }
    } catch {}
  });

  async function reactionRole(reaction, user, add) {
    try {
      if (user.bot || !reaction.message.guild) return;
      const msg = reaction.message.partial ? await reaction.message.fetch() : reaction.message;
      const g = store.getGuild(msg.guildId);
      const emojiStr = reaction.emoji.id ? reaction.emoji.name || reaction.emoji.toString() : reaction.emoji.name;
      const rr = (g.config.reactionRoles || []).find(r => r.messageId === msg.id && (r.emoji === emojiStr || r.emoji === reaction.emoji.toString()));
      if (!rr) return;
      const member = await msg.guild.members.fetch(user.id).catch(() => null);
      if (!member) return;
      if (add) await member.roles.add(rr.roleId).catch(() => {});
      else await member.roles.remove(rr.roleId).catch(() => {});
    } catch {}
  }
  client.on(Events.MessageReactionAdd, (r, u) => reactionRole(r, u, true));
  client.on(Events.MessageReactionRemove, (r, u) => reactionRole(r, u, false));

  process.on('unhandledRejection', (e) => console.error('[unhandled]', e && e.message));

  await client.login(token);
}

let client = null;
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { store, allCommands, checkYouTube };
