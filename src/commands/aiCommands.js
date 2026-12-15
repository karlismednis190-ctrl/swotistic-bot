'use strict';
const { SlashCommandBuilder, EmbedBuilder, AttachmentBuilder, PermissionFlagsBits } = require('discord.js');
const ai = require('../ai');
const features = require('../features');
const { BRAND, chunk, clamp } = require('../helpers');

async function sendLong(interaction, text, ephemeral = false) {
  const parts = chunk(text, 1900);
  if (!interaction.deferred && !interaction.replied) await interaction.deferReply({ ephemeral }).catch(() => {});
  for (const p of parts) await interaction.followUp({ content: p, ephemeral });
}

function memKey(interaction) { return `${interaction.channelId}:${interaction.userId}`; }

async function handleAsk(interaction, ctx, prompt, useMemory, useTools) {
  await interaction.deferReply().catch(() => {});
  const key = memKey(interaction);
  let messages = useMemory ? [...ctx.store.getMemory(key)] : [];
  messages.push({ role: 'user', content: String(prompt).slice(0, 4000) });
  let result;
  const toolCtx = { guild: interaction.guild, channelId: interaction.channelId, userId: interaction.userId, store: ctx.store };
  if (useTools && !ai.isEnabled()) {
    result = { content: await ai.offlineToolAnswer(prompt, toolCtx), offline: true };
  } else {
    result = await ai.chat(messages, useTools ? { tools: ai.TOOLS, toolExecutor: ai.makeToolExecutor(toolCtx) } : {});
  }
  ctx.store.bumpAi();
  if (useMemory && !result.offline) {
    ctx.store.pushMemory(key, 'user', prompt);
    ctx.store.pushMemory(key, 'assistant', result.content);
  }
  const footer = result.offline ? '\n\n— offline brain (add AI_API_KEY for full AI)' : `\n\n— ${result.model || 'AI'}`;
  const parts = chunk(result.content + footer, 1900);
  for (const p of parts) await interaction.followUp({ content: p });
  return result;
}

const aiCommand = {
  category: '🤖 AI',
  data: new SlashCommandBuilder()
    .setName('ai')
    .setDescription('Ask the Swotistic AI — chat, code, write, summarise, draw, storyboard…')
    .addSubcommand(c => c.setName('ask').setDescription('Ask anything (remembers this conversation in this channel)').addStringOption(o => o.setName('prompt').setDescription('Your question or request').setRequired(true).setMaxLength(1500)))
    .addSubcommand(c => c.setName('agent').setDescription('AI with tools: weather, web search, reminders, dice, server stats, ideas').addStringOption(o => o.setName('prompt').setDescription('e.g. weather in Paris? roll dice. remind me in 10 mins…').setRequired(true).setMaxLength(1500)))
    .addSubcommand(c => c.setName('code').setDescription('Get code / debugging help').addStringOption(o => o.setName('task').setDescription('What do you want coded?').setRequired(true).setMaxLength(1500)).addStringOption(o => o.setName('language').setDescription('Language (javascript, python…)').setRequired(false)))
    .addSubcommand(c => c.setName('write').setDescription('Write scripts, stories, captions, posts…').addStringOption(o => o.setName('prompt').setDescription('What should I write?').setRequired(true).setMaxLength(1500)).addStringOption(o => o.setName('style').setDescription('Style (funny, epic, cozy…)').setRequired(false)))
    .addSubcommand(c => c.setName('summarise').setDescription('Summarise long text (works offline too)').addStringOption(o => o.setName('text').setDescription('Paste the text to summarise').setRequired(true).setMaxLength(6000)))
    .addSubcommand(c => c.setName('image').setDescription('Generate an image from a prompt (needs OpenAI key)').addStringOption(o => o.setName('prompt').setDescription('Describe the image').setRequired(true).setMaxLength(800)))
    .addSubcommand(c => c.setName('describe').setDescription('Describe / analyse an attached image').addAttachmentOption(o => o.setName('image').setDescription('Image to analyse').setRequired(true)).addStringOption(o => o.setName('question').setDescription('Specific question (optional)').setRequired(false)))
    .addSubcommand(c => c.setName('clearmemory').setDescription('Forget our conversation in this channel')),
  async execute(interaction, ctx) {
    const sub = interaction.options.getSubcommand();
    try {
      if (sub === 'ask') return await handleAsk(interaction, ctx, interaction.options.getString('prompt'), true, false);
      if (sub === 'agent') return await handleAsk(interaction, ctx, interaction.options.getString('prompt'), true, true);
      if (sub === 'code') {
        const lang = interaction.options.getString('language') || 'the appropriate language';
        const task = interaction.options.getString('task');
        return await handleAsk(interaction, ctx, `Write ${lang} code for this task. Explain briefly, then give clean, runnable code in a code block:\n${task}`, false, false);
      }
      if (sub === 'write') {
        const style = interaction.options.getString('style') || 'clear and engaging';
        return await handleAsk(interaction, ctx, `Write this in a ${style} style, ready to paste into Discord/YouTube comments. Keep it under ~250 words unless a script is asked for:\n${interaction.options.getString('prompt')}`, false, false);
      }
      if (sub === 'summarise') {
        const text = interaction.options.getString('text');
        if (ai.isEnabled()) {
          await interaction.deferReply().catch(() => {});
          const r = await ai.chat([ hyper({ role: 'user', content: `Summarise the following in 3-5 bullet points, then one sentence takeaway:\n\n${text}` }) ]);
          ctx.store.bumpAi();
          for (const p of chunk(r.content)) await interaction.followUp({ content: p });
        } else {
          await interaction.reply({ content: `📝 **Summary (offline extractive):**\n${features.extractiveSummary(text, 4)}`, ephemeral: false });
        }
        return;
      }
      if (sub === 'image') {
        await interaction.deferReply().catch(() => {});
        const prompt = interaction.options.getString('prompt');
        const img = await ai.generateImage(`Animation frame, Swotistic Animations style. ${prompt}`);
        ctx.store.bumpAi();
        if (img.url) return interaction.followUp({ content: `🎨 "${prompt}"`, files: [img.url] });
        const att = new AttachmentBuilder(img.buffer, { name: 'swotistic-ai.png' });
        return interaction.followUp({ content: `🎨 "${prompt}"`, files: [att] });
      }
      if (sub === 'describe') {
        await interaction.deferReply().catch(() => {});
        const att = interaction.options.getAttachment('image');
        const q = interaction.options.getString('question');
        const r = await ai.describeImage(att.url, q);
        ctx.store.bumpAi();
        for (const p of chunk(r.content)) await interaction.followUp({ content: p });
        return;
      }
      if (sub === 'clearmemory') {
        ctx.store.clearMemory(memKey(interaction));
        return interaction.reply({ content: '🧹 Memory cleared for this conversation.', ephemeral: true });
      }
    } catch (e) {
      ctx.store.bumpError();
      const msg = e.message || 'Unknown error';
      const friendly = /AI provider|fetch|ECONN|network|401|403|404|429/i.test(msg)
        ? `❌ The AI provider rejected the request. Check **AI_API_KEY / AI_BASE_URL / AI_MODEL** in bot-hosting.net → Environment, then restart.\nDetails: ${msg.slice(0, 600)}`
        : `❌ ${msg.slice(0, 800)}`;
      if (interaction.deferred || interaction.replied) return interaction.followUp({ content: friendly, ephemeral: true }).catch(() => {});
      return interaction.reply({ content: friendly, ephemeral: true }).catch(() => {});
    }
  }
};
function hyper(o) { return o; }

module.exports = [aiCommand];
