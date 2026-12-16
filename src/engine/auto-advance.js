import { CHOOSABLE_LESSONS, LAST_LESSON, LESSONS } from '../curriculum/lessons.js';
import { MOVES_KEPT, POINTER_KEPT, withPointerLog, withTaughtLessons } from '../profile/profile.js';
import { withLearnedHeartWords } from './heart-words.js';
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

export const withGameTaughtLesson = (profile, taughtUpTo) => withTaughtLessons(profile, taughtUpTo);

export { withLearnedHeartWords };

export function withMoveUp(profile, settings, score, content, states, day) {
  const learned = withLearnedHeartWords(profile, states, day);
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

export function withGrownupMove(profile, settings, to, day) {
  const from = settings.taughtUpTo;
  if (!Number.isInteger(to) || to === from) return { profile, settings, move: null };
  const taught = withGameTaughtLesson(profile, to);
  const learning = Object.keys(taught.instant).filter((w) => !Object.hasOwn(profile.instant, w) && taught.instant[w] === 'learning');
  const move = { day, from, to, by: 'grownup', learning };
  const moves = [...(Array.isArray(taught.moves) ? taught.moves : []), move].slice(-MOVES_KEPT);
  const logged = withPointerLog(taught, from, day);
  const pointerLog = [...(logged.pointerLog ?? []), { day, lesson: to }].slice(-POINTER_KEPT);
  return { profile: { ...logged, moves, pointerLog }, settings: { ...settings, taughtUpTo: to }, move };
}

export function withFirstLevel(profile, settings, to, day) {
  if (!Number.isInteger(to) || to < 1 || to > LAST_LESSON) return { profile, settings, move: null };
  const { levelPending, ...rest } = (profile);
  const taught = withTaughtLessons({ ...rest, startLesson: to }, to);
  const pointerLog = Number.isFinite(day) ? [{ day, lesson: to }] : taught.pointerLog;
  return { profile: { ...taught, ...(pointerLog ? { pointerLog } : {}) }, settings: { ...settings, taughtUpTo: to }, move: null };
}

export function atMoveUpCap(settings, content) {
  const top = lastTeachableLesson(content);
  return settings.autoMoveUp !== false && top > 0 && settings.taughtUpTo >= top ? top : null;
}
