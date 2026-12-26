import { h } from '../../core/dom.js';
import { dayNumber } from '../../core/dates.js';
import { createLock } from '../../core/lock.js';
import { childWords } from '../../ui/child-words.js';
import { cornerFrame, hasScreen } from './gate.js';
import { startOverSection } from './start-over.js';
import { backupAgeLine, BACKUP_NUDGE_DAYS, readLastBackup, summary } from './summary.js';

export const MORE_ROWS = Object.freeze([
  ['backup', 'Backup', "Save a copy of your child's progress, or bring one back."],
  ['settings', 'Settings', 'Session length, sound, breaks, reading comfort, names and PIN.'],
  ['tips', 'Help', 'Ways to help at home, privacy and credits.'],
  ['purchases', 'Purchases', 'Unlock the full game, or restore a purchase.'],
  ['privacy', 'Privacy', 'What the app keeps, and where it keeps it.'],
  ['credits', 'Credits', 'The free software and voices the game uses, with their licences.'],
  ['soundcheck', 'Narrator clips', "For checking the narrator's recordings."],
].map((row) => Object.freeze(row)));

export const START_OVER_HELP = "Erases your child's progress on this device. Save a backup first.";

export function mount(el, ctx, params = {}) {
  const body = cornerFrame(el, ctx, params, 'more');
  if (!body) return () => {};
  const cw = childWords(ctx);
  const lock = createLock();
  const rows = MORE_ROWS.filter(([screen]) => hasScreen(ctx, screen));
  const overdue = h('span', { class: 'gu-row-note', hidden: true });
  const list = h('ul', { class: 'gu-more-list' }, rows.map(([screen, label, line]) => h('li', {},
    h('button', { type: 'button', class: ['gu-more-row', screen === 'soundcheck' && 'gu-more-small'], 'data-more': screen,
      onClick: () => { lock.run(() => ctx.router.go(`grownup/${screen}`, { unlocked: true })).catch((err) => console.warn(`${label} could not open`, err)); } },
    h('span', { class: 'gu-more-label' }, label),
    h('span', { class: 'gu-more-line' }, cw(line)),
    screen === 'backup' ? overdue : null,
    h('span', { class: 'gu-skill-go', 'aria-hidden': 'true' }, '›')))));

  const day = Number.isFinite(ctx.day) ? ctx.day : dayNumber(new Date());
  const s = summary({ profile: ctx.profile, settings: ctx.settings, states: ctx.states, content: ctx.content, day });
  readLastBackup(ctx).then((last) => {
    const age = last !== null ? day - last : s.backupAgeDays;
    if (age === null || age < BACKUP_NUDGE_DAYS || !s.anySessions) return;
    overdue.textContent = backupAgeLine(age).replace('No backup in', 'Not backed up in').replace(/\.$/, '');
    overdue.hidden = false;
  }).catch(() => {});

  const danger = startOverSection(ctx);
  danger.classList.add('gu-danger-row');
  const help = danger.querySelector('.gu-help');
  if (help) help.textContent = cw(START_OVER_HELP);
  body.append(list, h('hr', { class: 'gu-divider' }), danger);
  return () => {};
}
