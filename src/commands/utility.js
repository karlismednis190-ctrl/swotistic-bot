'use strict';
const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const ai = require('../ai');
const { BRAND, brandFooter, snowflakeToDate, chunk } = require('../helpers');

module.exports = [
  {
    category: '🧭 Utility',
    data: new SlashCommandBuilder().setName('ping').setDescription('Bot latency & uptime'),
    async execute(interaction, ctx) {
      const e = new EmbedBuilder().setColor(BRAND).setTitle('🏓 Pong!')
        .addFields({ name: 'WebSocket', value: `${interaction.client.ws.ping}ms`, inline: true }, { name: 'Uptime', value: `${Math.floor(ctx.startedAt ? (Date.now() - ctx.startedAt) / 1000 : 0)}s`, inline: true }, { name: 'AI', value: ai.isEnabled() ? `on (${ai.cfg().model})` : 'offline brain', inline: true });
      return interaction.reply({ embeds: [e] });
    }
  },
  {
    category: '🧭 Utility',
    data: new SlashCommandBuilder().setName('serverinfo').setDescription('Info about this server'),
    async execute(interaction, ctx) {
      const g = interaction.guild;
      if (!g) return interaction.reply({ content: 'Server only.', ephemeral: true });
      const gd = ctx.store.getGuild(g.id);
      const e = new EmbedBuilder().setColor(BRAND).setTitle(g.name).setThumbnail(g.iconURL())
        .addFields(
          { name: 'Members', value: `${g.memberCount}`, inline: true },
          { name: 'Channels', value: `${g.channels.cache.size}`, inline: true },
          { name: 'Roles', value: `${g.roles.cache.size}`, inline: true },
          { name: 'Created', value: `<t:${Math.floor(g.createdTimestamp / 1000)}:D>`, inline: true },
          { name: 'Owner', value: `<@${g.ownerId}>`, inline: true },
          { name: 'Warnings logged', value: `${gd.warnings.length}`, inline: true }
        ).setTimestamp();
      return interaction.reply({ embeds: [brandFooter(e)] });
    }
  },
  {
    category: '🧭 Utility',
    data: new SlashCommandBuilder().setName('userinfo').setDescription('Info about a user')
      .addUserOption(o => o.setName('user').setDescription('User (default: you)').setRequired(false)),
    async execute(interaction) {
      const user = interaction.options.getUser('user') || interaction.user;
      const member = interaction.options.getMember('user') || (interaction.guild ? await interaction.guild.members.fetch(user.id).catch(() => null) : null);
      const e = new EmbedBuilder().setColor(BRAND).setTitle(user.tag).setThumbnail(user.displayAvatarURL())
        .addFields(
          { name: 'ID', value: user.id, inline: true },
          { name: 'Created', value: `<t:${Math.floor(user.createdTimestamp / 1000)}:D>`, inline: true },
          { name: 'Bot?', value: user.bot ? 'Yes' : 'No', inline: true }
        );
      if (member) e.addFields({ name: 'Joined', value: member.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:D>` : '—', inline: true }, { name: 'Top role', value: `${member.roles.highest}` });
      return interaction.reply({ embeds: [e] });
    }
  },
  {
    category: '🧭 Utility',
    data: new SlashCommandBuilder().setName('avatar').setDescription('Get a user\'s avatar')
      .addUserOption(o => o.setName('user').setDescription('User').setRequired(false)),
    async execute(interaction) {
      const user = interaction.options.getUser('user') || interaction.user;
      return interaction.reply({ content: `🖼️ **${user.tag}'s avatar**\n${user.displayAvatarURL({ size: 1024, extension: 'png' })}` });
    }
  },
  {
    category: '🧭 Utility',
    data: new SlashCommandBuilder().setName('weather').setDescription('Current weather for a city')
      .addStringOption(o => o.setName('city').setDescription('City name').setRequired(true).setMaxLength(80)),
    async execute(interaction) {
      await interaction.deferReply().catch(() => {});
      try { return interaction.followUp({ content: `🌦️ ${await ai.weather(interaction.options.getString('city'))}` }); }
      catch (e) { return interaction.followUp({ content: `❌ ${e.message}`, ephemeral: true }); }
    }
  },
  {
    category: '🧭 Utility',
    data: new SlashCommandBuilder().setName('define').setDescription('Dictionary definition (free, no key)')
      .addStringOption(o => o.setName('word').setDescription('Word').setRequired(true).setMaxLength(60)),
    async execute(interaction) {
      const word = interaction.options.getString('word');
      await interaction.deferReply().catch(() => {});
      try {
        const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`);
        if (!res.ok) return interaction.followUp({ content: `❌ No definition found for "${word}".`, ephemeral: true });
        const j = await res.json();
        const m = j[0];
        const defs = (m.meanings || []).slice(0, 3).map(x => `**${x.partOfSpeech}** — ${x.definitions[0] ? x.definitions[0].definition : ''}`).join('\n');
        const phon = m.phonetic || (m.phonetics && m.phonetics[0] && m.phonetics[0].text) || '';
        return interaction.followUp({ content: `📖 **${m.word}** ${phon}\n${defs}` });
      } catch (e) { return interaction.followUp({ content: '❌ Dictionary service unavailable right now.', ephemeral: true }); }
    }
  },
  {
    category: '🧭 Utility',
    data: new SlashCommandBuilder().setName('snowflake').setDescription('Decode a Discord ID into a creation date')
      .addStringOption(o => o.setName('id').setDescription('User/message/server ID').setRequired(true)),
    async execute(interaction) {
      const d = snowflakeToDate(interaction.options.getString('id'));
      if (!d) return interaction.reply({ content: '❌ That doesn\'t look like a snowflake ID.', ephemeral: true });
      return interaction.reply({ content: `❄️ That ID was created on **<t:${Math.floor(d.getTime() / 1000)}:F>** (<t:${Math.floor(d.getTime() / 1000)}:R>).` });
    }
  },
  {
    category: '🧭 Utility',
    data: new SlashCommandBuilder().setName('timestamp').setDescription('Generate a Discord timestamp code')
      .addStringOption(o => o.setName('when').setDescription('e.g. tomorrow 18:00, or leave blank for now').setRequired(false)),
    async execute(interaction) {
      const when = interaction.options.getString('when');
      let ts = Date.now();
      if (when) {
        const d = new Date(when);
        if (isNaN(d)) return interaction.reply({ content: '❌ Couldn\'t parse that date. Try `2026-12-25 18:00`.', ephemeral: true });
        ts = d.getTime();
      }
      const s = Math.floor(ts / 1000);
      return interaction.reply({ content: `🕐 <t:${s}:F> — copy: \`<t:${s}:F>\`` });
    }
  },
  {
    category: '🧭 Utility',
    data: new SlashCommandBuilder().setName('translate').setDescription('Translate text (AI when configured)')
      .addStringOption(o => o.setName('text').setDescription('Text to translate').setRequired(true).setMaxLength(1000))
      .addStringOption(o => o.setName('to').setDescription('Language, e.g. Spanish, French').setRequired(true).setMaxLength(40)),
    async execute(interaction, ctx) {
      await interaction.deferReply().catch(() => {});
      const text = interaction.options.getString('text'), to = interaction.options.getString('to');
      if (ai.isEnabled()) {
        const r = await ai.chat([{ role: 'user', content: `Translate this into ${to}. Reply with ONLY the translation:\n${text}` }]);
        ctx.store.bumpAi();
        return interaction.followUp({ content: `🌍 ${r.content}` });
      }
      return interaction.followUp({ content: `🌍 Offline mode can't translate freely yet. Owner: add an AI_API_KEY (see DEPLOY.md) to enable /translate. (You asked for ${to}: "${text.slice(0, 200)}")`, ephemeral: true });
    }
  },
  {
    category: '🧭 Utility',
    data: new SlashCommandBuilder().setName('meme').setDescription('Fetch a random meme'),
    async execute(interaction) {
      await interaction.deferReply().catch(() => {});
      try {
        const res = await fetch('https://meme-api.com/gimme/animemes');
        const j = await res.json();
        if (j && j.url) { const e = new EmbedBuilder().setColor(BRAND).setTitle(j.title || 'meme').setImage(j.url).setFooter({ text: `r/${j.subreddit || ''} • Swotistic Animations` }); return interaction.followUp({ embeds: [e] }); }
        throw new Error('no meme');
      } catch { return interaction.followUp({ content: '😅 Meme service is busy — try again in a bit!' }); }
    }
  },
  {
    category: '🧭 Utility',
    data: new SlashCommandBuilder().setName('help').setDescription('List all commands grouped by category'),
    async execute(interaction, ctx) {
      const cats = {};
      for (const c of ctx.allCommands) { (cats[c.category] = cats[c.category] || []).push(c.data.name); }
      const e = new EmbedBuilder().setColor(BRAND).setTitle('🎬 Swotistic Animations — help')
        .setDescription(
          Object.entries(cats).map(([k, v]) => `**${k}**\n${v.map(n => '`/' + n + '`').join(' ')}`).join('\n\n') +
          `\n\n💡 **Mention me** (@${interaction.client.user ? interaction.client.user.username : 'bot'}) with a question, or DM me and I'll chat. Full guide: the bot website.`
        ).setTimestamp();
      return interaction.reply({ embeds: [brandFooter(e)] });
    }
  }
];
