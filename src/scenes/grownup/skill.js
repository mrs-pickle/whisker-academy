import { h } from '../../core/dom.js';
import { childWords } from '../../ui/child-words.js';
import { cornerFrame } from './gate.js';
import { dayLabel, LIST_MAX, SKILL_MEANING, SKILL_NAMES, STATUS_WORDS, summary } from './summary.js';

export const MARKS_HELP = 'Marks help the game choose practice. They never skip lessons.';

export const skillOf = (ctx, id) => summary({ profile: ctx.profile, settings: ctx.settings, states: ctx.states, content: ctx.content, day: ctx.day }).skills.find((s) => s.id === id);

export function chipList(items) {
  const chip = ( item) => h('li', { class: 'gu-chip', lang: 'en' }, item);
  const list = h('ul', { class: 'gu-chips' }, items.slice(0, LIST_MAX).map(chip));
  if (items.length <= LIST_MAX) return list;
  const more = h('button', { type: 'button', class: 'gu-link gu-show-all', onClick: () => {
    list.replaceChildren(...items.map(chip));
    more.remove();
  } }, `Show all (${items.length})`);
  return h('div', { class: 'gu-chip-block' }, list, more);
}

export function statusLine(s) {
  if (s.id === 'story') return `Stories read: ${s.stories ?? 0}${Number.isFinite(s.lastStory) ? ` · last one ${dayLabel( (s.lastStory))}` : ''}`;
  const word = s.status ? STATUS_WORDS[s.status] : '';
  const n = s.knows.length;
  const well = s.id === 'sounds' ? `${n} known well` : s.id === 'letters' ? `${n} written well` : `${n} ${s.id === 'spelling' ? 'spelled' : 'read'} well`;
  return `${word}: ${well}, ${s.learning.length} still learning.`;
}

export function skillLayout(ctx, id) {
  const s = skillOf(ctx, id);
  const cw = childWords(ctx);
  if (!s) return [h('p', { class: 'gu-empty' }, 'That skill is not here.')];
  const meaning = h('p', { class: 'gu-hint gu-skill-meaning' }, SKILL_MEANING[ (id)] ?? '');
  if (id === 'story') return [h('p', { class: 'gu-skill-status', 'data-skill-detail': id }, statusLine(s)), meaning];
  return [
    h('p', { class: 'gu-skill-status', 'data-skill-detail': id }, cw(statusLine(s))),
    h('h2', { class: 'gu-subtitle' }, `Knows well (${s.knows.length})`),
    s.knows.length === 0 ? h('p', { class: 'gu-empty' }, 'None yet.') : chipList(s.knows),
    h('h2', { class: 'gu-subtitle' }, `Still learning (${s.learning.length})`),
    s.learning.length === 0 ? h('p', { class: 'gu-empty' }, 'None now.') : chipList(s.learning),
    s.tricky.length === 0 ? null : h('p', { class: 'gu-skill-tricky' }, h('strong', {}, 'Tricky lately: '), h('span', { lang: 'en' }, s.tricky.join(', '))),
    meaning,
  ].filter((node) => node !== null);
}

export const markingSection = (title, marked, ...children) => h('details', { class: 'gu-fold gu-marking' },
  h('summary', {}, title),
  h('p', { class: 'gu-help' }, MARKS_HELP),
  h('p', { class: 'gu-hint gu-marked' }, `Marked by hand: ${marked}`),
  ...children);

export function mount(el, ctx, params = {}) {
  const name = SKILL_NAMES[ (params.skill)];
  const body = cornerFrame(el, ctx, params, 'skill', name ?? 'Skill');
  if (!body) return () => {};
  body.append(...skillLayout(ctx, name ? params.skill : ''));
  return () => {};
}
