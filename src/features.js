'use strict';
/* Offline generators — used when no AI key is configured, and as instant tools
   the AI agent can call. No API key needed for any of this. */

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function pickN(arr, n) { const c = [...arr]; const out = []; while (out.length < n && c.length) out.push(c.splice(Math.floor(Math.random() * c.length), 1)[0]); return out; }

const HEROES = ['a nervous robot barista', 'a retired superhero penguin', 'a kid who can pause time but only for 3 seconds', 'a lonely lighthouse keeper', 'a dragon afraid of fire', 'a tiny knight riding a shopping trolley', 'an AI that dreams in crayon drawings', 'a cat who runs a underground bakery for owls', 'a pirate captain of a cardboard spaceship', 'a shy monster who collects lost socks'];
const SETTINGS = ['a floating market above the clouds', 'the last video rental store on Earth', 'a train station where every train goes to a different decade', 'a school for learning how to dream', 'an underwater city during a solar eclipse', 'a desert oasis run by chess-playing camels', 'a tiny planet made entirely of musical instruments', 'a hotel where guests check in as their childhood selves'];
const CONFLICTS = ['the hero must deliver something impossible before sunrise', 'everyone in town trades skills for one day', 'a mysterious door appears that only opens for honest apologies', 'the town\'s laughter budget is running out', 'a prediction machine starts predicting the wrong things on purpose', 'the hero loses the one thing that made them special — and likes it better'];
const TWISTS = ['the "villain" was protecting everyone all along', 'the journey was a loop, and breaking it needs a brand-new rule', 'the smallest character makes the biggest decision', 'the magic item works backwards — use it in reverse', 'help arrives from the character everyone underestimated', 'the ending is a beginning told from the other side'];
const GENRES = ['cozy comedy', 'sci-fi adventure', 'mystery', 'slice-of-life drama', 'musical', 'fantasy quest', 'whodunit comedy', 'sports underdog story'];
const STYLES = ['hand-drawn 2D', 'stop-motion clay', '3D Pixar-style', 'flat vector motion graphics', 'paper cut-out', 'pixel-art game cutscene', 'watercolor storybook'];

function randomIdea(theme) {
  const genre = pick(GENRES), style = pick(STYLES);
  const who = theme ? `centered on: ${theme}` : pick(HEROES);
  return [
    `💡 **Animation idea** (${genre} • ${style})`,
    `**Hero:** ${who}`,
    `**Setting:** ${pick(SETTINGS)}`,
    `**Conflict:** ${pick(CONFLICTS)}`,
    `**Twist:** ${pick(TWISTS)}`,
    `**Opening shot:** Start close on a small, everyday detail… then pull back to reveal the whole impossible world in one move.`,
    `**Title hooks:** "${cap(theme || 'The Last Delivery')}", "${pick(['Borrowed Tomorrow', 'The Kindness Deadline', 'Sideways Train', 'A Small Yes'])}"`
  ].join('\n');
}
function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }

const DAILY_PROMPTS = [
  'Design a character who is the guardian of a forgotten season.',
  'A villain\'s secret diary — draw the page that changes everything.',
  'Two rivals forced to share one umbrella during the storm of the century.',
  'Your character\'s favourite object, but it has a secret life at night.',
  'A city that only wakes up when it rains.',
  'Redesign a weather event as a character with a personality.',
  'A tiny door in a huge wall. What is on the other side?',
  'A hero whose superpower is embarrassingly specific (e.g. only works on Tuesdays).',
  'Show a hug between two characters who never hug.',
  'The last meal on Earth — who cooks it, who eats it?',
  'A robot learning to be bored for the first time.',
  'Draw your character as the final boss of a cozy farming game.',
  'A museum of sounds: what does each exhibit look like?',
  'Swap jobs: your hero and your villain trade places for a day.',
  'A birthday party for someone who stopped aging 200 years ago.',
  'The moon files a complaint about night-shift workers.',
  'A map of a place that only exists in someone else\'s dream.',
  'Goodbye letter, never sent — draw the moment it was written.',
  'A whole story in one panel: the chase.',
  'Your character meets their voice actor.',
  'An apology tour across three locations, one panel each.',
  'Invent a sport played only by clouds.',
  'A lighthouse keeper\'s logbook, illustrated entries.',
  'The quietest character finally shouts. What happened?'
];
function dailyPrompt() { return pick(DAILY_PROMPTS); }

function storyboard(topic, scenes = 6) {
  scenes = Math.max(3, Math.min(12, scenes | 0 || 6));
  const beats = ['Establishing the world & hero', 'The inciting incident', 'First attempt — goes wrong', 'A new ally / new idea', 'The stakes go up', 'The big set-piece', 'Lowest point', 'The clever reversal', 'Climax choice', 'Resolution & emotional echo', 'Button gag / final image', 'Post-credits sting'];
  const shots = ['Wide establishing shot, slow push-in', 'Close-up on hands / object detail', 'Over-the-shoulder dialogue shot', 'Low-angle hero shot', 'Montage insert (3 quick cuts)', 'Top-down "god view" of the action', 'Reaction shot — hold 2 beats too long for comedy', 'Silhouette shot against the light', 'Fast tracking shot alongside the chase', 'Static wide shot, character crosses the whole frame'];
  let out = `🎬 **Storyboard — "${topic}"**\n`;
  for (let i = 0; i < scenes; i++) {
    out += `\n**Scene ${i + 1}: ${beats[i] || 'New beat'}**\n🎥 ${pick(shots)}\n• Action: ...\n• Dialogue/VO: "..."\n• Note: ${pick(['Hold for readability — this is a story beat, not decoration.', 'Animate on twos here to save frames for the climax.', 'This frame becomes the thumbnail — compose it clean.', 'Sound carries this scene; keep the visuals simple.', 'Test this timing out loud. If it drags spoken, it drags animated.'])}\n`;
  }
  out += `\n🎨 **Style suggestion:** ${pick(STYLES)}\n💡 Tip: thumbnail = Scene ${Math.min(3, scenes)} usually has the clearest "what is this about?" image.`;
  return out;
}

function script(topic, characters, minutes) {
  const cast = (characters || 'Sam, Bea').split(',').map(s => s.trim()).filter(Boolean);
  const a = cast[0] || 'Sam', b = cast[1] || 'Bea';
  return [
    `📝 **Short script — "${topic}"** (~${minutes || 2} min)`,
    `Cast: ${cast.join(', ')}`,
    ``,
    `INT. ${pick(['SMALL KITCHEN', 'TRAIN CARRIAGE', 'ROOFTOP', 'WORKSHOP', 'FOREST CLEARING'])} - DAY`,
    ``,
    `${a} enters, carrying the one object that matters.`,
    `${a.toUpperCase()}`,
    `Okay. New plan. No plan. We're improvising.`,
    `${b.toUpperCase()}`,
    `We have improvised before. It ended with a goat in the mayor's office.`,
    `${a.toUpperCase()}`,
    `Then let's improvise better. Faster. With snacks.`,
    `(Beat. A distant sound. Both look up.)`,
    `${b.toUpperCase()}`,
    `…That sound was the plan leaving.`,
    `FADE OUT.`,
    ``,
    `💡 Expand: give each character one want the other opposes, 3 escalation beats, and end on the opposite of the opening line.`
  ].join('\n');
}

function thumbnailIdeas(topic) {
  const hooks = ['"I Tried This For 30 Days"', `"${cap(topic)}… Gone Wrong?"`, '"Nobody Was Supposed To See This"', `"The ${pick(['Impossible', 'Forbidden', 'Last'])} Version"`, '"POV: It\'s Already Too Late"', `"${cap(topic)} Speedrun (World Record Attempt)"`];
  return `🖼️ **Thumbnail ideas for "${topic}"**\n` + hooks.map((h, i) => `${i + 1}. ${h}\n   Visual: one huge readable face/expression + 3 words max + the object front and centre. Background: the busiest colour in your video, NOT busy detail.`).join('\n') + `\n\nRule of thumb: if you can't read it at postage-stamp size in 0.5s, simplify.`;
}

function captionIdeas(text, tone = 'playful') {
  const openers = { playful: ['new one just dropped —', 'we survived making this:', 'frame by frame, we got there —'], epic: ['The wait ends now:', 'A story months in the making:', 'Every frame earned this:'], cozy: ['a little film, made with a lot of heart —', 'new animation, fresh out of the studio —'] };
  const o = pick(openers[tone] || openers.playful);
  const tags = ['#animation', '#indieanimation', '#storytelling', '#animatorsofdiscord'];
  return `${o} ${text || 'our newest short'}\n\n${tags.join(' ')}`;
}

const TRIVIA = [
  { q: 'How many frames per second is standard hand-drawn animation "on twos"?', options: ['24 fps', '12 fps', '30 fps', '60 fps'], answer: 1 },
  { q: 'Who is considered the father of American animation as an industry (created the first cel process patent era, Terrytoons)?', options: ['Walt Disney', 'Max Fleischer', 'Ub Iwerks', 'Winsor McCay'], answer: 1 },
  { q: 'In storyboarding, a "beat sheet" tracks:', options: ['Frame counts', 'Story beats in order', 'Lip-sync', 'Colour palettes'], answer: 1 },
  { q: 'What does "FPS" mean in animation?', options: ['Frames per scene', 'Frames per second', 'Full panel shot', 'Fast pencil shading'], answer: 1 },
  { q: 'Which studio released the first feature-length animated film, El Apostol (1917)?', options: ['Disney', 'Studio Ghibli', 'Argentina\'s Crónicas Generales', 'Toei'], answer: 2 },
  { q: 'A camera move that pushes INTO a scene is a:', options: ['Pan', 'Dolly/push-in', 'Rack focus', 'Whip pan'], answer: 1 },
  { q: 'On twos means:', options: ['Draw 24 drawings per second', 'Show each drawing for 2 frames (12 drawings/sec)', 'Use 2 colours', 'Two animators per scene'], answer: 1 },
  { q: 'The classic "walk cycle" is usually built from key poses called:', options: ['Singles', 'Contact, passing, up/down extremes', 'In-betweens only', 'Splash frames'], answer: 1 }
];
function triviaQuestion() { const t = pick(TRIVIA); const order = t.options.map((o, i) => i).sort(() => Math.random() - 0.5); return { q: t.q, options: order.map(i => t.options[i]), answer: order.indexOf(t.answer) }; }

const JOKES = [
  'Why did the animator bring a ladder to the studio? Because the storyboard was on a higher level.',
  'I told my computer I needed a break… now it won\'t stop sending me KitKat ads.',
  'Why don\'t animators get lost? They always follow the key frames.',
  'My gym membership is just a subscription to feeling guilty in 4K.',
  'What do you call a fake noodle? An impasta.',
  'Why did the storyboard quit? It felt the script just wasn\'t adding up — frame by frame.'
];
const QUOTES = [
  '"Animation is not a genre. It\'s the exact opposite of genre." — Brad Bird',
  '"Story first." — the rule every studio repeats when the schedule gets scary.',
  '"A story is only as good as its worst scene." — keep cutting until it sings.',
  '"Draw the moment just before, and just after. The audience fills in the rest."'
];
const WYR = [
  'Animate everything at 12fps forever, or never use squash-and-stretch again?',
  'Only draw mouths, no eyes — or only eyes, no mouths?',
  'Your character always trips at the worst moment, or always says the wrong line?',
  'Work only in stop-motion for a year, or only in 3D for a year?',
  'Every frame you draw is perfect but takes 10x longer, or every frame is rough but instant?'
];

function shipPercent(a, b) {
  const s = (String(a) + String(b)).toLowerCase().split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return 12 + (s * 7 % 87);
}

function extractiveSummary(text, maxSentences = 3) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'Nothing to summarise — paste some text first.';
  const sentences = clean.match(/[^.!?]+[.!?]+/g) || [clean];
  if (sentences.length <= maxSentences) return sentences.join(' ').trim();
  const stop = new Set('the a an and or but if then else of to in on at for with is are was were be been it its this that these those i you he she we they my your his her our their me him us them as by from not no yes do does did have has had can could will would should may might must very just also more most other some any only own same than too s t don ll re ve m d'.split(' '));
  const freq = {};
  clean.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).forEach(w => { if (w.length > 2 && !stop.has(w)) freq[w] = (freq[w] || 0) + 1; });
  const scored = sentences.map((s, i) => {
    let score = 0;
    s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).forEach(w => { score += freq[w] || 0; });
    if (/\d/.test(s)) score += 2; // numbers tend to matter
    if (i === 0 || i === sentences.length - 1) score += 1.5; // intros/outros matter
    return { s: s.trim(), score, i };
  });
  return scored.sort((x, y) => y.score - x.score).slice(0, maxSentences).sort((x, y) => x.i - y.i).map(x => x.s).join(' ');
}

function offlineChat(prompt) {
  const p = String(prompt || '').toLowerCase();
  if (/idea|inspiration|brainstorm/.test(p)) return `🤖 Offline mode (no AI key added yet — see README). Here's a built-in idea:\n\n${randomIdea()}`;
  if (/storyboard/.test(p)) return `🤖 Offline mode — built-in storyboard:\n\n${storyboard(prompt.replace(/storyboard/i, '').trim() || 'Untitled short', 6)}`;
  if (/script|dialogue|scene/.test(p)) return `🤖 Offline mode — built-in script starter:\n\n${script(prompt.replace(/script/i, '').trim() || 'Untitled', 'Sam, Bea', 2)}`;
  if (/summar/.test(p)) return `🤖 Offline mode — paste the text after "summarise:" and I'll extract the key sentences. Or use /ai summarise directly.`;
  if (/thumbnail|title/.test(p)) return `🤖 Offline mode — built-in thumbnail ideas:\n\n${thumbnailIdeas(prompt)}`;
  if (/^(hi|hello|hey)\b/.test(p)) return `👋 Hey! I'm the Swotistic Animations assistant. I can brainstorm animation ideas, build storyboards, write script starters, summarise text, run polls/giveaways/tickets/levels and help run the server. Try: "give me an animation idea about a robot chef".\n\n(Powered by the built-in offline brain right now — the owner can add an AI_API_KEY in bot-hosting.net → Environment for full conversational AI.)`;
  if (/who are you|what are you/.test(p)) return `🎬 I'm the Swotistic Animations bot — your community assistant: AI chat, animation idea/storyboard generators, moderation, tickets, giveaways, polls, XP levels, reminders, YouTube/RSS alerts and showcase voting, all in one. Type /help in Discord (or visit the website) for the full command list.`;
  if (/joke|funny/.test(p)) return `😄 ${pick(JOKES)}`;
  if (/weather/.test(p)) return `🌦️ Use /weather <city> for live weather (works without an AI key).`;
  if (/code|python|javascript|function/.test(p)) return `🤖 Offline mode: I can explain concepts and sketch pseudocode templates, but real code generation needs an AI key. Owner: add AI_API_KEY (OpenAI/Groq/Gemini/OpenRouter/DeepSeek all work — see .env.example) in the bot-hosting.net Environment tab, then restart. Meanwhile /weather, /idea, /storyboard, /summarise, polls, tickets and moderation all work offline.`;
  return `🤖 **Offline mode** — no AI key configured yet, so I can't chat freely. I can still: generate animation ideas (\`/idea\`), storyboards (\`/storyboard topic\`), script starters (\`/script topic\`), summarise text (\`/ai summarise\`), help with thumbnails (\`/thumbnailidea\`), weather (\`/weather\`), polls, giveaways, tickets, levels, reminders and moderation.\n\nOwner: add **AI_API_KEY** in bot-hosting.net → Environment (see DEPLOY.md) and restart to unlock full AI chat, coding, writing and image generation.\n\nYou asked: "${String(prompt).slice(0, 300)}"`;
}

module.exports = { pick, pickN, randomIdea, dailyPrompt, DAILY_PROMPTS, storyboard, script, thumbnailIdeas, captionIdeas, triviaQuestion, JOKES, QUOTES, WYR, shipPercent, extractiveSummary, offlineChat, GENRES, STYLES };
