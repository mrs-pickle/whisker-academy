import { LESSONS } from '../curriculum/lessons.js';
import { HIST_LENGTH } from './itemstate.js';


const CAPITALISED = new Set(['i', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'january', 'february', 'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december']);

export const shownHeart = (w) => (CAPITALISED.has(w) ? w[0].toUpperCase() + w.slice(1) : w);

export const HEART_KNOWN_DAYS = 2;
export const HEART_CHECK_ALL = 25;
export const HEART_CHECK_MAX = 20;
export const HEART_SAMPLE_SHARE = 0.9;
export const HEART_SAMPLE_MIN = 10;
export const HEART_CHECK_MS = 2 * 60000;



export const HEART_HOWS = Object.freeze(['tested', 'sampled', 'play', 'tutor', 'before']);

export const isHeartNote = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
  && HEART_HOWS.includes( (v).how)
  && (!Object.hasOwn(v, 'day') || Number.isFinite( (v).day));

export const isAgainNote = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
  && (v).how === 'again' && Number.isFinite( (v).day);

export const FROM_ANSWERS = Object.freeze(['tested', 'play']);


export const isHeartCheck = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
  && Number.isInteger( (v).level) && Array.isArray( (v).words)
  && (v).words.every(( x) => x !== null && typeof x === 'object' && typeof x.w === 'string' && typeof x.right === 'boolean');

export function goodDays(state, since = -Infinity) {
  const hist = Array.isArray(state?.hist) ? state.hist : [];
  const miss = hist.findLastIndex((a) => a?.correct !== true || a?.helped === true);
  const days = miss >= 0 ? hist.slice(miss + 1).map((a) => a.day) : Array.isArray(state?.days) ? state.days : [];
  return [...new Set(days.filter((d) => Number.isFinite(d) && d >= since))];
}

export const readOnTwoDays = (state, since) => goodDays(state, since).length >= HEART_KNOWN_DAYS;

const sinceOf = (profile, w) => {
  const note = profile?.heartNotes?.[w];
  return isAgainNote(note) ? note.day : -Infinity;
};

export function withHeartStatus(profile, word, status, day) {
  const instant = { ...profile.instant };
  const notes = { ...(profile.heartNotes ?? {}) };
  if (status === 'known') {
    if (instant[word] !== 'known') notes[word] = { how: 'tutor', day };
    instant[word] = 'known';
  } else if (status === 'learning') {
    if (instant[word] !== 'learning') notes[word] = { how: 'again', day };
    instant[word] = 'learning';
  } else {
    delete notes[word];
    delete instant[word];
  }
  return withNotes({ ...profile, instant }, notes);
}

function withNotes(profile, notes) {
  const { heartNotes: _old, ...rest } = profile;
  return (Object.keys(notes).length > 0 ? { ...rest, heartNotes: notes } : rest);
}

export function withLearnedHeartWords(profile, states, day) {
  const learned = Object.keys(profile.instant ?? {}).filter((w) => profile.instant[w] === 'learning' && readOnTwoDays(states.get(`iw:${w}#read`), sinceOf(profile, w)));
  if (learned.length === 0) return profile;
  const notes = { ...(profile.heartNotes ?? {}) };
  for (const w of learned) notes[w] = { how: 'play', day };
  return withNotes({ ...profile, instant: { ...profile.instant, ...Object.fromEntries(learned.map((w) => [w, ('known')])) } }, notes);
}

export const heartWordsUpTo = (level) => [...new Set(LESSONS.filter((l) => l.n <= level).flatMap((l) => l.heartWords))];

const FIRST_LESSON = new Map();
for (const l of LESSONS) for (const w of l.heartWords) if (!FIRST_LESSON.has(w)) FIRST_LESSON.set(w, l.n);

const takenOff = (profile, w, listedUpTo) => profile?.instant?.[w] === undefined && (FIRST_LESSON.get(w) ?? Infinity) <= listedUpTo;
export function heartCheckWords(content, level, profile, first, listedUpTo = 0) {
  if (!Number.isInteger(level)) return [];
  const library = new Set((content?.instant ?? []).map((iw) => iw.w));
  const words = heartWordsUpTo( (level)).filter((w) => library.has(w)
    && (first || (profile?.instant?.[w] !== 'known' && !takenOff(profile, w, listedUpTo))));
  if (words.length <= HEART_CHECK_ALL) return words;
  return Array.from({ length: HEART_CHECK_MAX }, (_, i) => words[Math.round((i * (words.length - 1)) / (HEART_CHECK_MAX - 1))]);
}

export const sampleVouches = (check) => check.words.length >= HEART_SAMPLE_MIN
  && check.words.filter((x) => x.right).length / check.words.length >= HEART_SAMPLE_SHARE;

export function withHeartCheck(profile, check, lesson, day, listedUpTo = 0) {
  if (!check || check.words.length === 0) return profile;
  const taught = new Set(heartWordsUpTo(lesson));
  const instant = { ...profile.instant };
  const notes = { ...(profile.heartNotes ?? {}) };
  for (const { w, right } of check.words) {
    if (!taught.has(w) || instant[w] === 'known' || takenOff(profile, w, listedUpTo)) continue;
    if (right) {
      instant[w] = 'known';
      notes[w] = { how: 'tested', day };
    } else {
      instant[w] = 'learning';
      notes[w] = { how: 'again', day };
    }
  }
  if (sampleVouches(check)) {
    const asked = new Set(check.words.map((x) => x.w));
    for (const w of heartWordsUpTo(Math.min(lesson, check.level))) {
      if (asked.has(w) || instant[w] === 'known' || takenOff(profile, w, listedUpTo)) continue;
      instant[w] = 'known';
      notes[w] = { how: 'sampled', day };
    }
  }
  return withNotes({ ...profile, instant }, notes);
}

export function heartAtTesting(profile) {
  const record = (Array.isArray(profile?.placements) ? profile.placements : []).find((p) => p?.first === true && isHeartCheck(p?.heart) && p.heart.words.length > 0);
  if (!record) return null;
  return { right: record.heart.words.filter(( x) => x.right).length, of: record.heart.words.length, day: record.day };
}



export function heartRow(w, profile, states) {
  const status = profile?.instant?.[w];
  const note = status === 'known' ? profile?.heartNotes?.[w] : undefined;
  const how = status === 'known' ? note?.how ?? 'before' : null;
  const state = states?.get(`iw:${w}#read`);
  const hist = Array.isArray(state?.hist) ? state.hist : [];
  const last = hist.at(-1);
  return {
    w,
    status: status === 'known' ? (how === 'tutor' ? 'tutor' : 'known') : status === 'learning' ? 'learning' : 'none',
    tries: hist.length,
    more: hist.length >= HIST_LENGTH,
    lastResult: last ? (last.correct && !last.helped ? 'right' : last.helped ? 'helped' : 'missed') : null,
    lastDay: Number.isFinite(state?.last) ? (state?.last) : null,
    how,
    knownDay: Number.isFinite(note?.day) ? (note?.day) : null,
  };
}
