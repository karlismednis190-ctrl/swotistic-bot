'use strict';
const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { BRAND, requirePerm, logToModLog, parseDuration, fmtDuration } = require('../helpers');

async function hierarchy(interaction, target) {
  if (!interaction.guild) return true;
  const me = interaction.guild.members.me;
  const myRole = me && me.roles.highest;
  const theirRole = target && target.roles ? target.roles.highest : null;
  if (myRole && theirRole && myRole.comparePositionTo(theirRole) <= 0) {
    await interaction.reply({ content: '❌ I can\'t act on that member — their role is equal to or higher than mine. Move my role up in Server Settings → Roles.', ephemeral: true });
    return false;
  }
  return true;
}
async function modLog(interaction, ctx, title, fields, color = 0xf59e0b) {
  const e = new EmbedBuilder().setColor(color).setTitle(title).addFields(fields).setTimestamp();
  await logToModLog(interaction.guild, ctx.store, e);
}

module.exports = [
  {
    category: '🛡️ Moderation',
    data: new SlashCommandBuilder().setName('ban').setDescription('Ban a member')
      .addUserOption(o => o.setName('user').setDescription('User to ban').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false))
      .addIntegerOption(o => o.setName('delete_days').setDescription('Delete messages from last N days (0-7)').setRequired(false).setMinValue(0).setMaxValue(7)),
    async execute(interaction, ctx) {
      if (!(await requirePerm(interaction, PermissionFlagsBits.BanMembers, 'Ban Members'))) return;
      if (!interaction.guild) return interaction.reply({ content: 'Server only.', ephemeral: true });
      const user = interaction.options.getUser('user');
      const member = interaction.options.getMember('user');
      if (member && !(await hierarchy(interaction, member))) return;
      const reason = interaction.options.getString('reason') || 'No reason given';
      const days = interaction.options.getInteger('delete_days') || 0;
      await interaction.guild.bans.create(user.id, { reason, deleteMessageSeconds: days * 86400 }).catch(async () => {
        return interaction.reply({ content: '❌ I couldn\'t ban that user (check my Ban Members permission).', ephemeral: true });
      });
      await modLog(interaction, ctx, '🔨 Ban', [{ name: 'User', value: `${user.tag} (${user.id})` }, { name: 'Moderator', value: `${interaction.user.tag}` }, { name: 'Reason', value: reason }], 0xef4444);
      return interaction.reply({ content: `🔨 Banned **${user.tag}**. Reason: ${reason}` });
    }
  },
  {
    category: '🛡️ Moderation',
    data: new SlashCommandBuilder().setName('kick').setDescription('Kick a member')
      .addUserOption(o => o.setName('user').setDescription('User to kick').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false)),
    async execute(interaction, ctx) {
      if (!(await requirePerm(interaction, PermissionFlagsBits.KickMembers, 'Kick Members'))) return;
      const member = interaction.options.getMember('user');
      if (!member) return interaction.reply({ content: '❌ That user isn\'t in this server.', ephemeral: true });
      if (!(await hierarchy(interaction, member))) return;
      const reason = interaction.options.getString('reason') || 'No reason given';
      await member.kick(reason).catch(() => interaction.reply({ content: '❌ I couldn\'t kick that user.', ephemeral: true }));
      await modLog(interaction, ctx, '👢 Kick', [{ name: 'User', value: `${member.user.tag}` }, { name: 'Reason', value: reason }], 0xf59e0b);
      return interaction.reply({ content: `👢 Kicked **${member.user.tag}**. Reason: ${reason}` });
    }
  },
  {
    category: '🛡️ Moderation',
    data: new SlashCommandBuilder().setName('timeout').setDescription('Timeout a member')
      .addUserOption(o => o.setName('user').setDescription('User to timeout').setRequired(true))
      .addStringOption(o => o.setName('duration').setDescription('e.g. 10m, 1h, 1d').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false)),
    async execute(interaction, ctx) {
      if (!(await requirePerm(interaction, PermissionFlagsBits.ModerateMembers, 'Moderate Members'))) return;
      const member = interaction.options.getMember('user');
      if (!member) return interaction.reply({ content: '❌ That user isn\'t in this server.', ephemeral: true });
      if (!(await hierarchy(interaction, member))) return;
      const ms = parseDuration(interaction.options.getString('duration'));
      if (!ms || ms < 1000 || ms > 28 * 86400000) return interaction.reply({ content: '❌ Invalid duration. Use like `10m`, `2h`, `1d` (max 28 days).', ephemeral: true });
      const reason = interaction.options.getString('reason') || 'No reason given';
      await member.timeout(ms, reason).catch(() => interaction.reply({ content: '❌ I couldn\'t timeout that user.', ephemeral: true }));
      await modLog(interaction, ctx, '⏱️ Timeout', [{ name: 'User', value: `${member.user.tag}` }, { name: 'Duration', value: fmtDuration(ms) }, { name: 'Reason', value: reason }], 0xf59e0b);
      return interaction.reply({ content: `⏱️ Timed out **${member.user.tag}** for ${fmtDuration(ms)}. Reason: ${reason}` });
    }
  },
  {
    category: '🛡️ Moderation',
    data: new SlashCommandBuilder().setName('warn').setDescription('Warn a member (auto-timeout at configured threshold)')
      .addUserOption(o => o.setName('user').setDescription('User to warn').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true)),
    async execute(interaction, ctx) {
      if (!(await requirePerm(interaction, PermissionFlagsBits.ModerateMembers, 'Moderate Members'))) return;
      const user = interaction.options.getUser('user');
      const g = ctx.store.getGuild(interaction.guildId);
      g.warnCounter++;
      const warn = { id: g.warnCounter, userId: user.id, moderatorId: interaction.user.id, reason: interaction.options.getString('reason'), ts: Date.now() };
      g.warnings.push(warn);
      ctx.store.save();
      const count = g.warnings.filter(w => w.userId === user.id).length;
      let extra = '';
      const member = interaction.options.getMember('user');
      if (member && count >= (g.config.warnTimeoutAt || 3)) {
        try { await member.timeout((g.config.warnTimeoutMinutes || 60) * 60000, `Auto-timeout: reached ${count} warnings`); extra = ` ⏱️ Auto-timeout applied (${g.config.warnTimeoutMinutes || 60}m).`; } catch {}
      }
      await modLog(interaction, ctx, '⚠️ Warn', [{ name: 'User', value: `${user.tag} — warning #${warn.id} (${count} total)` }, { name: 'Reason', value: warn.reason }]);
      return interaction.reply({ content: `⚠️ Warned **${user.tag}** (warning #${warn.id}, ${count} total).${extra}` });
    }
  },
  {
    category: '🛡️ Moderation',
    data: new SlashCommandBuilder().setName('warnings').setDescription('List a member\'s warnings')
      .addUserOption(o => o.setName('user').setDescription('User').setRequired(true)),
    async execute(interaction, ctx) {
      if (!(await requirePerm(interaction, PermissionFlagsBits.ModerateMembers, 'Moderate Members'))) return;
      const user = interaction.options.getUser('user');
      const g = ctx.store.getGuild(interaction.guildId);
      const list = g.warnings.filter(w => w.userId === user.id);
      const e = new EmbedBuilder().setColor(BRAND).setTitle(`⚠️ Warnings — ${user.tag} (${list.length})`)
        .setDescription(list.length ? list.slice(-15).map(w => `#${w.id} • <t:${Math.floor(w.ts / 1000)}:R> by <@${w.moderatorId}> — ${w.reason}`).join('\n') : 'No warnings.')
        .setTimestamp();
      return interaction.reply({ embeds: [e], ephemeral: true });
    }
  },
  {
    category: '🛡️ Moderation',
    data: new SlashCommandBuilder().setName('clearwarn').setDescription('Remove a warning by ID')
      .addIntegerOption(o => o.setName('id').setDescription('Warning ID').setRequired(true)),
    async execute(interaction, ctx) {
      if (!(await requirePerm(interaction, PermissionFlagsBits.ModerateMembers, 'Moderate Members'))) return;
      const g = ctx.store.getGuild(interaction.guildId);
      const id = interaction.options.getInteger('id');
      const before = g.warnings.length;
      g.warnings = g.warnings.filter(w => w.id !== id);
      ctx.store.save();
      return interaction.reply({ content: g.warnings.length < before ? `✅ Warning #${id} removed.` : `❌ Warning #${id} not found.`, ephemeral: true });
    }
  },
  {
    category: '🛡️ Moderation',
    data: new SlashCommandBuilder().setName('clear').setDescription('Delete messages in this channel')
      .addIntegerOption(o => o.setName('amount').setDescription('How many messages (1-100)').setRequired(true).setMinValue(1).setMaxValue(100)),
    async execute(interaction, ctx) {
      if (!(await requirePerm(interaction, PermissionFlagsBits.ManageMessages, 'Manage Messages'))) return;
      await interaction.deferReply({ ephemeral: true }).catch(() => {});
      const amount = interaction.options.getInteger('amount');
      const deleted = await interaction.channel.bulkDelete(amount, true).catch(() => null);
      return interaction.followUp({ content: `🧹 Deleted ${deleted ? deleted.size : 0} message(s).`, ephemeral: true });
    }
  },
  {
    category: '🛡️ Moderation',
    data: new SlashCommandBuilder().setName('lock').setDescription('Lock a channel (default: this one)')
      .addChannelOption(o => o.setName('channel').setDescription('Channel to lock').setRequired(false))
      .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false)),
    async execute(interaction, ctx) {
      if (!(await requirePerm(interaction, PermissionFlagsBits.ManageChannels, 'Manage Channels'))) return;
      const ch = interaction.options.getChannel('channel') || interaction.channel;
      await ch.permissionOverwrites.edit(interaction.guild.id, { SendMessages: false }, { reason: interaction.options.getString('reason') || 'Locked by moderator' }).catch(() => {});
      await modLog(interaction, ctx, '🔒 Lock', [{ name: 'Channel', value: `${ch}` }, { name: 'Reason', value: interaction.options.getString('reason') || '—' }]);
      return interaction.reply({ content: `🔒 Locked ${ch}.` });
    }
  },
  {
    category: '🛡️ Moderation',
    data: new SlashCommandBuilder().setName('unlock').setDescription('Unlock a channel')
      .addChannelOption(o => o.setName('channel').setDescription('Channel to unlock').setRequired(false)),
    async execute(interaction, ctx) {
      if (!(await requirePerm(interaction, PermissionFlagsBits.ManageChannels, 'Manage Channels'))) return;
      const ch = interaction.options.getChannel('channel') || interaction.channel;
      await ch.permissionOverwrites.edit(interaction.guild.id, { SendMessages: null }, {}).catch(() => {});
      return interaction.reply({ content: `🔓 Unlocked ${ch}.` });
    }
  },
  {
    category: '🛡️ Moderation',
    data: new SlashCommandBuilder().setName('slowmode').setDescription('Set slowmode (seconds, 0 = off)')
      .addIntegerOption(o => o.setName('seconds').setDescription('Seconds between messages').setRequired(true).setMinValue(0).setMaxValue(21600)),
    async execute(interaction, ctx) {
      if (!(await requirePerm(interaction, PermissionFlagsBits.ManageChannels, 'Manage Channels'))) return;
      await interaction.channel.setRateLimitPerUser(interaction.options.getInteger('seconds')).catch(() => {});
      return interaction.reply({ content: `🐢 Slowmode set to ${interaction.options.getInteger('seconds')}s.` });
    }
  },
  {
    category: '🛡️ Moderation',
    data: new SlashCommandBuilder().setName('automod').setDescription('Configure auto-moderation')
      .addSubcommand(c => c.setName('status').setDescription('Show automod settings'))
      .addSubcommand(c => c.setName('toggle').setDescription('Turn automod on/off').addBooleanOption(o => o.setName('enabled').setRequired(true).setDescription('Enabled?')))
      .addSubcommand(c => c.setName('links').setDescription('Auto-delete links (non-mods)').addBooleanOption(o => o.setName('enabled').setDescription('Delete links from non-moderators?').setRequired(true)))
      .addSubcommand(c => c.setName('word').setDescription('Add/remove a banned word').addStringOption(o => o.setName('action').setDescription('Add or remove the word').setRequired(true).addChoices({ name: 'add', value: 'add' }, { name: 'remove', value: 'remove' })).addStringOption(o => o.setName('word').setDescription('The word to add/remove').setRequired(true).setMaxLength(60))),
    async execute(interaction, ctx) {
      if (!(await requirePerm(interaction, PermissionFlagsBits.ManageGuild, 'Manage Server'))) return;
      const g = ctx.store.getGuild(interaction.guildId);
      const sub = interaction.options.getSubcommand();
      if (sub === 'toggle') g.config.automod.enabled = interaction.options.getBoolean('enabled');
      if (sub === 'links') g.config.automod.deleteLinks = interaction.options.getBoolean('enabled');
      if (sub === 'word') {
        const w = interaction.options.getString('word').toLowerCase();
        if (interaction.options.getString('action') === 'add') { if (!g.config.automod.bannedWords.includes(w)) g.config.automod.bannedWords.push(w); }
        else g.config.automod.bannedWords = g.config.automod.bannedWords.filter(x => x !== w);
      }
      ctx.store.save();
      const a = g.config.automod;
      return interaction.reply({ content: `🤖 **Automod** — enabled: ${a.enabled ? 'on' : 'off'} • delete links: ${a.deleteLinks ? 'on' : 'off'} • delete invites: ${a.deleteInvites ? 'on' : 'off'} • banned words: ${a.bannedWords.length}` });
    }
  }
];
