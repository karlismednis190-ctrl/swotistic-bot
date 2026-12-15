'use strict';
const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { BRAND, brandFooter, requirePerm, chunk } = require('../helpers');

module.exports = [
  {
    category: '⚙️ Setup & Admin',
    data: new SlashCommandBuilder().setName('setup').setDescription('Configure the bot for this server')
      .addSubcommand(c => c.setName('welcome').setDescription('Set welcome channel + message variables {user} {server}')
        .addChannelOption(o => o.setName('channel').setDescription('Welcome channel').setRequired(true))
        .addStringOption(o => o.setName('message').setDescription('Message ({user} {server} {count})').setRequired(false).setMaxLength(800)))
      .addSubcommand(c => c.setName('goodbye').setDescription('Set goodbye channel + message')
        .addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true))
        .addStringOption(o => o.setName('message').setDescription('Message').setRequired(false).setMaxLength(800)))
      .addSubcommand(c => c.setName('logs').setDescription('Set moderation log channel').addChannelOption(o => o.setName('channel').setDescription('Log channel').setRequired(true)))
      .addSubcommand(c => c.setName('tickets').setDescription('Ticket category + support role')
        .addChannelOption(o => o.setName('category').setDescription('Category for ticket channels').setRequired(false))
        .addRoleOption(o => o.setName('support_role').setDescription('Support team role').setRequired(false)))
      .addSubcommand(c => c.setName('showcase').setDescription('Set showcase channel').addChannelOption(o => o.setName('channel').setDescription('Showcase channel').setRequired(true)))
      .addSubcommand(c => c.setName('schedule').setDescription('Set the text shown by /schedule').addStringOption(o => o.setName('text').setDescription('Schedule text').setRequired(true).setMaxLength(1500)))
      .addSubcommand(c => c.setName('resources').setDescription('Add a resource link shown by /resources')
        .addStringOption(o => o.setName('name').setDescription('Link name').setRequired(true).setMaxLength(60))
        .addStringOption(o => o.setName('url').setDescription('URL').setRequired(true).setMaxLength(300)))
      .addSubcommand(c => c.setName('announce').setDescription('Post an announcement embed').addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true)).addStringOption(o => o.setName('message').setDescription('Announcement').setRequired(true).setMaxLength(1500)).addStringOption(o => o.setName('title').setDescription('Title').setRequired(false).setMaxLength(150))),
    async execute(interaction, ctx) {
      if (!(await requirePerm(interaction, PermissionFlagsBits.ManageGuild, 'Manage Server'))) return;
      const g = ctx.store.getGuild(interaction.guildId);
      const sub = interaction.options.getSubcommand();
      if (sub === 'welcome') {
        g.config.welcomeChannelId = interaction.options.getChannel('channel').id;
        const m = interaction.options.getString('message'); if (m) g.config.welcomeMessage = m;
      } else if (sub === 'goodbye') {
        g.config.goodbyeChannelId = interaction.options.getChannel('channel').id;
        const m = interaction.options.getString('message'); if (m) g.config.goodbyeMessage = m;
      } else if (sub === 'logs') g.config.modLogChannelId = interaction.options.getChannel('channel').id;
      else if (sub === 'tickets') {
        const cat = interaction.options.getChannel('category'); if (cat) g.config.ticketCategoryId = cat.id;
        const role = interaction.options.getRole('support_role'); if (role) g.config.ticketSupportRoleId = role.id;
      } else if (sub === 'showcase') g.config.showcaseChannelId = interaction.options.getChannel('channel').id;
      else if (sub === 'schedule') g.config.schedule = interaction.options.getString('text');
      else if (sub === 'resources') {
        g.config.resources = g.config.resources || [];
        const name = interaction.options.getString('name'), url = interaction.options.getString('url');
        g.config.resources = g.config.resources.filter(r => r.name !== name);
        g.config.resources.push({ name, url });
      }
      ctx.store.save();
      if (sub === 'announce') {
        const ch = interaction.options.getChannel('channel');
        const e = new EmbedBuilder().setColor(BRAND).setTitle(interaction.options.getString('title') || '📢 Announcement').setDescription(interaction.options.getString('message')).setTimestamp();
        await ch.send({ embeds: [brandFooter(e)] }).catch(() => {});
        return interaction.reply({ content: `✅ Announcement posted in ${ch}.`, ephemeral: true });
      }
      return interaction.reply({ content: `✅ **${sub}** configured for this server. Use \`/config\` to view everything.`, ephemeral: true });
    }
  },
  {
    category: '⚙️ Setup & Admin',
    data: new SlashCommandBuilder().setName('config').setDescription('View this server\'s bot configuration'),
    async execute(interaction, ctx) {
      const g = ctx.store.getGuild(interaction.guildId);
      const c = g.config;
      const fmt = (id) => id ? `<#${id}>` : '—';
      const e = new EmbedBuilder().setColor(BRAND).setTitle('⚙️ Server configuration')
        .addFields(
          { name: 'Welcome', value: fmt(c.welcomeChannelId), inline: true },
          { name: 'Mod log', value: fmt(c.modLogChannelId), inline: true },
          { name: 'Showcase', value: fmt(c.showcaseChannelId), inline: true },
          { name: 'Daily prompt', value: `${c.dailyPromptEnabled ? fmt(c.dailyPromptChannelId) + ' at ' + c.dailyPromptTime : 'off'}`, inline: true },
          { name: 'Auto-role', value: c.autoRoleId ? `<@&${c.autoRoleId}>` : '—', inline: true },
          { name: 'YouTube alerts', value: c.youtubeChannelId ? `on → ${fmt(c.youtubeAnnounceChannelId)}` : 'off', inline: true },
          { name: 'Automod', value: c.automod.enabled ? `on (links:${c.automod.deleteLinks ? 'delete' : 'allow'}, banned words:${c.automod.bannedWords.length})` : 'off', inline: true },
          { name: 'Warn auto-timeout', value: `${c.warnTimeoutAt} warns → ${c.warnTimeoutMinutes}m`, inline: true },
          { name: 'Feeds', value: `${(g.feeds || []).length} RSS feed(s)`, inline: true }
        ).setTimestamp();
      return interaction.reply({ embeds: [e], ephemeral: true });
    }
  },
  {
    category: '⚙️ Setup & Admin',
    data: new SlashCommandBuilder().setName('daily').setDescription('Daily drawing-prompt auto-post')
      .addSubcommand(c => c.setName('set').setDescription('Enable daily prompts')
        .addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true))
        .addStringOption(o => o.setName('time').setDescription('HH:MM (server/bot time, e.g. 18:00)').setRequired(false).setMaxLength(5)))
      .addSubcommand(c => c.setName('off').setDescription('Turn daily prompts off'))
      .addSubcommand(c => c.setName('now').setDescription('Post today\'s prompt now')),
    async execute(interaction, ctx) {
      if (!(await requirePerm(interaction, PermissionFlagsBits.ManageGuild, 'Manage Server'))) return;
      const g = ctx.store.getGuild(interaction.guildId);
      const sub = interaction.options.getSubcommand();
      const features = require('../features');
      if (sub === 'off') { g.config.dailyPromptEnabled = false; ctx.store.save(); return interaction.reply({ content: '✅ Daily prompts off.', ephemeral: true }); }
      if (sub === 'set') {
        g.config.dailyPromptChannelId = interaction.options.getChannel('channel').id;
        const t = interaction.options.getString('time');
        if (t && /^\d{1,2}:\d{2}$/.test(t)) g.config.dailyPromptTime = t.padStart(5, '0');
        g.config.dailyPromptEnabled = true;
        ctx.store.save();
        return interaction.reply({ content: `✅ Daily prompts will post to ${interaction.options.getChannel('channel')} at ${g.config.dailyPromptTime}.`, ephemeral: true });
      }
      // now
      const chId2 = g.config.dailyPromptChannelId || interaction.channelId;
      const ch = await interaction.client.channels.fetch(chId2).catch(() => interaction.channel);
      await ch.send({ content: `✏️ **Today's drawing prompt:** ${features.dailyPrompt()}\nPost yours with /showcase submit` }).catch(() => {});
      g.config.lastDailyPromptDate = new Date().toDateString(); ctx.store.save();
      return interaction.reply({ content: '✅ Prompt posted.', ephemeral: true });
    }
  },
  {
    category: '⚙️ Setup & Admin',
    data: new SlashCommandBuilder().setName('youtube').setDescription('YouTube new-video alerts for Swotistic Animations')
      .addSubcommand(c => c.setName('set').setDescription('Set your YouTube channel ID + announce channel')
        .addStringOption(o => o.setName('channel_id').setDescription('YouTube channel ID (UC…) — from About page / source').setRequired(true).setMaxLength(60))
        .addChannelOption(o => o.setName('announce_channel').setDescription('Post alerts here').setRequired(true)))
      .addSubcommand(c => c.setName('off').setDescription('Turn YouTube alerts off'))
      .addSubcommand(c => c.setName('check').setDescription('Check for new videos right now')),
    async execute(interaction, ctx) {
      if (!(await requirePerm(interaction, PermissionFlagsBits.ManageGuild, 'Manage Server'))) return;
      const g = ctx.store.getGuild(interaction.guildId);
      const sub = interaction.options.getSubcommand();
      if (sub === 'off') { g.config.youtubeChannelId = ''; ctx.store.save(); return interaction.reply({ content: '✅ YouTube alerts off.', ephemeral: true }); }
      if (sub === 'set') {
        g.config.youtubeChannelId = interaction.options.getString('channel_id').trim();
        g.config.youtubeAnnounceChannelId = interaction.options.getChannel('announce_channel').id;
        ctx.store.save();
        await interaction.deferReply({ ephemeral: true }).catch(() => {});
        const found = await ctx.checkYouTube(interaction.guildId, true).catch(() => null);
        return interaction.followUp({ content: found ? `✅ YouTube alerts on! Latest video: ${found}` : '✅ YouTube alerts on! (No video found yet — double-check the channel ID; it starts with UC. I\'ll announce new uploads automatically every couple of minutes.)', ephemeral: true });
      }
      await interaction.deferReply({ ephemeral: true }).catch(() => {});
      const found = await ctx.checkYouTube(interaction.guildId, true).catch(() => null);
      return interaction.followUp({ content: found ? `▶️ Latest: ${found}` : 'No new video found right now (or channel ID not recognised).', ephemeral: true });
    }
  },
  {
    category: '⚙️ Setup & Admin',
    data: new SlashCommandBuilder().setName('feed').setDescription('Generic RSS/Atom feeds')
      .addSubcommand(c => c.setName('add').setDescription('Add an RSS feed')
        .addStringOption(o => o.setName('url').setDescription('Feed URL').setRequired(true).setMaxLength(500))
        .addChannelOption(o => o.setName('channel').setDescription('Announce in').setRequired(true))
        .addStringOption(o => o.setName('name').setDescription('Name').setRequired(false).setMaxLength(60)))
      .addSubcommand(c => c.setName('list').setDescription('List feeds'))
      .addSubcommand(c => c.setName('remove').setDescription('Remove a feed').addIntegerOption(o => o.setName('id').setDescription('Feed ID').setRequired(true))),
    async execute(interaction, ctx) {
      if (!(await requirePerm(interaction, PermissionFlagsBits.ManageGuild, 'Manage Server'))) return;
      const g = ctx.store.getGuild(interaction.guildId);
      g.feeds = g.feeds || [];
      const sub = interaction.options.getSubcommand();
      if (sub === 'list') return interaction.reply({ content: g.feeds.length ? g.feeds.map(f => `#${f.id} **${f.name}** — ${f.url} → <#${f.announceChannelId}>`).join('\n') : 'No feeds yet.', ephemeral: true });
      if (sub === 'remove') {
        const id = interaction.options.getInteger('id');
        g.feeds = g.feeds.filter(f => f.id !== id); ctx.store.save();
        return interaction.reply({ content: `✅ Feed #${id} removed.`, ephemeral: true });
      }
      g.feedCounter++;
      g.feeds.push({ id: g.feedCounter, name: interaction.options.getString('name') || 'Feed', url: interaction.options.getString('url'), announceChannelId: interaction.options.getChannel('channel').id, lastGuid: null });
      ctx.store.save();
      return interaction.reply({ content: `✅ Feed #${g.feedCounter} added — I'll check it every few minutes and announce new posts.`, ephemeral: true });
    }
  },
  {
    category: '⚙️ Setup & Admin',
    data: new SlashCommandBuilder().setName('announce').setDescription('Post an announcement (shortcut)')
      .addStringOption(o => o.setName('message').setDescription('Announcement text').setRequired(true).setMaxLength(1500))
      .addChannelOption(o => o.setName('channel').setDescription('Channel (default here)').setRequired(false))
      .addStringOption(o => o.setName('title').setDescription('Title').setRequired(false).setMaxLength(150)),
    async execute(interaction, ctx) {
      if (!(await requirePerm(interaction, PermissionFlagsBits.ManageGuild, 'Manage Server'))) return;
      const ch = interaction.options.getChannel('channel') || interaction.channel;
      const e = new EmbedBuilder().setColor(BRAND).setTitle(interaction.options.getString('title') || '📢 Announcement').setDescription(interaction.options.getString('message')).setTimestamp();
      await ch.send({ embeds: [brandFooter(e)] });
      return interaction.reply({ content: '✅ Posted.', ephemeral: true });
    }
  }
];
