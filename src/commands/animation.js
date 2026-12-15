'use strict';
const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const features = require('../features');
const ai = require('../ai');
const { BRAND, brandFooter, chunk, requirePerm } = require('../helpers');

async function aiOrOffline(interaction, ctx, prompt, offlineText) {
  await interaction.deferReply().catch(() => {});
  let text = offlineText;
  if (ai.isEnabled()) {
    try { text = (await ai.chat([{ role: 'user', content: prompt }])).content; ctx.store.bumpAi(); }
    catch (e) { text = offlineText + `\n\n(online AI failed: ${e.message.slice(0, 200)} — showing offline version)`; }
  }
  for (const p of chunk(text)) await interaction.followUp({ content: p });
}

module.exports = [
  {
    category: '🎬 Animation',
    data: new SlashCommandBuilder().setName('idea').setDescription('Random animation idea generator')
      .addStringOption(o => o.setName('theme').setDescription('Optional theme, e.g. robot chef').setRequired(false).setMaxLength(120)),
    async execute(interaction, ctx) {
      const theme = interaction.options.getString('theme');
      if (ai.isEnabled() && theme) return aiOrOffline(interaction, ctx, `Give me ONE original short animation idea about "${theme}": title, logline, hero, setting, conflict, twist, and a strong opening shot. Keep it under 200 words.`, features.randomIdea(theme));
      return interaction.reply({ content: features.randomIdea(theme || undefined) });
    }
  },
  {
    category: '🎬 Animation',
    data: new SlashCommandBuilder().setName('storyboard').setDescription('Build a storyboard shot list')
      .addStringOption(o => o.setName('topic').setDescription('Story/topic').setRequired(true).setMaxLength(150))
      .addIntegerOption(o => o.setName('scenes').setDescription('Number of scenes (3-12)').setRequired(false).setMinValue(3).setMaxValue(12)),
    async execute(interaction, ctx) {
      const topic = interaction.options.getString('topic');
      const scenes = interaction.options.getInteger('scenes') || 6;
      if (ai.isEnabled()) return aiOrOffline(interaction, ctx, `Create a ${scenes}-scene storyboard for an animated short titled/about: "${topic}". For each scene give: shot/camera, action, dialogue or VO, and an animator note. Numbered list, concise.`, features.storyboard(topic, scenes));
      await interaction.deferReply().catch(() => {});
      for (const p of chunk(features.storyboard(topic, scenes))) await interaction.followUp({ content: p });
    }
  },
  {
    category: '🎬 Animation',
    data: new SlashCommandBuilder().setName('script').setDescription('Write a short script starter')
      .addStringOption(o => o.setName('topic').setDescription('What is the short about?').setRequired(true).setMaxLength(150))
      .addStringOption(o => o.setName('characters').setDescription('Comma-separated characters, e.g. Sam, Bea').setRequired(false).setMaxLength(150))
      .addIntegerOption(o => o.setName('minutes').setDescription('Target length in minutes').setRequired(false).setMinValue(1).setMaxValue(20)),
    async execute(interaction, ctx) {
      const topic = interaction.options.getString('topic');
      const chars = interaction.options.getString('characters') || 'Sam, Bea';
      const mins = interaction.options.getInteger('minutes') || 2;
      if (ai.isEnabled()) return aiOrOffline(interaction, ctx, `Write a ~${mins} minute animated short script about: "${topic}". Characters: ${chars}. Use INT./EXT. headings, dialogue format. Under 600 words.`, features.script(topic, chars, mins));
      await interaction.deferReply().catch(() => {});
      for (const p of chunk(features.script(topic, chars, mins))) await interaction.followUp({ content: p });
    }
  },
  {
    category: '🎬 Animation',
    data: new SlashCommandBuilder().setName('drawprompt').setDescription('Get a daily drawing challenge prompt')
      .addStringOption(o => o.setName('difficulty').setDescription('easy / medium / hard').setRequired(false).addChoices({ name: 'easy', value: 'easy' }, { name: 'medium', value: 'medium' }, { name: 'hard', value: 'hard' })),
    async execute(interaction) {
      const d = interaction.options.getString('difficulty');
      const e = new EmbedBuilder().setColor(BRAND).setTitle(`✏️ Drawing prompt${d ? ` (${d})` : ''}`).setDescription(`**${features.dailyPrompt()}**\n\nPost your take in the showcase channel with /showcase — best ones get ⭐ votes!`).setTimestamp();
      return interaction.reply({ embeds: [brandFooter(e)] });
    }
  },
  {
    category: '🎬 Animation',
    data: new SlashCommandBuilder().setName('thumbnailidea').setDescription('Thumbnail + title ideas for a video')
      .addStringOption(o => o.setName('topic').setDescription('Video topic/title').setRequired(true).setMaxLength(150)),
    async execute(interaction, ctx) {
      const topic = interaction.options.getString('topic');
      if (ai.isEnabled()) return aiOrOffline(interaction, ctx, `Give 5 YouTube thumbnail concepts + matching titles for an animation video about "${topic}". For each: title text (max 5 words), visual composition, emotion. Short.`, features.thumbnailIdeas(topic));
      await interaction.deferReply().catch(() => {});
      for (const p of chunk(features.thumbnailIdeas(topic))) await interaction.followUp({ content: p });
    }
  },
  {
    category: '🎬 Animation',
    data: new SlashCommandBuilder().setName('caption').setDescription('Social caption + hashtags')
      .addStringOption(o => o.setName('text').setDescription('What are you posting?').setRequired(true).setMaxLength(300))
      .addStringOption(o => o.setName('tone').setDescription('playful / epic / cozy').setRequired(false).addChoices({ name: 'playful', value: 'playful' }, { name: 'epic', value: 'epic' }, { name: 'cozy', value: 'cozy' })),
    async execute(interaction, ctx) {
      const text = interaction.options.getString('text');
      const tone = interaction.options.getString('tone') || 'playful';
      if (ai.isEnabled()) return aiOrOffline(interaction, ctx, `Write a ${tone} social media caption + hashtags for posting this: "${text}". Ready to copy-paste, under 120 words.`, features.captionIdeas(text, tone));
      return interaction.reply({ content: features.captionIdeas(text, tone) });
    }
  },
  {
    category: '🎬 Animation',
    data: new SlashCommandBuilder().setName('resources').setDescription('Animator resources & links (set with /setup resources)'),
    async execute(interaction, ctx) {
      const g = ctx.store.getGuild(interaction.guildId);
      const links = (g.config.resources && g.config.resources.length) ? g.config.resources.map(r => `• [${r.name}](${r.url})`).join('\n')
        : 'No resources set yet. An admin can add them:\n`/setup resources add name:... url:...`\nExamples people often share: Blender, Krita, OpenToonz, YouTube audio library, freesound.org';
      const e = new EmbedBuilder().setColor(BRAND).setTitle('🧰 Animator resources').setDescription(links).setTimestamp();
      return interaction.reply({ embeds: [brandFooter(e)] });
    }
  },
  {
    category: '🎬 Animation',
    data: new SlashCommandBuilder().setName('schedule').setDescription('Show the content schedule (set with /setup schedule)'),
    async execute(interaction, ctx) {
      const g = ctx.store.getGuild(interaction.guildId);
      const text = g.config.schedule && g.config.schedule.length ? g.config.schedule : 'No schedule posted yet. An admin can set one:\n`/setup schedule text:Mon/Wed/Fri 18:00 — new shorts!`';
      const e = new EmbedBuilder().setColor(BRAND).setTitle('📅 Swotistic Animations schedule').setDescription(text).setTimestamp();
      return interaction.reply({ embeds: [brandFooter(e)] });
    }
  }
];
