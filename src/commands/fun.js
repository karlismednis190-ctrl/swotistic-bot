'use strict';
const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const features = require('../features');
const { BRAND, pick } = require('../helpers');

module.exports = [
  {
    category: '🎉 Fun',
    data: new SlashCommandBuilder().setName('8ball').setDescription('Magic 8-ball')
      .addStringOption(o => o.setName('question').setDescription('Your question').setRequired(true).setMaxLength(200)),
    async execute(interaction) {
      const answers = ['Yes — absolutely.', 'No. Not a chance.', 'Ask again after coffee.', 'The frames say yes.', 'Doubtful. Very doubtful.', 'Signs point to yes.', 'Rediscover the question first.', 'It\'s on 2s — wait 12 frames and ask again.', 'The storyboard says yes.', 'Error 404: certainty not found.'];
      return interaction.reply({ content: `🎱 "${interaction.options.getString('question')}"\n**${pick(answers)}**` });
    }
  },
  {
    category: '🎉 Fun',
    data: new SlashCommandBuilder().setName('coinflip').setDescription('Flip a coin'),
    async execute(interaction) { return interaction.reply({ content: `🪙 It landed on **${Math.random() < 0.5 ? 'Heads' : 'Tails'}**!` }); }
  },
  {
    category: '🎉 Fun',
    data: new SlashCommandBuilder().setName('dice').setDescription('Roll dice')
      .addIntegerOption(o => o.setName('sides').setDescription('Sides (default 6)').setRequired(false).setMinValue(2).setMaxValue(1000))
      .addIntegerOption(o => o.setName('count').setDescription('How many dice').setRequired(false).setMinValue(1).setMaxValue(20)),
    async execute(interaction) {
      const sides = interaction.options.getInteger('sides') || 6;
      const count = interaction.options.getInteger('count') || 1;
      const rolls = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * sides));
      return interaction.reply({ content: `🎲 ${count}d${sides}: **${rolls.join(', ')}** (total ${rolls.reduce((a, b) => a + b, 0)})` });
    }
  },
  {
    category: '🎉 Fun',
    data: new SlashCommandBuilder().setName('joke').setDescription('Random joke'),
    async execute(interaction) { return interaction.reply({ content: `😄 ${pick(features.JOKES)}` }); }
  },
  {
    category: '🎉 Fun',
    data: new SlashCommandBuilder().setName('quote').setDescription('Inspirational quote (animation-flavoured)'),
    async execute(interaction) { return interaction.reply({ content: `💬 ${pick(features.QUOTES)}` }); }
  },
  {
    category: '🎉 Fun',
    data: new SlashCommandBuilder().setName('wyr').setDescription('Would You Rather — animation edition'),
    async execute(interaction) { return interaction.reply({ content: `🤔 **Would you rather:** ${pick(features.WYR)}` }); }
  },
  {
    category: '🎉 Fun',
    data: new SlashCommandBuilder().setName('ship').setDescription('Ship two users (or characters)')
      .addUserOption(o => o.setName('user1').setDescription('First person').setRequired(true))
      .addUserOption(o => o.setName('user2').setDescription('Second person').setRequired(true)),
    async execute(interaction) {
      const a = interaction.options.getUser('user1'), b = interaction.options.getUser('user2');
      const pct = features.shipPercent(a.id, b.id);
      const bar = '❤️'.repeat(Math.round(pct / 10)) + '🤍'.repeat(10 - Math.round(pct / 10));
      return interaction.reply({ content: `💘 **${a.username}** + **${b.username}** = **${pct}%**\n${bar}` });
    }
  },
  {
    category: '🎉 Fun',
    data: new SlashCommandBuilder().setName('trivia').setDescription('Animation trivia quiz (click an answer)'),
    async execute(interaction, ctx) {
      const t = features.triviaQuestion();
      ctx.trivia = ctx.trivia || new Map();
      const id = 'trivia_' + interaction.id;
      ctx.trivia.set(id, { answer: t.answer, host: interaction.user.id });
      setTimeout(() => ctx.trivia.delete(id), 120000);
      const row = new ActionRowBuilder().addComponents(t.options.map((o, i) => new ButtonBuilder().setCustomId(`${id}:${i}`).setLabel(String(o).slice(0, 80)).setStyle(ButtonStyle.Secondary)));
      const e = new EmbedBuilder().setColor(BRAND).setTitle('🧠 Animation trivia').setDescription(`**${t.q}**\nClick your answer — you have 2 minutes!`).setFooter({ text: 'Hosted by ' + interaction.user.username });
      return interaction.reply({ embeds: [e], components: [row] });
    }
  },
  {
    category: '🎉 Fun',
    data: new SlashCommandBuilder().setName('rps').setDescription('Rock-paper-scissors vs the bot')
      .addStringOption(o => o.setName('choice').setDescription('Your move').setRequired(true).addChoices({ name: '🪨 Rock', value: 'rock' }, { name: '📄 Paper', value: 'paper' }, { name: '✂️ Scissors', value: 'scissors' })),
    async execute(interaction) {
      const mine = interaction.options.getString('choice');
      const bot = pick(['rock', 'paper', 'scissors']);
      const icon = { rock: '🪨', paper: '📄', scissors: '✂️' };
      const beats = { rock: 'scissors', scissors: 'paper', paper: 'rock' };
      let res = '🤝 Draw!';
      if (mine !== bot) res = beats[mine] === bot ? '🎉 You win!' : '🤖 Bot wins!';
      return interaction.reply({ content: `You: ${icon[mine]} **${mine}** vs Bot: ${icon[bot]} **${bot}**\n${res}` });
    }
  }
];
