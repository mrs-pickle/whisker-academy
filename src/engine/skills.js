import { assessmentRecords } from './assessment-report.js';
import { checkColumns } from './check-table.js';
import { FROM_ANSWERS, heartAtTesting, isHeartCheck, shownHeart } from './heart-words.js';
import { LETTER_SECURE_BOX } from './session-builder.js';


export const SKILLS = Object.freeze([
  ['sounds', 'Sounds'],
  ['real', 'Reading real words'],
  ['made-up', 'Reading made-up words'],
  ['heart', 'Heart words'],
  ['spelling', 'Spelling'],
  ['letters', 'Letter writing'],
  ['story', 'Story reading'],
].map((entry) => Object.freeze(entry)));

export const TROUBLE_DAYS = 28;
export const TROUBLE_MAX = 5;
export const TREND_DAYS = 14;
export const TREND_MIN = 5;
export const TREND_STEP = 10;
export const TROUBLE_SHARE = 0.25;

const KEYS = Object.freeze({
  sounds: /^g:(.+)#(?:see|hear)$/,
  real: /^w:(.+)#read$/,
  'made-up': /^n:(.+)#read$/,
  heart: /^iw:(.+)#read$/,
  spelling: /^w:(.+)#spell$/,
  letters: /^lf:(.+)#paper$/,
  story: /^s:(.+)#read$/,
});

const DETAIL = Object.freeze({ sounds: 'deck', letters: 'letters', heart: 'instant' });

const isMiss = (a) => a.correct !== true || a.helped === true;
const pct = (n, of) => Math.round((n / of) * 100);
const scoreText = (s) => `${s.correct} of ${s.total}`;



export const TREND_WORDS = Object.freeze({ up: 'Going up', down: 'Going down', steady: 'Steady', recent: 'New', none: 'Not enough yet' });


function statesOf(states, pattern) {
  const out = [];
  for (const [key, state] of states ?? new Map()) {
    const m = pattern.exec(key);
    if (m) out.push([m[1], state]);
  }
  return out;
}

function playLists(list) {
  const mastered = new Set();
  const answered = new Set();
  for (const [name, s] of list) {
    if (s.mastered) mastered.add(name);
    if (s.last !== null && s.last !== undefined) answered.add(name);
  }
  const sort = ( set) => [...set].sort((a, b) => a.localeCompare(b));
  return { mastered: sort(mastered), practising: sort([...answered].filter((n) => !mastered.has(n))) };
}

export function troubleSpots(list, day) {
  const from = day - TROUBLE_DAYS + 1;
  const by = new Map();
  for (const [name, s] of list) {
    const recent = (s.hist ?? []).filter((a) => Number.isFinite(a.day) && a.day >= from && a.day <= day);
    if (recent.length === 0) continue;
    const t = by.get(name) ?? { misses: 0, tries: 0, lastMiss: false };
    t.tries += recent.length;
    t.misses += recent.filter(isMiss).length;
    t.lastMiss = t.lastMiss || isMiss( (recent.at(-1)));
    by.set(name, t);
  }
  return [...by].filter(([, t]) => (t.misses >= 2 && t.misses / t.tries >= TROUBLE_SHARE) || (t.misses >= 1 && t.lastMiss))
    .sort(([a, x], [b, y]) => y.misses / y.tries - x.misses / x.tries || y.misses - x.misses || a.localeCompare(b))
    .slice(0, TROUBLE_MAX).map(([item, t]) => ({ item, misses: t.misses, tries: t.tries }));
}

export function playTrend(list, day) {
  const half = ( to) => {
    const from = to - TREND_DAYS + 1;
    let right = 0;
    let all = 0;
    for (const [, s] of list) {
      for (const a of s.hist ?? []) {
        if (!Number.isFinite(a.day) || a.day < from || a.day > to) continue;
        all++;
        if (!isMiss(a)) right++;
      }
    }
    return all >= TREND_MIN ? pct(right, all) : null;
  };
  const now = half(day);
  const before = half(day - TREND_DAYS);
  if (now === null) return { kind: 'none', text: 'Not enough practice in the last 2 weeks to show a trend.' };
  if (before === null) return { kind: 'recent', text: `${now}% right in the last 2 weeks.`, now };
  if (now - before >= TREND_STEP) return { kind: 'up', text: `Up: ${now}% right in the last 2 weeks, from ${before}% the 2 weeks before.`, now, before };
  if (before - now >= TREND_STEP) return { kind: 'down', text: `Down: ${now}% right in the last 2 weeks, from ${before}% the 2 weeks before.`, now, before };
  return { kind: 'steady', text: `Steady: ${now}% right in the last 2 weeks (${before}% the 2 weeks before).`, now, before };
}

function rereadTrend(profile) {
  const rereads = (Array.isArray(profile?.rereads) ? profile.rereads : []).filter((r) => Number.isFinite(r?.wpm));
  if (rereads.length === 0) return { kind: 'none', text: 'No timed rereads yet.' };
  const last = rereads.at(-1);
  if (rereads.length === 1) return { kind: 'recent', text: `One timed reread: ${last.wpm} words a minute.`, now: last.wpm };
  const first = rereads[0];
  const step = Math.max(1, Math.round(first.wpm * (TREND_STEP / 100)));
  const kind = last.wpm - first.wpm >= step ? 'up' : first.wpm - last.wpm >= step ? 'down' : 'steady';
  const word = { up: 'Up', down: 'Down', steady: 'Steady' }[kind];
  return { kind, text: `${word}: timed rereads went from ${first.wpm} to ${last.wpm} words a minute (practised text, not always the same scene).`, now: last.wpm, before: first.wpm };
}

function checksBySkill(profile, content) {
  const columns = checkColumns(profile ?? {}, content?.checks);
  const records = assessmentRecords(profile, content);
  const base = columns.find((c) => c.kind === 'baseline');
  const firstRecord = records[0]?.first ? records[0] : undefined;
  const laterRecord = records.length > 0 && records.at(-1) !== firstRecord ? records.at(-1) : undefined;
  const lastCheck = columns.filter((c) => c.kind === 'check').at(-1);
  const useRecord = laterRecord && (!lastCheck || laterRecord.day >= lastCheck.day);
  const at = (s, day, what) => (s && s.total > 0 && Number.isFinite(day) ? { text: `${scoreText(s)} ${what}`, day: (day) } : null);
  const fromCheck = (split, day, what) => (split.anchor.total > 0 ? at(split.anchor, day, `${what} (anchor words)`)
    : at({ correct: split.anchor.correct + split.new.correct, total: split.anchor.total + split.new.total }, day, what));
  const reading = (kind, what) => ({
    baseline: base ? at(base[kind].anchor, base.day, what) : at(firstRecord?.[kind], firstRecord?.day, what),
    latest: useRecord ? at(laterRecord?.[kind], laterRecord?.day, what) : lastCheck ? fromCheck(lastCheck[kind], lastCheck.day, what) : null,
  });
  const sounds = (r) => {
    const items = (r?.items ?? []).filter(( i) => i.type === 'sound');
    return items.length > 0 ? { correct: items.filter(( i) => i.correct).length, total: items.length } : undefined;
  };
  const passage = (p, day) => (p && Number.isFinite(p.wcpm) && Number.isFinite(day) ? { text: `${p.wcpm} words correct a minute on the check passage`, day: (day) } : null);
  const heartChecks = (Array.isArray(profile?.placements) ? profile.placements : []).filter(( p) => isHeartCheck(p?.heart) && p.heart.words.length > 0);
  const firstHeart = heartAtTesting(profile ?? {});
  const lastHeart = heartChecks.length > 0 && heartChecks.at(-1).first !== true ? heartChecks.at(-1) : null;
  return {
    sounds: { baseline: at(sounds(firstRecord), firstRecord?.day, 'sound cards'), latest: laterRecord ? at(sounds(laterRecord), laterRecord.day, 'sound cards') : null },
    real: reading('real', 'real words read'),
    'made-up': reading('nonsense', 'made-up words read'),
    heart: {
      baseline: firstHeart ? { text: `${firstHeart.right} of ${firstHeart.of} heart words read`, day: firstHeart.day } : null,
      latest: lastHeart ? { text: `${lastHeart.heart.words.filter(( x) => x.right).length} of ${lastHeart.heart.words.length} heart words read (words not yet known)`, day: lastHeart.day } : null,
    },
    spelling: {
      baseline: base ? at(base.spelled.anchor, base.day, 'dictated words spelled') : at(firstRecord?.dictationScore, firstRecord?.day, 'dictated words spelled'),
      latest: useRecord ? at(laterRecord?.dictationScore, laterRecord?.day, 'dictated words spelled')
        : lastCheck ? fromCheck(lastCheck.spelled, lastCheck.day, 'dictated words spelled') : null,
    },
    letters: { baseline: null, latest: null },
    story: {
      baseline: base ? passage(base.passage, base.day) : passage(firstRecord?.passage, firstRecord?.day),
      latest: useRecord ? passage(laterRecord?.passage, laterRecord?.day) : lastCheck && !lastCheck.passage.stopped ? passage(lastCheck.passage, lastCheck.day) : null,
    },
  };
}

export function skillRows({ profile, states, content, day }) {
  const checks = checksBySkill(profile, content);
  return SKILLS.map(([id, name]) => {
    const list = statesOf(states, KEYS[ (id)]);
    let { mastered, practising } = playLists(list);
    let yourMark = null;
    let playText = null;
    const notes = [];
    if (id === 'sounds') {
      const deck = Array.isArray(profile?.deck) ? profile.deck : [];
      const knows = deck.filter(( c) => c?.status === 'mastered').length;
      yourMark = `${knows} of ${deck.length} sound cards marked "Knows it".`;
    }
    if (id === 'heart') {
      const instant = profile?.instant ?? {};
      const notesOf = profile?.heartNotes ?? {};
      const known = Object.keys(instant).filter((w) => instant[w] === 'known');
      const howOf = ( w) => notesOf[w]?.how ?? 'before';
      mastered = known.filter((w) => FROM_ANSWERS.includes(howOf(w))).sort((a, b) => a.localeCompare(b));
      const learning = Object.keys(instant).filter((w) => instant[w] === 'learning').sort((a, b) => a.localeCompare(b));
      const answered = new Set(list.filter(([, st]) => st.last !== null && st.last !== undefined).map(([n]) => n));
      practising = learning.filter((w) => answered.has(w));
      const waiting = learning.length - practising.length;
      const tutor = known.filter((w) => howOf(w) === 'tutor').length;
      const before = known.filter((w) => howOf(w) === 'before').length;
      const sampled = known.filter((w) => howOf(w) === 'sampled').length;
      yourMark = `${tutor} marked known by the tutor.`;
      if (waiting > 0) notes.push(`${waiting} on her list not practised yet: the word charm teaches them, one or two a session.`);
      if (sampled > 0) notes.push(`${sampled} known from the Assessment without being asked (she read nearly all of its heart words right).`);
      if (before > 0) notes.push(`${before} known before this update (marked by hand, not tested).`);
    }
    if (id === 'letters') {
      const secure = new Set(list.filter(([, s]) => (s.box ?? 0) >= LETTER_SECURE_BOX).map(([n]) => n));
      mastered = [...secure].sort((a, b) => a.localeCompare(b));
      practising = list.filter(([n, s]) => !secure.has(n) && s.last !== null && s.last !== undefined).map(([n]) => n).sort((a, b) => a.localeCompare(b));
      const fine = Object.values(profile?.letters ?? {}).filter((v) => v === 'fine').length;
      yourMark = `${fine} letters marked "Fine".`;
    }
    if (id === 'spelling' && Number.isInteger(profile?.spellTier)) notes.push(`Spelling tier ${profile.spellTier} of 4.`);
    if (id === 'story') {
      notes.push('Sentences count only when a grown-up was beside her to judge them.');
      const readStories = (Array.isArray(profile?.rereads) && profile.rereads.length > 0) || (Array.isArray(profile?.sessions) && profile.sessions.length > 0);
      if (readStories) playText = 'Stories read; no sentence judged yet (a grown-up beside her judges them).';
    }
    const show = id === 'heart' ? shownHeart : ( x) => x;
    return {
      id, name, mastered: mastered.map(show), practising: practising.map(show),
      trouble: id === 'story' ? [] : troubleSpots(list, day).map((t) => ({ ...t, item: show(t.item) })),
      yourMark,
      baseline: checks[id].baseline,
      latest: checks[id].latest,
      trend: id === 'story' ? rereadTrend(profile) : playTrend(list, day),
      detail: DETAIL[ (id)] ?? null,
      notes,
      playText,
    };
  });
}

export const ITEM_WORDS = Object.freeze({
  sounds: ['sound', 'sounds'], real: ['word', 'words'], 'made-up': ['word', 'words'], heart: ['word', 'words'],
  spelling: ['word', 'words'], letters: ['letter', 'letters'], story: ['sentence', 'sentences'],
});

export function playLine(row) {
  if (row.mastered.length === 0 && row.practising.length === 0) return row.playText ?? 'Not practised yet.';
  const [one, many] = ITEM_WORDS[ (row.id)] ?? ['item', 'items'];
  return `${row.mastered.length} ${row.mastered.length === 1 ? one : many} mastered, ${row.practising.length} practising`;
}

export const troubleLine = (row) => (row.trouble.length === 0 ? 'None' : row.trouble.map((t) => `${t.item} (${t.misses} of ${t.tries} missed)`).join(', '));
