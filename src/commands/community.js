'use strict';
const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits, ChannelType } = require('discord.js');
const { BRAND, brandFooter, parseDuration, fmtDuration, requirePerm } = require('../helpers');

function levelForXp(xp) { return Math.floor(Math.sqrt(xp / 100)) + 1; }
function xpForLevel(l) { return (l - 1) * (l - 1) * 100; }

module.exports = [
  {
    category: '👥 Community',
    data: new SlashCommandBuilder().setName('poll').setDescription('Create a poll (vote with buttons)')
      .addStringOption(o => o.setName('question').setDescription('Question').setRequired(true).setMaxLength(200))
      .addStringOption(o => o.setName('option1').setDescription('Option 1').setRequired(true).setMaxLength(80))
      .addStringOption(o => o.setName('option2').setDescription('Option 2').setRequired(true).setMaxLength(80))
      .addStringOption(o => o.setName('option3').setDescription('Option 3 (optional)').setRequired(false).setMaxLength(80))
      .addStringOption(o => o.setName('option4').setDescription('Option 4 (optional)').setRequired(false).setMaxLength(80)),
    async execute(interaction, ctx) {
      const opts = [interaction.options.getString('option1'), interaction.options.getString('option2'), interaction.options.getString('option3'), interaction.options.getString('option4')].filter(Boolean);
      const g = ctx.store.getGuild(interaction.guildId);
      const e = new EmbedBuilder().setColor(BRAND).setTitle(`📊 ${interaction.options.getString('question')}`)
        .setDescription(opts.map((o, i) => `${['1️⃣', '2️⃣', '3️⃣', '4️⃣'][i]} ${o} — 0 votes`).join('\n'))
        .setFooter({ text: 'Click a button to vote • Poll by ' + interaction.user.username }).setTimestamp();
      const row = new ActionRowBuilder().addComponents(opts.map((o, i) => new ButtonBuilder().setCustomId(`poll:${i}`).setLabel(o.slice(0, 80)).setStyle(ButtonStyle.Primary)));
      const msg = await interaction.reply({ embeds: [brandFooter(e)], components: [row], fetchReply: true });
      if (interaction.guildId) { g.polls[msg.id] = { question: interaction.options.getString('question'), options: opts, votes: {}, channelId: interaction.channelId, guildId: interaction.guildId, messageId: msg.id }; ctx.store.save(); }
      return msg;
    }
  },
  {
    category: '👥 Community',
    data: new SlashCommandBuilder().setName('giveaway').setDescription('Giveaways')
      .addSubcommand(c => c.setName('start').setDescription('Start a giveaway')
        .addStringOption(o => o.setName('prize').setDescription('Prize').setRequired(true).setMaxLength(200))
        .addStringOption(o => o.setName('duration').setDescription('e.g. 1h, 1d, 30m').setRequired(true))
        .addIntegerOption(o => o.setName('winners').setDescription('Winner count (default 1)').setRequired(false).setMinValue(1).setMaxValue(10))
        .addChannelOption(o => o.setName('channel').setDescription('Channel (default: here)').setRequired(false)))
      .addSubcommand(c => c.setName('end').setDescription('End a giveaway now').addIntegerOption(o => o.setName('id').setDescription('Giveaway ID').setRequired(true)))
      .addSubcommand(c => c.setName('reroll').setDescription('Reroll a winner').addIntegerOption(o => o.setName('id').setDescription('Giveaway ID').setRequired(true))),
    async execute(interaction, ctx) {
      if (!(await requirePerm(interaction, PermissionFlagsBits.ManageGuild, 'Manage Server'))) return;
      const sub = interaction.options.getSubcommand();
      const g = ctx.store.getGuild(interaction.guildId);
      await interaction.deferReply({ ephemeral: true }).catch(() => {});
      if (sub === 'start') {
        const prize = interaction.options.getString('prize');
        const ms = parseDuration(interaction.options.getString('duration'));
        if (!ms) return interaction.followUp({ content: '❌ Invalid duration (try 1h, 2d).', ephemeral: true });
        const winners = interaction.options.getInteger('winners') || 1;
        const ch = interaction.options.getChannel('channel') || interaction.channel;
        g.giveawayCounter++;
        const id = g.giveawayCounter;
        const e = new EmbedBuilder().setColor(0xec4899).setTitle('🎉 GIVEAWAY 🎉').setDescription(`**Prize:** ${prize}\n**Winners:** ${winners}\n**Ends:** <t:${Math.floor((Date.now() + ms) / 1000)}:R>`)
          .setFooter({ text: `React with 🎉 to enter • ID #${id} • Hosted by ${interaction.user.tag}` }).setTimestamp();
        const msg = await ch.send({ content: '@everyone 🎉 New giveaway!', embeds: [e] }).catch(() => null);
        if (!msg) return interaction.followUp({ content: '❌ I couldn\'t post there (check permissions).', ephemeral: true });
        await msg.react('🎉').catch(() => {});
        g.giveaways.push({ id, messageId: msg.id, channelId: ch.id, prize, winnerCount: winners, endsAt: Date.now() + ms, ended: false, hostId: interaction.user.id, entries: [] });
        ctx.store.save();
        return interaction.followUp({ content: `✅ Giveaway #${id} started in ${ch} — ends in ${fmtDuration(ms)}.`, ephemeral: true });
      }
      const id = interaction.options.getInteger('id');
      const gw = g.giveaways.find(x => x.id === id);
      if (!gw) return interaction.followUp({ content: `❌ Giveaway #${id} not found.`, ephemeral: true });
      if (sub === 'end') { gw.ended = true; gw.endsAt = Date.now(); ctx.store.save(); return ctx.endGiveaway(gw, interaction); }
      // reroll
      const ch = await interaction.guild.channels.fetch(gw.channelId).catch(() => null);
      const msg = ch ? await ch.messages.fetch(gw.messageId).catch(() => null) : null;
      let entrants = gw.entries;
      if (msg) {
        const r = msg.reactions.cache.get('🎉');
        if (r) { const users = await r.users.fetch(); entrants = [...users.values()].filter(u => !u.bot); }
      }
      if (!entrants.length) return interaction.followUp({ content: '❌ No entries to reroll from.', ephemeral: true });
      const w = entrants[Math.floor(Math.random() * entrants.length)];
      ctx.store.save();
      return interaction.followUp({ content: `🔁 Rerolled winner for **${gw.prize}**: ${w}` });
    }
  },
  {
    category: '👥 Community',
    data: new SlashCommandBuilder().setName('remind').setDescription('Set a reminder')
      .addStringOption(o => o.setName('time').setDescription('e.g. 5m, 1h, 2d, 30s').setRequired(true))
      .addStringOption(o => o.setName('message').setDescription('What should I remind you about?').setRequired(true).setMaxLength(300)),
    async execute(interaction, ctx) {
      const ms = parseDuration(interaction.options.getString('time'));
      if (!ms || ms < 5000) return interaction.reply({ content: '❌ Use a time like `5m`, `1h`, `2d` (minimum 5 seconds).', ephemeral: true });
      const g = ctx.store.getGuild(interaction.guildId || 'dm');
      const id = 'r' + Date.now().toString(36);
      g.reminders.push({ id, userId: interaction.user.id, channelId: interaction.channelId, guildId: interaction.guildId, dueAt: Date.now() + ms, message: interaction.options.getString('message') });
      ctx.store.save();
      return interaction.reply({ content: `⏰ Got it — I'll remind you in **${fmtDuration(ms)}**: "${interaction.options.getString('message')}"` });
    }
  },
  {
    category: '👥 Community',
    data: new SlashCommandBuilder().setName('ticket').setDescription('Support tickets')
      .addSubcommand(c => c.setName('create').setDescription('Open a ticket (or use the ticket button)').addStringOption(o => o.setName('reason').setDescription('Why do you need help?').setRequired(false).setMaxLength(300)))
      .addSubcommand(c => c.setName('panel').setDescription('Post a ticket panel button in a channel').addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true)))
      .addSubcommand(c => c.setName('close').setDescription('Close this ticket').addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false)))
      .addSubcommand(c => c.setName('list').setDescription('List open tickets')),
    async execute(interaction, ctx) {
      const sub = interaction.options.getSubcommand();
      if (!interaction.guild) return interaction.reply({ content: 'Server only.', ephemeral: true });
      const g = ctx.store.getGuild(interaction.guildId);
      if (sub === 'panel') {
        if (!(await requirePerm(interaction, PermissionFlagsBits.ManageGuild, 'Manage Server'))) return;
        const ch = interaction.options.getChannel('channel');
        const e = new EmbedBuilder().setColor(BRAND).setTitle('🎫 Need help?').setDescription('Click below to open a private ticket with the Swotistic Animations team.').setTimestamp();
        const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('ticket_create').setLabel('Open a ticket').setEmoji('🎫').setStyle(ButtonStyle.Primary));
        await ch.send({ embeds: [e], components: [row] });
        return interaction.reply({ content: `✅ Ticket panel posted in ${ch}.`, ephemeral: true });
      }
      if (sub === 'create') return ctx.createTicket(interaction, interaction.options.getString('reason'));
      if (sub === 'close') return ctx.closeTicket(interaction, interaction.options.getString('reason'));
      if (sub === 'list') {
        const open = Object.values(g.tickets).filter(t => t.status === 'open');
        return interaction.reply({ content: open.length ? open.map(t => `• <#${t.channelId}> — <@${t.ownerId}> (${t.reason || 'no reason'})`).join('\n') : 'No open tickets.', ephemeral: true });
      }
    }
  },
  {
    category: '👥 Community',
    data: new SlashCommandBuilder().setName('level').setDescription('XP levels')
      .addSubcommand(c => c.setName('rank').setDescription('Show a rank card').addUserOption(o => o.setName('user').setDescription('User').setRequired(false)))
      .addSubcommand(c => c.setName('leaderboard').setDescription('Top members by XP')),
    async execute(interaction, ctx) {
      const g = ctx.store.getGuild(interaction.guildId);
      if (interaction.options.getSubcommand() === 'leaderboard') {
        const top = Object.entries(g.xp).sort((a, b) => b[1].xp - a[1].xp).slice(0, 10);
        const e = new EmbedBuilder().setColor(BRAND).setTitle('🏆 XP leaderboard')
          .setDescription(top.length ? top.map(([uid, v], i) => `${i + 1}. <@${uid}> — level ${v.level}, ${v.xp} XP`).join('\n') : 'No XP yet — chat to earn XP!').setTimestamp();
        return interaction.reply({ embeds: [brandFooter(e)] });
      }
      const user = interaction.options.getUser('user') || interaction.user;
      const rec = g.xp[user.id] || { xp: 0, level: 1 };
      rec.level = levelForXp(rec.xp);
      const cur = xpForLevel(rec.level), next = xpForLevel(rec.level + 1);
      const pct = Math.min(100, Math.round(((rec.xp - cur) / Math.max(1, next - cur)) * 100));
      const bar = '🟪'.repeat(Math.round(pct / 10)) + '⬜'.repeat(10 - Math.round(pct / 10));
      const e = new EmbedBuilder().setColor(BRAND).setTitle(`⭐ ${user.username}`).setThumbnail(user.displayAvatarURL())
        .setDescription(`Level **${rec.level}** • ${rec.xp} XP\n${bar} ${pct}% to level ${rec.level + 1}`).setTimestamp();
      return interaction.reply({ embeds: [e] });
    }
  },
  {
    category: '👥 Community',
    data: new SlashCommandBuilder().setName('showcase').setDescription('Showcase: submit & vote on animations/art')
      .addSubcommand(c => c.setName('submit').setDescription('Submit your work to the showcase')
        .addStringOption(o => o.setName('title').setDescription('Title of your piece').setRequired(true).setMaxLength(120))
        .addStringOption(o => o.setName('link').setDescription('Link (YouTube/ArtStation/etc)').setRequired(true).setMaxLength(500))
        .addAttachmentOption(o => o.setName('image').setDescription('Optional preview image').setRequired(false)))
      .addSubcommand(c => c.setName('leaderboard').setDescription('Most-voted showcase entries')),
    async execute(interaction, ctx) {
      const g = ctx.store.getGuild(interaction.guildId);
      if (interaction.options.getSubcommand() === 'leaderboard') {
        await interaction.deferReply().catch(() => {});
        const scored = [];
        for (const s of g.showcase.slice(-30)) {
          let votes = 0;
          try {
            const ch = await interaction.client.channels.fetch(s.channelId);
            const msg = await ch.messages.fetch(s.msgId);
            const r = msg.reactions.cache.get('⭐');
            votes = r ? r.count : 0;
          } catch {}
          scored.push({ ...s, votes });
        }
        scored.sort((a, b) => b.votes - a.votes);
        const e = new EmbedBuilder().setColor(BRAND).setTitle('🌟 Showcase leaderboard')
          .setDescription(scored.slice(0, 10).map((s, i) => `${i + 1}. ⭐ ${s.votes} — **${s.title}** by <@${s.userId}> (${s.link})`).join('\n') || 'Nothing submitted yet — be the first with /showcase submit').setTimestamp();
        return interaction.followUp({ embeds: [e] });
      }
      // submit
      const title = interaction.options.getString('title');
      const link = interaction.options.getString('link');
      const img = interaction.options.getAttachment('image');
      const targetId = g.config.showcaseChannelId || interaction.channelId;
      const ch = await interaction.client.channels.fetch(targetId).catch(() => interaction.channel);
      const e = new EmbedBuilder().setColor(BRAND).setTitle(`🎬 ${title}`).setDescription(`by <@${interaction.user.id}>\n🔗 ${link}\n\nReact with ⭐ to vote!`).setTimestamp();
      if (img) e.setImage(img.url);
      const msg = await ch.send({ embeds: [e] });
      await msg.react('⭐').catch(() => {});
      g.showcaseCounter++;
      g.showcase.push({ id: g.showcaseCounter, msgId: msg.id, channelId: ch.id, userId: interaction.user.id, title, link, ts: Date.now() });
      ctx.store.save();
      return interaction.reply({ content: `🌟 Submitted **"${title}"** to ${ch}! Vote for it with ⭐`, ephemeral: true });
    }
  },
  {
    category: '👥 Community',
    data: new SlashCommandBuilder().setName('reactionrole').setDescription('Reaction roles: react on a message to get a role')
      .addSubcommand(c => c.setName('add').setDescription('Link an emoji on a message to a role')
        .addStringOption(o => o.setName('message_id').setDescription('Message ID').setRequired(true))
        .addStringOption(o => o.setName('emoji').setDescription('Emoji (e.g. 🎨)').setRequired(true).setMaxLength(8))
        .addRoleOption(o => o.setName('role').setDescription('Role to give').setRequired(true)))
      .addSubcommand(c => c.setName('list').setDescription('List reaction roles')),
    async execute(interaction, ctx) {
      if (!(await requirePerm(interaction, PermissionFlagsBits.ManageRoles, 'Manage Roles'))) return;
      const g = ctx.store.getGuild(interaction.guildId);
      if (interaction.options.getSubcommand() === 'list') {
        const list = g.config.reactionRoles;
        return interaction.reply({ content: list.length ? list.map(r => `${r.emoji} → <@&${r.roleId}> (msg ${r.messageId})`).join('\n') : 'No reaction roles set. Add one with the add subcommand.', ephemeral: true });
      }
      const msgId = interaction.options.getString('message_id');
      const emoji = interaction.options.getString('emoji');
      const role = interaction.options.getRole('role');
      g.config.reactionRoles = g.config.reactionRoles.filter(r => !(r.messageId === msgId && r.emoji === emoji));
      g.config.reactionRoles.push({ messageId: msgId, channelId: interaction.channelId, emoji, roleId: role.id });
      ctx.store.save();
      // try to add the reaction so members see it
      try { const m = await interaction.channel.messages.fetch(msgId); await m.react(emoji); } catch {}
      return interaction.reply({ content: `✅ Reacting with ${emoji} on that message now gives ${role}.`, ephemeral: true });
    }
  },
  {
    category: '👥 Community',
    data: new SlashCommandBuilder().setName('autorole').setDescription('Auto-assign a role to new members')
      .addRoleOption(o => o.setName('role').setDescription('Role (leave empty to turn off)').setRequired(false)),
    async execute(interaction, ctx) {
      if (!(await requirePerm(interaction, PermissionFlagsBits.ManageGuild, 'Manage Server'))) return;
      const g = ctx.store.getGuild(interaction.guildId);
      const role = interaction.options.getRole('role');
      g.config.autoRoleId = role ? role.id : null;
      ctx.store.save();
      return interaction.reply({ content: role ? `✅ New members will automatically get ${role}.` : '✅ Auto-role turned off.' });
    }
  }
];
module.exports.levelForXp = levelForXp;
