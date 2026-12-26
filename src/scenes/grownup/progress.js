import { h } from '../../core/dom.js';
import { formsLeft } from '../../engine/check-form.js';
import { checkColumns, practiceLine, practiceVsNew } from '../../engine/check-table.js';
import { FROM_ANSWERS } from '../../engine/heart-words.js';
import { familyLine, letterFamilies } from '../../engine/letters.js';
import { summarize } from '../../engine/progress.js';
import { childName, childWords } from '../../ui/child-words.js';
import { isComplete } from '../../profile/profile.js';
import { isTooFast, passageLines, passageTimer, TOO_FAST_NOTE } from '../passage-timer.js';
import { redirectOld } from './gate.js';
import { deviceWords } from '../../core/wording.js';

const DX = deviceWords();


const MS_PER_DAY = 86400000;


export function progressReport(states, profile) {
  const summary = summarize(states, profile);
  const sessions = profile.sessions.filter((s) => Number.isFinite(s.day));
  return {
    weeks: summary.minutesByWeek.map(({ week, minutes }) => {
      const inWeek = sessions.filter((s) => s.day >= week && s.day < week + 7);
      return {
        week,
        sessions: inWeek.length,
        partPlayed: inWeek.filter((s) => !isComplete(s)).length,
        rounds: inWeek.reduce((n, s) => n + (Number.isFinite(s.rounds) ? s.rounds : 0), 0),
        minutes: Math.round(minutes),
      };
    }),
    totalSessions: sessions.length,
    mastered: summary.mastered,
    learning: summary.learning,
    instantKnown: Object.values(profile.instant).filter((status) => status === 'known').length,
    accuracy: summary.accuracyTrend.map((a) => Math.round(a * 100)),
    accuracyDays: summary.accuracyDays,
    baseline: profile.baseline ?? null,
  };
}

export const heartFromAnswers = (profile) => Object.keys(profile?.instant ?? {})
  .filter((w) => profile.instant?.[w] === 'known' && FROM_ANSWERS.includes( (profile.heartNotes?.[w]?.how))).length;

export const weekLabel = (day) => new Date(day * MS_PER_DAY).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export const shortDate = (day) => new Date(day * MS_PER_DAY).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export const moveLines = (profile) => (Array.isArray(profile?.moves) ? [...profile.moves] : []).reverse()
  .map(( m) => (m.by === 'grownup'
    ? `Moved ${m.to > m.from ? 'up' : 'back'} to Lesson ${m.to} on ${weekLabel(m.day)} (set by you)`
    : `Moved up to Lesson ${m.to} on ${weekLabel(m.day)} (${Math.round(m.score * 100)}%)`));

const TIER_NOTES = Object.freeze({
  1: 'short words, like cat or mop',
  2: 'words with a blend, like lamp or stop',
  3: 'longer blends, like stamp or strip',
  4: 'the trickiest words, like drag or trip',
});

export const CHECK_NOTES = Object.freeze([
  "Only the anchor rows trend: anchor words are the same kind as the Entrance Quest's, fresh each month. New-pattern words change with each lesson taught.",
  'School test scores can take a long time to move.',
  'About 1 to 1.5 words per minute per week is good growth at best, and those norms are old.',
  "One month's wobble means little. Forms are similar, not equal.",
]);
export const GAP_NOTE = "A gap between practice and new words means your child may be remembering words rather than sounding them out. It is worth raising with your child's tutor.";
export const PH_NOTE = 'ph is checked with made-up words: no fresh real words exist at this level.';
export const TH_NOTE = 'Either th sound counts on a made-up word.';
export const NO_FORM_NOTE = 'Every monthly check form has been used. A later release adds more.';

const cell = (part) => (part.total > 0 ? `${part.correct} of ${part.total}` : '—');
const passageCellText = (p) => (p.stopped ? 'not timed' : p.wcpm == null ? 'not read' : `${p.wcpm} wcpm, ${p.errors ?? 0} missed`);

function checksSection(ctx, cw) {
  const columns = checkColumns(ctx.profile, ctx.content?.checks);
  if (columns.length === 0) return [];
  const checks = columns.filter((c) => c.kind === 'check');
  const head = h('tr', {}, h('th', {}, ''), columns.map((c) => h('th', {}, c.kind === 'baseline' ? 'Baseline' : `Check ${ (c.index) + 1}`, h('br', {}), h('span', { class: 'gu-check-date' }, shortDate(c.day)))));
  const row = (label, value) => h('tr', {}, h('th', {}, label), columns.map((c) => h('td', {}, value(c))));
  const reached47 = checks.some((c) => (c.taughtUpTo ?? 0) >= 47);
  const reached50 = checks.some((c) => (c.taughtUpTo ?? 0) >= 50);
  const practice = practiceVsNew(ctx.profile, ctx.content ?? {}, ctx.states);
  const none = formsLeft(ctx.content?.checks, ctx.profile.checks ?? []).length === 0 && (ctx.content?.checks?.forms ?? []).length > 0;
  return [
    h('h3', { class: 'gu-subtitle' }, 'Monthly checks'),
    checks.length === 0 ? h('p', { class: 'gu-empty' }, cw('No monthly check yet. One is ready 28 days after the starting check (the Entrance Quest or the Assessment).')) : null,
    h('table', { class: 'gu-table gu-check-table' },
      h('thead', {}, head),
      h('tbody', {},
        row('Real words, anchor', (c) => cell(c.real.anchor)),
        row('Real words, new', (c) => (c.kind === 'baseline' ? '—' : cell(c.real.new))),
        row('Made-up words, anchor', (c) => cell(c.nonsense.anchor)),
        row('Made-up words, new', (c) => (c.kind === 'baseline' ? '—' : cell(c.nonsense.new))),
        reached47 ? h('tr', { class: 'gu-check-note-row' }, h('td', { colspan: String(columns.length + 1) }, h('span', { class: 'gu-hint' }, TH_NOTE))) : null,
        row('Spelled, anchor', (c) => cell(c.spelled.anchor)),
        row('Spelled, new', (c) => (c.kind === 'baseline' ? '—' : cell(c.spelled.new))),
        row('Passage', (c) => passageCellText(c.passage)),
      )),
    h('p', { class: 'gu-hint' }, 'A passage marked "not timed" was stopped before the end. That is not a low score.'),
    ...practice.map((p) => h('p', { class: 'gu-check-practice' }, practiceLine(p))),
    practice.length > 0 ? h('p', { class: 'gu-hint' }, cw(GAP_NOTE)) : null,
    reached50 ? h('p', { class: 'gu-hint' }, PH_NOTE) : null,
    h('details', { class: 'gu-more-about' }, h('summary', {}, 'More about this'), CHECK_NOTES.map((text) => h('p', { class: 'gu-hint' }, text))),
    none ? h('p', { class: 'gu-note' }, NO_FORM_NOTE) : null,
  ].filter((node) => node !== null);
}

const outOf = (part) => (part && part.total > 0 ? `${part.correct} of ${part.total}` : 'not checked');

export function practiceTable(ctx) {
  const cw = childWords(ctx);
  const r = progressReport(ctx.states ?? new Map(), ctx.profile);
  if (r.weeks.length === 0) return [];
  return [
    h('h3', { class: 'gu-subtitle' }, 'Practice by week'),
    h('table', { class: 'gu-table gu-practice-table' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Week of'), h('th', {}, 'Sessions'), h('th', {}, 'Rounds'), h('th', {}, 'Active minutes'))),
      h('tbody', {}, r.weeks.map((w) => h('tr', {}, h('td', {}, weekLabel(w.week)),
        h('td', {}, w.partPlayed > 0 ? `${w.sessions} (${w.partPlayed} part-played)` : w.sessions), h('td', {}, w.rounds), h('td', {}, w.minutes))))),
    !r.weeks.some((w) => w.partPlayed > 0) ? null : h('p', { class: 'gu-hint' }, cw('A part-played session was left before the end. Its rounds and minutes count.')),
  ].filter((node) => node !== null);
}

export function checksBlock(ctx) {
  const cw = childWords(ctx);
  const b = ctx.profile.baseline ?? null;
  const passage = ctx.content?.entrance?.passage;
  const passageCell = h('td', { class: 'gu-passage-cell' });
  const retime = h('div', { class: 'gu-retime', role: 'group', 'aria-label': cw("Time your child's reading again"), hidden: true });
  const retimeMessage = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const retimeNote = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const drawPassage = () => {
    const timing = ctx.profile.baseline?.passage;
    const flagged = isTooFast(timing?.wcpm);
    passageCell.replaceChildren(
      timing?.wcpm == null ? 'not read' : `${timing.wcpm} words correct per minute, ${timing.errors ?? 0} missed`,
      ...(flagged ? [h('p', { class: 'gu-hint' }, TOO_FAST_NOTE)] : []),
      ...(flagged && passage?.text ? [h('button', { type: 'button', class: 'gu-button', onClick: () => startRetime() }, 'Time it again')] : []));
  };
  const startRetime = () => {
    retimeMessage.textContent = '';
    retimeNote.textContent = '';
    retime.replaceChildren(
      h('div', { class: 'gu-retime-head' },
        h('button', { type: 'button', class: 'gu-button gu-small', 'data-back': 'close', onClick: () => { retime.hidden = true; } }, 'Cancel'),
        h('p', { class: 'gu-hint' }, cw('Have your child read the story aloud again, and time it here. The new timing replaces the old one.'))),
      h('div', { class: 'gu-retime-page passage-page', lang: 'en' }, passageLines(passage.text).map((line) => h('p', { class: 'story-line' }, line))),
      passageTimer({ wordCount: passage.wordCount, title: cw("Time your child's reading"), finishLabel: 'Save this timing', name: childName(ctx.profile), onFinish: ({ wcpm, errors }) => {
        if (wcpm === null) { retimeNote.textContent = 'That was too short to time.'; return; }
        const detail = ctx.profile.baselineDetail;
        ctx.profile = { ...ctx.profile, baseline: { ...ctx.profile.baseline, passage: { wcpm, errors } },
          ...(detail?.passage ? { baselineDetail: { ...detail, passage: { ...detail.passage, wcpm, errors } } } : {}) };
        retime.hidden = true;
        drawPassage();
        ctx.save().then(
          () => { retimeMessage.textContent = `Saved: ${wcpm} words correct per minute.`; },
          ( err) => { console.error('The new timing could not be saved', err); retimeMessage.textContent = DX("Saving didn't work in this browser window."); });
      } }),
      retimeNote);
    retime.hidden = false;
  };
  drawPassage();

  const placements = Array.isArray(ctx.profile.placements) ? ctx.profile.placements : [];
  const nodes = [
    b ? h('h3', { class: 'gu-subtitle' }, placements.length > 0 ? 'The first check' : 'The first check (Entrance Quest)') : null,
    b ? h('table', { class: 'gu-table gu-baseline' }, h('tbody', {},
      h('tr', {}, h('th', {}, 'Played on'), h('td', {}, Number.isFinite(b.day) ? weekLabel(b.day) : '')),
      h('tr', {}, h('th', {}, 'Real words read'), h('td', {}, outOf(b.real))),
      h('tr', {}, h('th', {}, 'Made-up words read'), h('td', {}, outOf(b.nonsense))),
      h('tr', {}, h('th', {}, 'Dictated words spelled'), h('td', {}, `${outOf(b.dictation)}${b.dictation?.tier ? ` (spelling starts with ${TIER_NOTES[ (b.dictation.tier)] ?? 'the easiest words'})` : ''}`)),
      h('tr', {}, h('th', {}, 'Passage'), passageCell))) : null,
    b ? retimeMessage : null,
    ...checksSection(ctx, cw),
  ].filter((node) => node !== null);
  return { nodes: (nodes), overlay: b ? retime : null };
}

export function mount(el, ctx, params = {}) {
  return redirectOld('progress', ctx, params);
}
