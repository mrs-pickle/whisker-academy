import { plainLessonName, LAST_LESSON } from '../../curriculum/lessons.js';
import { skillRows } from '../../engine/skills.js';
import { storyNeeds } from '../../engine/story-place.js';
import { todaySummary } from '../../engine/today.js';
import { weekOf } from '../../engine/dashboard.js';


export const STATUS_WORDS = Object.freeze({ new: 'New', growing: 'Growing', strong: 'Strong' });

export const SKILL_NAMES = Object.freeze({
  sounds: 'Sounds', real: 'Reading words', 'made-up': 'Made-up words', heart: 'Heart words',
  spelling: 'Spelling', letters: 'Letter writing', story: 'Story reading',
});

export const SKILL_MEANING = Object.freeze({
  sounds: 'The sound each letter or letter group makes, said quickly.',
  real: 'Real words read by sounding out each letter.',
  'made-up': 'Silly words like "zup" that check sounding out.',
  heart: 'Common words with a part to learn by heart.',
  spelling: 'Words spelled by listening for each sound.',
  letters: 'Letters written the right way, on paper.',
  story: 'Short story pages read aloud.',
});

export const LIST_MAX = 12;
export const TRICKY_MAX = 5;
export const HELP_MAX = 3;
export const BACKUP_NUDGE_DAYS = 14;
export const LAST_BACKUP_KEY = 'backup:last-saved';

export const STRONG_SHARE = 0.8;
export const STRONG_MIN = 5;
const MS_PER_DAY = 86400000;
export const dayLabel = (day) => new Date(day * MS_PER_DAY).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;


function storiesRead(content, states) {
  const scenes = (content?.story ?? []).flatMap(( ch) => [...(ch.scenes ?? []), ...(ch.side ?? [])]);
  let read = 0;
  let last = null;
  for (const scene of scenes) {
    const days = (scene.sentences ?? []).map(( s) => states?.get?.(`s:${s.id}#read`)?.last).filter(Number.isFinite);
    if (days.length === 0) continue;
    read += 1;
    last = Math.max(last ?? -Infinity, ...days);
  }
  return { read, last };
}

function skillSummary(row, { profile, content, states, storyWaits }) {
  const knows = row.mastered;
  const learning = row.practising;
  const total = knows.length + learning.length;
  const deck = row.id === 'sounds' && Array.isArray(profile?.deck) ? profile.deck.length : 0;
  const of = Math.max(deck, total);
  let status = total === 0 ? 'new' : knows.length >= STRONG_MIN && knows.length / of >= STRONG_SHARE ? 'strong' : 'growing';
  if (row.id === 'heart' && storyWaits && status === 'strong') status = 'growing';
  const tricky = row.trouble.slice(0, TRICKY_MAX).map((t) => t.item);
  const base = { id: row.id, name: SKILL_NAMES[ (row.id)] ?? row.name, knows, learning, tricky, detail: row.detail };
  switch (row.id) {
    case 'sounds': return { ...base, status, count: `${knows.length} of ${of} sounds` };
    case 'letters': return { ...base, status, count: count(knows.length, 'letter') };
    case 'story': {
      const { read, last } = storiesRead(content, states);
      const none = storyWaits ? 'Starts after a few more heart words' : 'No stories read yet';
      return { ...base, status: null, count: read === 0 ? none : `${count(read, 'story', 'stories')} read`, stories: read, lastStory: last };
    }
    default: return { ...base, status, count: count(knows.length, 'word') };
  }
}

function nextSentence(t, { storyWaits }) {
  if (storyWaits) return 'The story waits for a few heart words.';
  if (t.next.checkReady) return 'The monthly check (Read to Kitty) is ready.';
  if (!t.anySessions) return 'Ready for the first lesson.';
  const week = t.accuracy.week;
  if (week === null) return 'Practice days this week, with nothing to score.';
  const right = `${Math.round(week * 100)}% right this week`;
  if (week >= t.accuracy.line) return t.next.autoMoveUp && t.next.next !== null ? `Doing well: ${right}. Close to moving up.` : `Doing well: ${right}.`;
  if (week >= 0.7) return `Steady practice: ${right}.`;
  return `This lesson is a stretch: ${right}. That is normal.`;
}

function needsHelp(skills) {
  const out = [];
  for (const s of skills) {
    if (s.tricky.length === 0) continue;
    out.push(`${HELP_LABELS[ (s.id)] ?? s.name}: ${s.tricky.slice(0, 2).join(', ')}`);
    if (out.length === HELP_MAX) break;
  }
  return out;
}

export const HELP_LABELS = Object.freeze({
  sounds: 'Sounds', real: 'Words', 'made-up': 'Made-up words', heart: 'Heart words', spelling: 'Spelling', letters: 'Letters',
});


export function summary(ctx) {
  const { profile, settings, content = {}, day } = ctx;
  const states = ctx.states ?? new Map();
  const t = todaySummary({ profile, settings, content, day });
  const rows = skillRows({ profile, states, content, day });
  const storyWaits = profile?.levelPending !== true && t.anySessions && storyNeeds(content, profile, settings).length > 0;
  const skills = rows.map((row) => skillSummary(row, { profile, content, states, storyWaits }));
  const sessions = (Array.isArray(profile?.sessions) ? profile.sessions : []).filter(( s) => Number.isFinite(s?.day));
  const start = weekOf(day);
  const days = new Set(sessions.filter(( s) => s.day >= start && s.day <= day).map(( s) => s.day)).size;
  const first = sessions.length > 0 ? Math.min(...sessions.map(( s) => s.day)) : null;
  const since = Number.isFinite(ctx.lastBackup) ? (ctx.lastBackup) : first;
  return {
    pending: profile?.levelPending === true,
    lesson: t.lesson,
    of: LAST_LESSON,
    plainName: plainLessonName(t.lesson),
    testedAt: t.tested,
    moves: { total: t.moves.total, game: t.moves.game, grownup: t.moves.grownup },
    week: { days, minutes: t.week.minutes, right: t.accuracy.week },
    next: profile?.levelPending === true ? '' : nextSentence(t, { storyWaits }),
    checkReady: t.next.checkReady,
    needsHelp: needsHelp(skills),
    passes: (Array.isArray(profile?.passes) ? profile.passes : []).filter(( r) => r?.closed === null).reverse(),
    skills,
    backupAgeDays: since === null ? null : Math.max(0, day - since),
    anySessions: t.anySessions,
  };
}

export const weekLine = (week) => [count(week.days, 'day'), count(week.minutes, 'minute'), week.right === null ? null : `${Math.round(week.right * 100)}% right`]
  .filter((part) => part !== null).join(' · ');

export const backupAgeLine = (age) => `No backup in ${Math.max(2, Math.floor(age / 7))} weeks.`;

export async function readLastBackup(ctx) {
  const store = ctx?.store?.base ?? ctx?.store;
  if (typeof store?.get !== 'function') return null;
  try {
    const day = await store.get(LAST_BACKUP_KEY);
    return Number.isFinite(day) ? day : null;
  } catch {
    return null;
  }
}

export async function noteBackup(ctx, day) {
  const store = ctx?.store?.base ?? ctx?.store;
  const write = typeof store?.set === 'function' ? store.set : typeof store?.put === 'function' ? store.put : null;
  if (!write) return;
  try { await write.call(store, LAST_BACKUP_KEY, day); } catch (err) { console.warn('The backup day could not be noted', err); }
}
