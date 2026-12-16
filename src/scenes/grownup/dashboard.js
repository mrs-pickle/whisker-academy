import { h } from '../../core/dom.js';
import { dayNumber } from '../../core/dates.js';
import { createLock } from '../../core/lock.js';
import { shownHeart } from '../../engine/heart-words.js';
import { accuracyBySession, masteredByUnit, minutesByWeek, newWordsRead, pointerOverTime, rereadSpeeds } from '../../engine/dashboard.js';
import { lessonLines, nextLines, todaySummary } from '../../engine/today.js';
import { childWords } from '../../ui/child-words.js';
import { readSaved } from '../../profile/saved.js';
import { barGraph, lineGraph } from '../../ui/graphs.js';
import { cornerFrame } from './gate.js';
import { moveLines } from './progress.js';

const MS_PER_DAY = 86400000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const shortDate = (day) => {
  const d = new Date(day * MS_PER_DAY);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
};

const pct = (v) => `${Math.round(v * 100)}%`;

export const SMALL_GRAPHS = Object.freeze(['minutes', 'accuracy', 'pointer']);

export const EMPTY_LINE = "After your child's first session you'll see the progress here.";

export function dashboardGraphs({ profile, states, content, day, cw = (text) => text }) {
  const weeks = minutesByWeek(profile, day);
  const accuracy = accuracyBySession(profile);
  const units = masteredByUnit(states, content);
  const fresh = newWordsRead(profile, content?.checks ?? {});
  const rereads = rereadSpeeds(profile);
  const pointer = pointerOverTime(profile);
  const anyMinutes = weeks.some((w) => w.full + w.part > 0);
  const graphs = [
    {
      id: 'minutes', title: 'Minutes per week',
      note: cw('Active minutes in each of the last 8 weeks, by the week\'s Sunday. A day your child left part-way is the lighter part of its bar.'),
      legend: ([['graph-a', 'Played to the end'], ['graph-a-light', 'Part-played']]),
      svg: anyMinutes ? barGraph(weeks.map((w) => ({
        label: shortDate(w.week),
        parts: [
          { value: w.full, cls: 'graph-a', tip: `Week of ${shortDate(w.week)}: ${w.full} minutes played to the end` },
          { value: w.part, cls: 'graph-a-light', tip: `Week of ${shortDate(w.week)}: ${w.part} minutes part-played` },
        ],
      })), { title: 'Minutes per week, last 8 weeks' }) : null,
    },
    {
      id: 'accuracy', title: 'Accuracy per session',
      note: cw('The share of answers right in each of the latest sessions. A day your child practiced with nothing to score (only passes or self-checks) shows as a light band: a practice day, not 0.'),
      ...(accuracy.some((a) => a.accuracy === null) ? { legend: ([['graph-practice', 'Practice day, nothing to score']]) } : {}),
      svg: accuracy.some((a) => a.accuracy !== null) ? lineGraph(accuracy.map((a) => ({
        label: shortDate(a.day), value: a.accuracy, tip: `${shortDate(a.day)}: ${a.accuracy === null ? 'a practice day, with nothing to score' : `${pct(a.accuracy)} right`}`,
      })), { max: 1, fmt: pct, title: 'Accuracy per session', nullBand: true }) : null,
    },
    {
      id: 'mastered', title: 'Words mastered, by unit',
      note: cw('Of the words in each unit, how many your child has mastered in practice (the dark part of the bar). Each bar is labelled with its lessons; point at it for the name of its unit.'),
      legend: ([['graph-a', 'Mastered'], ['graph-a-light', 'Not yet']]),
      svg: units.some((u) => u.mastered > 0) ? barGraph(units.map((u) => ({
        label: u.from === u.to ? String(u.from) : `${u.from}–${u.to}`,
        parts: [
          { value: u.mastered, cls: 'graph-a', tip: `${u.name} (lessons ${u.from} to ${u.to}): ${u.mastered} of ${u.words} words mastered` },
          { value: u.words - u.mastered, cls: 'graph-a-light', tip: `${u.name} (lessons ${u.from} to ${u.to}): ${u.words - u.mastered} not yet` },
        ],
      })), { title: 'Words mastered, by unit' }) : null,
    },
    {
      id: 'new-words', title: 'New words read',
      note: cw('Real words read right in the Entrance Quest (the baseline) and each monthly check. Anchor words are the baseline\'s kind of word; new words are ones your child has not practiced.'),
      legend: ([['graph-a', 'Anchor words'], ['graph-b', 'New words']]),
      svg: fresh.length > 0 ? barGraph(fresh.map((c) => ({
        label: c.label,
        parts: [
          { value: c.anchor, cls: 'graph-a', tip: `${c.label} (${shortDate(c.day)}): anchor words ${c.anchor === null ? 'none' : `${pct(c.anchor)} right`}` },
          { value: c.fresh, cls: 'graph-b', tip: `${c.label} (${shortDate(c.day)}): new words ${c.fresh === null ? 'none' : `${pct(c.fresh)} right`}` },
        ],
      })), { max: 1, fmt: pct, grouped: true, title: 'New words read: the baseline and each monthly check' }) : null,
    },
    {
      id: 'rereads', title: 'Reread speed (practiced text)',
      note: cw('Words per minute when your child rereads a story page read before, timed by the grown-up helper. Practiced text reads faster than new text; this is not the check\'s speed.'),
      svg: rereads.length > 0 ? lineGraph(rereads.map((r) => ({ label: shortDate(r.day), value: r.wpm, tip: `${shortDate(r.day)}: ${Math.round(r.wpm)} words a minute, practiced text` })),
        { title: 'Reread speed, practiced text, words per minute' }) : null,
    },
  ];
  if (pointer) {
    const low = Math.max(0, Math.min(...pointer.map((p) => p.lesson)) - 2);
    let high = Math.max(...pointer.map((p) => p.lesson)) + 2;
    if ((high - low) % 2 === 1) high += 1;
    graphs.push({
      id: 'pointer', title: 'Lesson over time',
      note: cw("Your child's lesson, from the day each change was saved."),
      svg: lineGraph(pointer.map((p) => ({ label: shortDate(p.day), value: p.lesson, tip: `${shortDate(p.day)}: lesson ${p.lesson}` })),
        { min: low, max: high, step: true, title: 'Lesson over time' }),
    });
  }
  return graphs;
}

export function mount(el, ctx, params = {}) {
  const body = cornerFrame(el, ctx, params, 'dashboard');
  if (!body) return () => {};
  const cw = childWords(ctx);
  const lock = createLock();
  const go = (name, p) => { lock.run(() => ctx.router.go(name, p)).catch((err) => console.warn(`The corner could not open "${name}"`, err)); };
  const students = typeof ctx.store?.students === 'function' ? ctx.store.students() : [];

  const switcher = h('div', { class: 'gu-row gu-switch', role: 'group', 'aria-label': 'Whose dashboard' });
  if (students.length > 1 && typeof ctx.useStudent === 'function') {
    Promise.all(students.map(async ( { id }) => {
      const name = (await readSaved(ctx.store.base, id)).profile.princessName.trim() || 'Student';
      const current = id === ctx.store.student;
      return h('button', { type: 'button', class: ['gu-button', current && 'gu-primary'], 'aria-pressed': current ? 'true' : 'false', 'data-student': id,
        onClick: () => {
          if (current) return;
          lock.run(async () => { await ctx.useStudent(id); await ctx.router.go('grownup/dashboard', { unlocked: true }); })
            .catch((err) => console.warn('The other student could not be opened', err));
        } }, name);
    })).then((buttons) => { switcher.replaceChildren(h('span', { class: 'gu-switch-label' }, 'Showing:'), ...buttons); })
      .catch((err) => console.error('The students could not be read', err));
  }

  const day = Number.isFinite(ctx.day) ? ctx.day : dayNumber(new Date());
  const t = todaySummary({ profile: ctx.profile, settings: ctx.settings, content: ctx.content, day });

  const allMoves = moveLines(ctx.profile);
  const takeAssessment = () => go('assessment');
  const pendingLesson = ctx.profile?.levelPending === true ? h('section', { class: 'gu-setting gu-today-lesson gu-today-pending', 'data-today': 'lesson' },
    h('p', { class: 'gu-today-big' }, cw("Your child's lesson is not set yet")),
    h('p', { class: 'gu-today-line' }, cw('Your child can play once you choose the lesson taught so far, or after the Assessment (5 to 10 minutes, with you alongside), which finds it for you.')),
    h('div', { class: 'gu-row gu-wrap' },
      h('button', { type: 'button', class: 'gu-button gu-primary gu-take-assessment', onClick: takeAssessment }, 'Do the Assessment (recommended)'),
      h('button', { type: 'button', class: 'gu-button gu-choose-lesson', onClick: () => go('grownup/level', { unlocked: true }) }, cw("Choose your child's lesson")))) : null;
  const neverAssessed = !pendingLesson && !(Array.isArray(ctx.profile?.placements) && ctx.profile.placements.length > 0);
  const suggestion = neverAssessed ? h('section', { class: 'gu-setting gu-today-assess', 'data-today': 'assessment' },
    h('p', { class: 'gu-today-line' }, cw("Your child hasn't taken the Assessment yet. It takes 5 to 10 minutes with you sitting alongside, and suggests the lesson that fits now; you keep the lesson or change it.")),
    h('button', { type: 'button', class: 'gu-button gu-take-assessment', onClick: takeAssessment }, 'Take the Assessment')) : null;
  const lesson = pendingLesson ?? h('section', { class: 'gu-setting gu-today-lesson', 'data-today': 'lesson' },
    h('p', { class: 'gu-today-big' }, `Lesson ${t.lesson} of ${t.of}`),
    t.concept ? h('p', { class: 'gu-today-concept' }, t.concept) : null,
    h('div', { class: 'gu-today-bar', role: 'progressbar', 'aria-label': `Lesson ${t.lesson} of ${t.of}`,
      'aria-valuemin': '1', 'aria-valuemax': String(t.of), 'aria-valuenow': String(t.lesson) },
    h('span', { class: 'gu-today-fill', style: { width: `${Math.round(t.share * 100)}%` } })),
    lessonLines(t).map((line) => h('p', { class: 'gu-today-line' }, cw(line))),
    allMoves.length < 2 ? null : h('details', { class: 'gu-today-moves' },
      h('summary', {}, 'Every move'),
      h('ul', { class: 'gu-list gu-moves' }, allMoves.map((line) => h('li', {}, line)))),
    h('button', { type: 'button', class: 'gu-button gu-change-lesson', onClick: () => go('grownup/level', { unlocked: true }) }, 'Change lesson'));

  const tile = (id, title, ...lines) => h('section', { class: 'gu-tile', 'data-tile': id }, h('h2', { class: 'gu-tile-title' }, title), ...lines);
  const minutes = ( n) => `${n} minute${n === 1 ? '' : 's'}`;
  const sessions = ( n) => `${n} session${n === 1 ? '' : 's'}`;
  const tiles = h('div', { class: 'gu-tiles' },
    tile('week', 'This week',
      h('p', {}, sessions(t.week.sessions)),
      h('p', {}, minutes(t.week.minutes)),
      t.week.passOnly > 0 ? h('p', { class: 'gu-hint' }, cw(`${t.week.passOnly} with nothing to score (only passes or self-checks): still a day your child practiced.`)) : null,
      h('p', { class: 'gu-hint' }, 'Since Sunday.')),
    tile('accuracy', 'Accuracy',
      h('p', {}, `Last session: ${t.accuracy.last === null ? 'nothing to score' : pct(t.accuracy.last)}`),
      h('p', {}, `This week: ${t.accuracy.week === null ? 'nothing to score' : `${pct(t.accuracy.week)} on average`}`),
      h('p', { class: 'gu-hint' }, `Move-up line: ${pct(t.accuracy.line)}.`)),
    tile('waiting', 'Waiting',
      t.waiting.passes + t.waiting.carried === 0 ? h('p', {}, 'Nothing waiting.') : [
        h('p', {}, `${t.waiting.passes} pass${t.waiting.passes === 1 ? '' : 'es'} to retry`),
        h('p', {}, `${t.waiting.carried} item${t.waiting.carried === 1 ? '' : 's'} carried forward, back until right`),
      ],
      h('button', { type: 'button', class: 'gu-button gu-small gu-see-passes', onClick: () => go('grownup/passes', { unlocked: true }) }, 'See the list')));

  const checkMessage = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const next = h('section', { class: 'gu-setting gu-today-next', 'data-today': 'next' },
    h('h2', { class: 'gu-setting-label' }, 'Next step'),
    h('ul', { class: 'gu-list gu-next' },
      nextLines(t).map((line) => h('li', {}, cw(line))),
      t.next.checkReady ? h('li', { class: 'gu-check-ready' },
        h('p', { class: 'gu-note' }, 'Monthly check is ready'),
        h('p', { class: 'gu-hint' }, cw('Your child hears it as "Read to Kitty": about 10 minutes, with you alongside to mark each word. Nothing is lost by waiting.')),
        h('button', { type: 'button', class: 'gu-button gu-primary gu-check-start', onClick: () => {
          if (!ctx.settings?.copilot) {
            checkMessage.textContent = cw('Turn on "A grown-up helper plays along" in More settings first: you mark each word as your child reads.');
            return;
          }
          go('check');
        } }, 'Start'),
        checkMessage) : null,
      t.next.learning.length === 0 ? null : h('li', { class: 'gu-next-heart' },
        `${cw('Heart words being taught:')} ${t.next.learning.map(shownHeart).join(', ')}. `,
        h('button', { type: 'button', class: 'gu-button gu-small', onClick: () => go('grownup/instant', { unlocked: true }) }, 'See them'))));

  const graphs = dashboardGraphs({ profile: ctx.profile, states: ctx.states, content: ctx.content, day, cw });
  const graphBox = (g) => h('section', { class: 'gu-setting gu-graph', 'data-graph': g.id },
    h('h2', { class: 'gu-setting-label' }, g.title),
    h('p', { class: 'gu-help' }, g.note),
    g.svg ? [
      g.legend ? h('p', { class: 'gu-legend' }, g.legend.map(([cls, words]) => h('span', { class: 'gu-legend-item' }, h('span', { class: `gu-legend-swatch ${cls}`, 'aria-hidden': 'true' }), words))) : null,
      svgNode(g.svg),
    ] : h('p', { class: 'gu-empty' }, 'Nothing to show yet.'));
  const small = graphs.filter((g) => SMALL_GRAPHS.includes(g.id));
  const more = graphs.filter((g) => !SMALL_GRAPHS.includes(g.id));

  body.append(
    switcher,
    lesson,
    ...(suggestion ? [suggestion] : []),
    ...(pendingLesson ? [] : t.anySessions ? [
      tiles,
      next,
      h('div', { class: 'gu-today-graphs' }, small.map(graphBox)),
      more.length === 0 ? null : h('details', { class: 'gu-more-graphs' }, h('summary', {}, 'More graphs'), more.map(graphBox)),
    ] : [
      h('p', { class: 'gu-empty gu-today-empty' }, cw(EMPTY_LINE)),
      t.next.checkReady || t.next.learning.length > 0 ? next : null,
    ]).filter((node) => node !== null),
    h('p', { class: 'gu-hint' }, cw("Only grown-ups see this page; nothing on it reaches your child's screen or pages.")));
  return () => {};
}

function svgNode(markup) {
  const parsed = new globalThis.DOMParser().parseFromString(markup, 'image/svg+xml');
  return globalThis.document.importNode(parsed.documentElement, true);
}
