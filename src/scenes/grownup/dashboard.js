import { h } from '../../core/dom.js';
import { dayNumber } from '../../core/dates.js';
import { createLock } from '../../core/lock.js';
import { accuracyBySession, masteredByUnit, minutesByWeek, newWordsRead, pointerOverTime, rereadSpeeds } from '../../engine/dashboard.js';
import { heroOf } from '../../profile/hero.js';
import { childWords } from '../../ui/child-words.js';
import { barGraph, lineGraph } from '../../ui/graphs.js';
import { cornerFrame } from './gate.js';
import { inOrder, passLabel, passStatus } from './passes.js';
import { practiceTable } from './progress.js';
import { backupAgeLine, BACKUP_NUDGE_DAYS, LIST_MAX, readLastBackup, STATUS_WORDS, summary, weekLine } from './summary.js';
import { TIPS } from './tips.js';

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
  const day = Number.isFinite(ctx.day) ? ctx.day : dayNumber(new Date());
  const s = summary({ profile: ctx.profile, settings: ctx.settings, states: ctx.states, content: ctx.content, day });

  const nudge = h('div', { class: 'gu-nudge', hidden: true, 'data-today': 'backup' });
  readLastBackup(ctx).then((last) => {
    const age = last !== null ? day - last : s.backupAgeDays;
    if (age === null || age < BACKUP_NUDGE_DAYS || !s.anySessions) return;
    nudge.replaceChildren(h('span', {}, backupAgeLine(age)),
      h('button', { type: 'button', class: 'gu-button gu-small', onClick: () => go('grownup/backup', { unlocked: true }) }, 'Back up now'));
    nudge.hidden = false;
  }).catch(() => {});

  const neverAssessed = !(Array.isArray(ctx.profile?.placements) && ctx.profile.placements.length > 0);
  const lessonCard = s.pending
    ? h('section', { class: 'gu-card-section gu-today-lesson gu-today-pending', 'data-today': 'lesson' },
      h('p', { class: 'gu-today-big' }, cw("Your child's lesson isn't set yet.")),
      h('div', { class: 'gu-row gu-wrap' },
        h('button', { type: 'button', class: 'gu-button gu-primary gu-take-assessment', onClick: () => go('assessment', { unlocked: true }) }, 'Do the Assessment'),
        h('button', { type: 'button', class: 'gu-link gu-choose-lesson', onClick: () => go('grownup/level', { unlocked: true }) }, 'Choose a lesson')))
    : h('section', { class: 'gu-card-section gu-today-lesson', 'data-today': 'lesson' },
      h('p', { class: 'gu-today-big' }, `Lesson ${s.lesson} of ${s.of}`),
      h('div', { class: 'gu-lesson-bar', role: 'img', 'aria-label': `Lesson ${s.lesson} of ${s.of}` },
        h('div', { class: 'gu-lesson-bar-fill', style: `width: ${Math.round((100 * s.lesson) / s.of)}%` })),
      h('p', { class: 'gu-today-concept' }, s.plainName),
      s.next ? h('p', { class: 'gu-today-line gu-today-status' }, cw(s.next)) : null,
      neverAssessed ? h('p', { class: 'gu-today-line gu-today-assess', 'data-today': 'assessment' }, cw("Your child hasn't taken the Assessment yet. "),
        h('button', { type: 'button', class: 'gu-link gu-take-assessment', onClick: () => go('grownup/level', { unlocked: true }) }, 'Do the Assessment ›')) : null,
      s.checkReady ? h('p', { class: 'gu-today-line' }, h('button', { type: 'button', class: 'gu-link gu-check-link', onClick: () => go('grownup/level', { unlocked: true }) }, 'Start the monthly check ›')) : null,
      h('button', { type: 'button', class: 'gu-link gu-change-lesson', onClick: () => go('grownup/level', { unlocked: true }) }, 'Change lesson ›'));

  const week = h('p', { class: 'gu-week-line', 'data-today': 'week' }, h('strong', {}, 'This week: '), s.anySessions ? weekLine(s.week) : cw(EMPTY_LINE));

  const help = s.needsHelp.length === 0 ? null : h('p', { class: 'gu-needs-help', 'data-today': 'help' },
    h('strong', {}, 'Needs a little help: '), h('span', { lang: 'en' }, s.needsHelp.join(' · ')));

  const detailOf = { sounds: ['grownup/deck', {}], heart: ['grownup/instant', {}], letters: ['grownup/letters', {}] };
  const skills = h('ul', { class: 'gu-skill-rows', 'data-today': 'skills' }, s.skills.map((k) => {
    const [route, extra] = (detailOf)[k.id] ?? ['grownup/skill', { skill: k.id }];
    return h('li', {}, h('button', { type: 'button', class: 'gu-skill-row', 'data-skill': k.id, onClick: () => go(route, { unlocked: true, ...extra }) },
      h('span', { class: 'gu-skill-name' }, k.name),
      h('span', { class: 'gu-skill-status', 'data-status': k.status ?? '' }, k.status ? STATUS_WORDS[k.status] : ''),
      h('span', { class: 'gu-skill-count' }, k.count),
      h('span', { class: 'gu-skill-go', 'aria-hidden': 'true' }, '›')));
  }));

  const tip = TIPS[Math.floor(day / 7) % TIPS.length];
  const tipLine = h('p', { class: 'gu-today-tip', 'data-today': 'tip' }, h('strong', {}, 'Try this at home: '), cw(firstSentence(tip)));

  const passes = inOrder(Array.isArray(ctx.profile?.passes) ? ctx.profile.passes : []);
  const open = passes.filter((r) => r.closed === null);
  const hero = heroOf(ctx.profile);
  const passFold = h('details', { class: 'gu-fold gu-passes', 'data-today': 'passes', ...(params.open === 'passes' ? { open: true } : {}) },
    h('summary', {}, `Words to try again (${open.length})`),
    passes.length === 0 ? h('p', { class: 'gu-empty' }, 'Nothing to try again.') : passTable(passes, ctx.content, hero));

  const graphs = dashboardGraphs({ profile: ctx.profile, states: ctx.states ?? new Map(), content: ctx.content, day, cw });
  const graphFigure = (g) => h('figure', { class: 'gu-graph', 'data-graph': g.id },
    h('h3', { class: 'gu-subtitle' }, g.title),
    g.svg ? svgNode(g.svg) : h('p', { class: 'gu-empty' }, 'Nothing to show yet.'),
    g.svg && g.legend ? h('p', { class: 'gu-legend' }, g.legend.map(([cls, words]) => h('span', { class: 'gu-legend-item' }, h('span', { class: `gu-legend-swatch ${cls}`, 'aria-hidden': 'true' }), words))) : null,
    h('figcaption', { class: 'gu-hint' }, cw(GRAPH_CAPTIONS[g.id] ?? '')));
  const main = graphs.filter((g) => TODAY_GRAPHS.includes(g.id));
  const more = graphs.filter((g) => !TODAY_GRAPHS.includes(g.id));
  const graphFold = h('details', { class: 'gu-fold gu-graphs', 'data-today': 'graphs' },
    h('summary', {}, 'Graphs'),
    ...main.map(graphFigure),
    h('details', { class: 'gu-fold gu-more-graphs' }, h('summary', {}, 'More graphs'),
      ...more.map(graphFigure),
      ...practiceTable(ctx)));

  body.append(...[nudge, lessonCard, week, help,
    h('h2', { class: 'gu-subtitle' }, 'Skills'), skills,
    tipLine, passFold, graphFold].filter((node) => node !== null));
  if (params.open === 'passes') passFold.scrollIntoView?.({ block: 'start' });
  return () => {};
}

export const TODAY_GRAPHS = Object.freeze(['minutes', 'accuracy']);

export const GRAPH_CAPTIONS = Object.freeze({
  minutes: 'Active minutes each week. The lighter part is part-played days.',
  accuracy: 'Share right each session. A light band is a practice day.',
  mastered: 'Words mastered in each unit, dark, of all its words.',
  'new-words': 'Real words read right in each check, practiced and new.',
  rereads: 'Words a minute rereading a story page read before.',
  pointer: "Your child's lesson, from each saved change.",
});

const firstSentence = (text) => {
  const m = /^(.+?[.!?])(\s|$)/.exec(text);
  return m ? m[1] : text;
};

function passTable(passes, content, hero) {
  const rows = passes.map((r) => h('tr', { 'data-pass': r.id },
    h('td', { lang: 'en' }, passLabel(r, content, hero)),
    h('td', {}, passStatus(r))));
  const shown = rows.slice(0, LIST_MAX);
  const tbody = h('tbody', {}, shown);
  const table = h('table', { class: 'gu-table gu-pass-table' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Word or sound'), h('th', {}, 'When'))), tbody);
  if (rows.length <= LIST_MAX) return table;
  const all = h('button', { type: 'button', class: 'gu-link gu-show-all', onClick: () => { tbody.replaceChildren(...rows); all.remove(); } }, `Show all (${rows.length})`);
  return h('div', {}, table, all);
}

function svgNode(markup) {
  const parsed = new globalThis.DOMParser().parseFromString(markup, 'image/svg+xml');
  return globalThis.document.importNode(parsed.documentElement, true);
}
