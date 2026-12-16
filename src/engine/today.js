import { LAST_LESSON, LESSONS } from '../curriculum/lessons.js';
import { atMoveUpCap, MOVE_UP_SCORE } from './auto-advance.js';
import { checkReady } from './check-form.js';
import { weekOf } from './dashboard.js';




export function testedAt(profile) {
  const placements = Array.isArray(profile?.placements) ? profile.placements : [];
  const latest = placements.at(-1);
  if (latest && Number.isFinite(latest.day)) {
    return { kind: 'assessment', lesson: latest.suggested ?? latest.lesson ?? latest.before, day: latest.day };
  }
  const day = Number.isFinite(profile?.baseline?.day) ? profile.baseline.day : null;
  return { kind: 'start', lesson: profile?.startLesson, day };
}

const accuracyOf = (s) => (Number.isFinite(s?.accuracy) ? (s.accuracy) : null);

export function todaySummary({ profile, settings, content, day }) {
  const lesson = settings.taughtUpTo;
  const tested = testedAt(profile);
  const since = tested.day ?? -Infinity;
  const allMoves = Array.isArray(profile?.moves) ? profile.moves : [];
  const moves = allMoves.filter((m) => m.day >= since);
  const grownup = moves.filter((m) => (m).by === 'grownup').length;

  const sessions = (Array.isArray(profile?.sessions) ? profile.sessions : []).filter((s) => Number.isFinite(s?.day));
  const start = weekOf(day);
  const inWeek = sessions.filter((s) => s.day >= start && s.day <= day);
  const weekScores = inWeek.map(accuracyOf).filter((a) => a !== null);
  const scored = [...sessions].sort((a, b) => a.day - b.day).map(accuracyOf).filter((a) => a !== null);

  const open = (Array.isArray(profile?.passes) ? profile.passes : []).filter((r) => r?.closed === null);
  const learning = Object.entries(profile?.instant ?? {}).filter(([, status]) => status === 'learning').map(([word]) => word);
  const following = LESSONS.find((l) => l.n > lesson && l.n <= LAST_LESSON);
  const cap = atMoveUpCap(settings, content ?? {});

  return {
    lesson,
    of: LAST_LESSON,
    concept: LESSONS.find((l) => l.n === lesson)?.concept ?? '',
    share: Math.max(0, Math.min(1, lesson / LAST_LESSON)),
    tested,
    moves: { total: moves.length, game: moves.length - grownup, grownup, last: moves.at(-1) ?? null },
    anySessions: sessions.length > 0,
    week: {
      sessions: inWeek.length,
      minutes: Math.round(inWeek.reduce((n, s) => n + (Number.isFinite(s.minutes) ? s.minutes : 0), 0)),
      passOnly: inWeek.filter((s) => accuracyOf(s) === null).length,
    },
    accuracy: {
      last: scored.at(-1) ?? null,
      week: weekScores.length > 0 ? weekScores.reduce((a, b) => a + b, 0) / weekScores.length : null,
      line: MOVE_UP_SCORE,
    },
    waiting: { passes: open.filter((r) => r.untilRight !== true).length, carried: open.filter((r) => r.untilRight === true).length },
    next: {
      autoMoveUp: settings.autoMoveUp !== false,
      next: cap === null ? following?.n ?? null : null,
      cap,
      checkReady: checkReady(profile, content?.checks, day),
      learning,
    },
  };
}

const MS_PER_DAY = 86400000;
const dateOf = (day) => new Date(day * MS_PER_DAY).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const pct = (share) => `${Math.round(share * 100)}%`;

export function moveLine(m) {
  const way = m.to > m.from ? 'Up' : 'Back';
  const why = (m).by === 'grownup' ? 'set by you' : `${pct( (m).score)} that session`;
  return `${way} to Lesson ${m.to} on ${dateOf(m.day)} (${why})`;
}

export function lessonLines(t) {
  const { tested, moves } = t;
  const now = tested.lesson === t.lesson ? '' : ` → now Lesson ${t.lesson}`;
  const where = tested.kind === 'assessment'
    ? `Tested at Lesson ${tested.lesson} on ${dateOf(tested.day)} (the Assessment)${now}`
    : `Started at Lesson ${tested.lesson}${tested.day === null ? '' : `; Entrance Quest on ${dateOf(tested.day)}`}${now}`;
  const sinceWords = tested.kind === 'assessment' ? 'since testing' : 'since the start';
  const lines = [where];
  if (moves.total === 0) lines.push(`No moves of the lesson ${sinceWords}.`);
  else {
    lines.push(`Moves: ${moves.total} ${sinceWords} (${moves.game} by the game, ${moves.grownup} by you)`);
    lines.push(`Last move: ${moveLine( (moves.last)).replace(/^./, (c) => c.toLowerCase())}`);
  }
  return lines;
}

export function nextLines(t) {
  const { next } = t;
  const lines = [];
  if (!next.autoMoveUp) lines.push(`Move up automatically is off: the lesson stays at Lesson ${t.lesson} until you change it in Settings > Level.`);
  else if (next.cap !== null) lines.push(`Lesson ${next.cap} is the last lesson the game has words for, and your child is there. The game will not move further.`);
  else if (next.next !== null) lines.push(`A good session (${pct(t.accuracy.line)} or better, with at least 10 scored answers) moves your child up to Lesson ${next.next}.`);
  return lines;
}
