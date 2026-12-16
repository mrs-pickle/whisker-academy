import { h } from '../../core/dom.js';
import { SKILLS } from '../../engine/skills.js';
import { childWords } from '../../ui/child-words.js';
import { cornerFrame } from './gate.js';
import { backToSkills, everyAnswer, playBlock, rowsFor } from './skills.js';

export function mount(el, ctx, params = {}) {
  const name = SKILLS.find(([id]) => id === params.skill)?.[1];
  const body = cornerFrame(el, ctx, params, 'skill', name ?? 'Skill');
  if (!body) return () => {};
  const cw = childWords(ctx);
  const row = name ? rowsFor(ctx).find((r) => r.id === params.skill) : undefined;
  if (!row) {
    body.append(backToSkills(ctx), h('p', { class: 'gu-empty' }, 'That skill is not here.'));
    return () => {};
  }
  body.append(backToSkills(ctx), playBlock(row, cw), everyAnswer(ctx, cw));
  return () => {};
}
