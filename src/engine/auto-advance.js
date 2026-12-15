import { CHOOSABLE_LESSONS, LAST_LESSON, LESSONS } from '../curriculum/lessons.js';
import { MOVES_KEPT, POINTER_KEPT, withPointerLog, withTaughtLessons } from '../profile/profile.js';
import { withMissesCarried } from './passes.js';
import { eligibleChains, eligibleWords, rWordAllowed } from './session-builder.js';


export const MOVE_UP_SCORE = 0.85;
export const MOVE_UP_MIN_ANSWERS = 10;

export const lastTeachableLesson = (content) => Math.min(LAST_LESSON, Math.max(0, ...(content?.words ?? []).map((w) => w?.lesson).filter(Number.isFinite)));

const passCount = (passed) => (Array.isArray(passed) ? new Set(passed).size : Number.isInteger(passed) && (passed) > 0 ? (passed) : 0);

export const moveUpScore = ({ answered, right, passed }) => {
  const out = answered + passCount(passed);
  return out > 0 ? right / out : 0;
};

export function lessonPractised(content, settings, profile, states, day) {
  const n = settings.taughtUpTo;
  if (!Array.isArray(content?.words)) return true;
  const spellTier = Number.isInteger(profile?.spellTier) ? profile.spellTier : 1;
  const her = { ...profile, spellTier };
  const read = eligibleWords(content, settings, her, 'read').filter((w) => w.lesson === n && rWordAllowed(her, w.tier));
  const ids = new Set([
    ...read.map((w) => `w:${w.w}`),
    ...eligibleWords(content, settings, her, 'spell').filter((w) => w.lesson === n).map((w) => `w:${w.w}`),
    ...(Array.isArray(content.chains) ? eligibleChains(content, settings, her).filter((ch) => ch.lesson === n).map((ch) => `ch:${ch.id}`) : []),
    ...(LESSONS.find((l) => l.n === n)?.heartWords ?? []).filter((w) => her.instant?.[w] === 'learning' || her.instant?.[w] === 'known').map((w) => `iw:${w}`),
  ]);
  if (ids.size === 0) return true;
  for (const [key, state] of states) {
    const met = state?.last === day || (Array.isArray(state?.days) && state.days.length > 0);
    if (met && ids.has(key.slice(0, key.lastIndexOf('#')))) return true;
  }
  return false;
}

export function moveUpCheck(score, settings, content, practised = true) {
  const { answered } = score;
  if (settings.autoMoveUp === false) return { hold: 'off' };
  if (!Number.isInteger(answered) || answered < MOVE_UP_MIN_ANSWERS) return { hold: 'few' };
  if (!(moveUpScore(score) >= MOVE_UP_SCORE - 1e-9)) return { hold: 'score' };
  const top = lastTeachableLesson(content);
  const next = CHOOSABLE_LESSONS.find((lesson) => lesson.n > settings.taughtUpTo);
  if (!next || next.n > top) return { hold: 'top' };
  if (!practised) return { hold: 'lesson' };
  return { to: next.n };
}

export function withGameTaughtLesson(profile, taughtUpTo) {
  const seededTo = profile.heartSeededTo ?? profile.startLesson;
  const instant = { ...profile.instant };
  for (const lesson of LESSONS) {
    if (lesson.n <= seededTo || lesson.n > taughtUpTo) continue;
    for (const word of lesson.heartWords) if (!Object.hasOwn(instant, word)) instant[word] = 'learning';
  }
  return withTaughtLessons({ ...profile, instant }, taughtUpTo);
}

export function withLearnedHeartWords(profile, states) {
  const taught = new Set((Array.isArray(profile.moves) ? profile.moves : []).flatMap((m) => m.learning));
  const learned = [...taught].filter((w) => profile.instant?.[w] === 'learning' && states.get(`iw:${w}#read`)?.mastered === true);
  if (learned.length === 0) return profile;
  return { ...profile, instant: { ...profile.instant, ...Object.fromEntries(learned.map((w) => [w, 'known'])) } };
}

export function withMoveUp(profile, settings, score, content, states, day) {
  const learned = withLearnedHeartWords(profile, states);
  const check = moveUpCheck(score, settings, content, lessonPractised(content, settings, learned, states, day));
  if (!('to' in check)) return { profile: learned, settings, move: null };
  const { to } = check;
  const taught = withGameTaughtLesson(learned, to);
  const learning = Object.keys(taught.instant).filter((w) => !Object.hasOwn(learned.instant, w) && taught.instant[w] === 'learning');
  const passed = Array.isArray(score.passed) ? score.passed : [];
  const carried = withMissesCarried(taught, Array.isArray(score.missed) ? score.missed : [], day, passed);
  const move = { day, from: settings.taughtUpTo, to, score: moveUpScore(score), answered: score.answered, learning };
  const moves = [...(Array.isArray(carried.moves) ? carried.moves : []), move].slice(-MOVES_KEPT);
  const logged = withPointerLog(carried, settings.taughtUpTo, day);
  const pointerLog = [...(logged.pointerLog ?? []), { day, lesson: to }].slice(-POINTER_KEPT);
  return { profile: { ...logged, moves, pointerLog }, settings: { ...settings, taughtUpTo: to }, move };
}

export function atMoveUpCap(settings, content) {
  const top = lastTeachableLesson(content);
  return settings.autoMoveUp !== false && top > 0 && settings.taughtUpTo >= top ? top : null;
}
