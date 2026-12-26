import { h } from '../../core/dom.js';
import { createArrivalGuard, createLock } from '../../core/lock.js';
import { childWords } from '../../ui/child-words.js';
import { startOver } from '../../profile/start-over.js';
import { askGrownUp } from './gate.js';
import { deviceWords } from '../../core/wording.js';
import { FLAVOUR } from '../../core/flavour.js';

export const START_OVER_WARNING = "This erases your child's Entrance Quest, every word's practice history, the place in the story, the dress-up gifts and crayons, the tricks and charms, and the coloring pages earned. It cannot be undone.";
export function startOverKeeps(flavour = FLAVOUR) {
  const recordings = flavour === 'app' ? '' : ' your voice recordings,';
  return `These stay: your child's and the kitten's names, the PIN and the other settings,${recordings} the sound cards, the coloring pages you added (earned again in play), the instant words you added and the words marked Known. The grown-up tips show again, once each.`;
}
export const START_OVER_KEEPS = startOverKeeps();
export const STARTED_OVER = "Your child's progress is erased. The next adventure is the Entrance Quest.";

export function startOverSection(ctx) {
  const cw = childWords(ctx, { always: true });
  const flavour = ctx.flavour ?? FLAVOUR;
  const dx = deviceWords(flavour);
  const lock = createLock();
  let arrival = createArrivalGuard();
  const message = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });

  const showWarning = (open) => {
    warning.hidden = !open;
    start.hidden = open;
    (open ? keep : start).focus();
    if (!open) return;
    arrival = createArrivalGuard();
    message.textContent = '';
    warning.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  };

  const erase = () => lock.run(async () => {
    if (!(await askGrownUp(ctx))) { message.textContent = 'Nothing was erased.'; return; }
    showWarning(false);
    try {
      message.textContent = (await startOver(ctx)) ? cw(STARTED_OVER) : 'Another window of the game is playing, so nothing was erased.';
    } catch (err) {
      console.error('The progress could not be erased', err);
      message.textContent = dx("Erasing didn't work in this browser window, so nothing was erased.");
    }
    message.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  });

  const start = h('button', { type: 'button', class: 'gu-button', onClick: () => showWarning(true) }, 'Start over…');
  const keep = h('button', { type: 'button', class: 'gu-button', 'data-back': 'close', onClick: () => showWarning(false) }, cw("Keep your child's progress"));
  const warning = h('div', { class: 'gu-confirm gu-start-over', hidden: true },
    h('p', {}, h('strong', {}, cw(START_OVER_WARNING))),
    h('p', {}, cw(startOverKeeps(flavour))),
    h('div', { class: 'gu-row' },
      h('button', { type: 'button', class: 'gu-button', onClick: () => {
        lock.run(() => ctx.router.go('grownup/backup', { unlocked: true })).catch((err) => console.error('The Backup & restore screen could not open', err));
      } }, 'Make a backup first'),
      keep),
    h('div', { class: 'gu-start-over-yes' },
      h('button', { type: 'button', class: 'gu-button gu-danger', onClick: ( event) => {
        if (arrival.allows(event)) erase();
      } }, cw("Yes, erase your child's progress"))));

  return h('section', { class: 'gu-setting', 'data-setting': 'start-over' },
    h('h2', { class: 'gu-setting-label' }, 'Start over'),
    h('p', { class: 'gu-help' }, cw("Erases your child's progress, to begin again with the Entrance Quest. The button below only opens a warning; nothing is erased until you say yes there.")),
    start,
    warning,
    message);
}
