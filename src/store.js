'use strict';
const fs = require('fs');
const path = require('path');

function defaultGuild() {
  return {
    config: {
      welcomeChannelId: null,
      welcomeMessage: 'Welcome to **Swotistic Animations**, {user}! 🎬 Grab a role, check #announcements, and show us what you\'re working on in the showcase channel!',
      goodbyeChannelId: null,
      goodbyeMessage: '',
      autoRoleId: null,
      modLogChannelId: null,
      ticketCategoryId: null,
      ticketSupportRoleId: null,
      ticketLogChannelId: null,
      showcaseChannelId: null,
      dailyPromptChannelId: null,
      dailyPromptTime: '18:00',
      dailyPromptEnabled: false,
      lastDailyPromptDate: null,
      announceChannelId: null,
      youtubeChannelId: '',
      youtubeAnnounceChannelId: null,
      youtubeLastVideoId: null,
      warnTimeoutAt: 3,
      warnTimeoutMinutes: 60,
      automod: {
        enabled: true,
        deleteLinks: false,
        deleteInvites: true,
        maxCapsPercent: 70,
        maxCapsLength: 12,
        spamLimit: 6,
        spamWindowSec: 5,
        bannedWords: []
      },
      reactionRoles: [] // {messageId, channelId, emoji, roleId}
    },
    warnings: [], // {id,userId,moderatorId,reason,ts}
    tickets: {}, // id -> {id,channelId,ownerId,status,reason,createdAt}
    ticketCounter: 0,
    reminders: [], // {id,userId,channelId,guildId,dueAt,message}
    giveaways: [], // {id,messageId,channelId,prize,winnerCount,endsAt,ended,hostId,entries[]}
    giveawayCounter: 0,
    polls: {}, // messageId -> {question,options[],votes{userId:idx},endsAt,channelId,guildId}
    xp: {}, // userId -> {xp,level,lastGain}
    showcase: [], // {id,msgId,channelId,userId,title,link,ts}
    showcaseCounter: 0,
    feeds: [], // {id,name,url,announceChannelId,lastGuid}
    feedCounter: 0,
    warnCounter: 0
  };
}

class Store {
  constructor(file) {
    this.file = file || path.join(__dirname, '..', 'data', 'db.json');
    this.data = { guilds: {}, aiMemory: {}, global: { commandsUsed: 0, aiRequests: 0, errors: 0, bootedAt: Date.now() } };
    this._saveTimer = null;
    this.load();
  }
  load() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      if (fs.existsSync(this.file)) {
        const raw = fs.readFileSync(this.file, 'utf8');
        if (raw.trim()) {
          const parsed = JSON.parse(raw);
          this.data = Object.assign(this.data, parsed);
          this.data.guilds = parsed.guilds || {};
          this.data.aiMemory = parsed.aiMemory || {};
          this.data.global = Object.assign({ commandsUsed: 0, aiRequests: 0, errors: 0 }, parsed.global || {});
        }
      }
    } catch (e) {
      console.error('[store] load failed, starting fresh:', e.message);
    }
  }
  saveNow() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
      fs.renameSync(tmp, this.file);
    } catch (e) { console.error('[store] save failed:', e.message); }
  }
  save() {
    if (this._saveTimer) return;
    this._saveTimer = setTimeout(() => { this._saveTimer = null; this.saveNow(); }, 400);
    if (this._saveTimer.unref) this._saveTimer.unref();
  }
  getGuild(id) {
    if (!id) return defaultGuild();
    if (!this.data.guilds[id]) this.data.guilds[id] = defaultGuild();
    // shallow-merge defaults for forward-compat when new fields are added
    const g = this.data.guilds[id];
    const d = defaultGuild();
    for (const k of Object.keys(d)) if (g[k] === undefined) g[k] = d[k];
    g.config = Object.assign({}, d.config, g.config || {});
    g.config.automod = Object.assign({}, d.config.automod, (g.config && g.config.automod) || {});
    return g;
  }
  guildIds() { return Object.keys(this.data.guilds); }
  // AI memory per "channelId:userId"
  getMemory(key) { return this.data.aiMemory[key] || []; }
  pushMemory(key, role, content) {
    const arr = this.data.aiMemory[key] || (this.data.aiMemory[key] = []);
    arr.push({ role, content: String(content).slice(0, 6000) });
    while (arr.length > 20) arr.shift();
    this.save();
  }
  clearMemory(key) { delete this.data.aiMemory[key]; this.save(); }
  bumpCommand() { this.data.global.commandsUsed++; this.save(); }
  bumpAi() { this.data.global.aiRequests++; this.save(); }
  bumpError() { this.data.global.errors++; this.save(); }
}

module.exports = { Store, defaultGuild };
