import { h } from '../../core/dom.js';
import { createLock } from '../../core/lock.js';
import { ITEM_WORDS, playLine, skillRows, troubleLine, TREND_WORDS } from '../../engine/skills.js';
import { heroWords } from '../../profile/hero.js';
import { cornerFrame } from './gate.js';


export const MASTERED_NOTE = 'Mastered means the game saw her get it right without help on 2 different days. Heart words count as mastered when she read them right in the Assessment or on 2 days in play; letters, when she wrote them right on several days. Your own marks are shown apart, as "Your mark".';
export const TREND_NOTE = 'The trend compares her share right in play over the last 2 weeks with the 2 weeks before. Story reading uses her timed rereads, which are practised text.';
const NAMES_SHOWN = 40;

const weekLabel = (day) => new Date(day * 86400000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const shortDate = (day) => new Date(day * 86400000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });


function opener(ctx) {
  const lock = createLock();
  return (name, extra = {}) => {
    lock.run(() => ctx.router.go(`grownup/${name}`, { unlocked: true, ...extra })).catch((err) => console.warn(`The grown-up corner could not open "${name}"`, err));
  };
}

export function backToSkills(ctx) {
  const go = opener(ctx);
  return h('div', { class: 'gu-row gu-back-row' }, h('button', { type: 'button', class: 'gu-button gu-small', onClick: () => go('skills') }, 'Back to Skills'));
}

export const rowsFor = (ctx) => skillRows({ profile: ctx.profile, states: ctx.states ?? new Map(), content: ctx.content ?? {}, day: ctx.day });

const dated = (at) => (at ? `${at.text} (${weekLabel(at.day)})` : null);

export function checksLine(row) {
  if (!row.baseline && !row.latest) return row.id === 'letters' ? 'Not in the checks.' : 'No check yet.';
  const parts = [];
  if (row.baseline) parts.push(`At testing: ${dated(row.baseline)}`);
  if (row.latest) parts.push(`Latest check: ${dated(row.latest)}`);
  else parts.push('No later check yet');
  return `${parts.join('. ')}.`;
}

const nameList = (names) => (names.length <= NAMES_SHOWN ? names.join(', ') : `${names.slice(0, NAMES_SHOWN).join(', ')} and ${names.length - NAMES_SHOWN} more`);

export function playBlock(row, hx) {
  const [one, many] = ITEM_WORDS[ (row.id)] ?? ['item', 'items'];
  const named = row.id !== 'story';
  const list = (label, items) => h('p', { class: 'gu-skill-list' }, h('strong', {}, `${label} (${items.length}): `),
    items.length === 0 ? 'none yet' : named ? h('span', { lang: 'en' }, nameList(items)) : `${items.length} ${items.length === 1 ? one : many}`);
  return h('section', { class: 'gu-skill-detail', 'data-skill-detail': row.id },
    h('h2', { class: 'gu-subtitle' }, 'In play'),
    list('Mastered', row.mastered),
    list('Practising', row.practising),
    row.id === 'story' ? null : h('p', { class: 'gu-skill-list' }, h('strong', {}, 'Trouble spots: '), h('span', { lang: 'en' }, troubleLine(row))),
    row.yourMark ? h('p', { class: 'gu-skill-list' }, h('strong', {}, 'Your mark: '), row.yourMark) : null,
    ...row.notes.map((note) => h('p', { class: 'gu-hint' }, hx(note))),
    h('h2', { class: 'gu-subtitle' }, 'Checks and trend'),
    h('p', {}, checksLine(row)),
    h('p', {}, hx(row.trend.text)),
    h('p', { class: 'gu-hint' }, hx(MASTERED_NOTE)));
}

export function answerSets(profile) {
  const placements = Array.isArray(profile?.placements) ? profile.placements : [];
  const checks = Array.isArray(profile?.checks) ? profile.checks : [];
  const sets = [];
  placements.forEach(( p, i) => {
    if (!Number.isFinite(p?.day) || !p?.detail) return;
    sets.push({ key: `assessment:${i}`, label: i === 0 ? 'Assessment (the baseline)' : `Assessment ${i + 1}`, day: p.day, params: { assessment: String(i) } });
  });
  if (sets.length === 0 && Number.isFinite(profile?.baseline?.day)) sets.push({ key: 'first', label: 'Entrance Quest (the baseline)', day: profile.baseline.day, params: {} });
  checks.forEach(( c, i) => {
    if (Number.isFinite(c?.day)) sets.push({ key: `check:${i}`, label: `Monthly check ${i + 1}`, day: c.day, params: { check: String(i) } });
  });
  return sets.sort((a, b) => a.day - b.day);
}

export function everyAnswer(ctx, hx) {
  const go = opener(ctx);
  const sets = answerSets(ctx.profile);
  return h('section', { class: 'gu-every-answer' },
    h('h2', { class: 'gu-subtitle' }, 'See every answer'),
    sets.length === 0 ? h('p', { class: 'gu-empty' }, hx('No Assessment or check yet. Her answers show here after her first one.'))
      : h('ul', { class: 'gu-list gu-answer-sets' }, sets.map((s) => h('li', {},
        h('span', {}, `${s.label}, ${weekLabel(s.day)}`), ' ',
        h('button', { type: 'button', class: 'gu-button gu-small', 'data-answers': s.key, 'aria-label': `See every answer: ${s.label}, ${shortDate(s.day)}`, onClick: () => go('quest-results', s.params) }, 'See every answer')))));
}

export function mount(el, ctx, params = {}) {
  const body = cornerFrame(el, ctx, params, 'skills');
  if (!body) return () => {};
  const hx = heroWords(ctx);
  const go = opener(ctx);
  const rows = rowsFor(ctx);

  const rowEl = (row) => h('li', { class: 'gu-skill-row', 'data-skill': row.id },
    h('button', {
      type: 'button', class: 'gu-skill-open', 'aria-label': `${row.name}: see the detail`,
      onClick: () => (row.detail ? go(row.detail) : go('skill', { skill: row.id })),
    },
    h('span', { class: 'gu-skill-head' },
      h('span', { class: 'gu-skill-name' }, row.name),
      h('span', { class: ['gu-skill-trend', `gu-trend-${row.trend.kind}`] }, TREND_WORDS[row.trend.kind])),
    h('span', { class: 'gu-skill-line' }, h('strong', {}, 'In play: '), playLine(row)),
    row.id === 'story' ? null : h('span', { class: 'gu-skill-line' }, h('strong', {}, 'Trouble spots: '), h('span', { lang: 'en' }, troubleLine(row))),
    row.yourMark ? h('span', { class: 'gu-skill-line' }, h('strong', {}, 'Your mark: '), row.yourMark) : null,
    h('span', { class: 'gu-skill-line gu-skill-checks' }, checksLine(row)),
    h('span', { class: 'gu-skill-more', 'aria-hidden': 'true' }, 'See the detail ›')));

  body.append(
    h('p', { class: 'gu-note' }, hx('What she can do, skill by skill: how she does in play, what she scored when she was tested and at her latest check, and which way it is going. Tap a skill to see every item.')),
    h('ul', { class: 'gu-skills' }, rows.map(rowEl)),
    h('p', { class: 'gu-hint' }, hx(MASTERED_NOTE)),
    h('p', { class: 'gu-hint' }, hx(TREND_NOTE)),
    everyAnswer(ctx, hx),
    h('p', { class: 'gu-hint' }, hx('Practice by week, the monthly checks table and the Assessment\'s passage timing are on Practice and checks. Passes she is coming back to are on Passes.')));
  return () => {};
}
