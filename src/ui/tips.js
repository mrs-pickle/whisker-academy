import { h } from '../core/dom.js';
import { childName, childText } from './child-words.js';
import { COPILOT_TURN } from './components.js';

export const GROWNUP_TIPS = Object.freeze(['copilot.turn', 'copilot.turn.said', 'copilot.wait', 'copilot.hint', 'copilot.rule', 'copilot.timing', 'copilot.th', 'copilot.sh', 'copilot.pencil']);

export const TURN_TIPS = Object.freeze({
  read: Object.freeze(['copilot.turn', 'copilot.rule']),
  said: Object.freeze(['copilot.turn.said', 'copilot.rule']),
});
export const HELP_TIPS = Object.freeze(['copilot.wait', 'copilot.hint']);
export const TIMING_TIPS = Object.freeze(['copilot.timing']);
export const TH_TIPS = Object.freeze(['copilot.th']);
export const PENCIL_TIPS = Object.freeze(['copilot.pencil']);
export const SH_TIPS = Object.freeze(['copilot.sh']);
export const SH_FROM = 45;

const POINTS_AT = Object.freeze({
  'copilot.turn': 'yes', 'copilot.turn.said': 'yes', 'copilot.rule': 'yes', 'copilot.timing': 'yes', 'copilot.th': 'yes', 'copilot.sh': 'yes', 'copilot.pencil': 'yes',
  'copilot.wait': 'help', 'copilot.hint': 'help',
});

export const shouldShowTip = (seen, id) => GROWNUP_TIPS.includes(id) && seen?.[id] !== true;

export const markTipSeen = (seen, id) => ({ ...seen, [id]: true });

export function tipBox({ id, text, onDismiss, controls = [] }) {
  let open = true;
  const byControl = () => dismiss(false);
  const dismiss = (own = false) => {
    if (!open) return;
    if (!own && typeof box.getClientRects === 'function' && box.isConnected && box.getClientRects().length === 0) return;
    open = false;
    for (const control of controls) control.removeEventListener('click', byControl);
    box.remove();
    onDismiss?.(id);
  };
  const close = h('button', { type: 'button', class: 'tip-close', 'aria-label': 'Close this tip', 'data-back': 'close', onClick: () => dismiss(true) }, '×');
  const box = h('div', { class: 'tip-box', role: 'note', 'data-tip': id }, h('p', { class: 'tip-text' }, text), close);
  for (const control of controls) control.addEventListener('click', byControl);
  return box;
}

function aim(box, control) {
  const frame = globalThis.requestAnimationFrame;
  if (!control || typeof frame !== 'function') return;
  frame(() => {
    if (typeof box.getBoundingClientRect !== 'function' || !box.isConnected) return;
    const from = box.getBoundingClientRect();
    const to = control.getBoundingClientRect();
    if (!from.width || !to.width) return;
    const scale = box.offsetWidth / from.width;
    const x = (to.left + to.width / 2 - from.left) * scale;
    box.style.setProperty('--point', `${Math.round(Math.min(box.offsetWidth - 28, Math.max(28, x)))}px`);
  });
}

export const TIP_WORDS = Object.freeze({
  'copilot.turn': COPILOT_TURN.read,
  'copilot.turn.said': COPILOT_TURN.said,
  'copilot.rule': 'Grown-up: count it if your child read the right word.',
  'copilot.timing': 'Grown-up: tap Start when your child begins reading, and Done at the last word.',
  'copilot.sh': "Grown-up: your child may say 'sip' for ship. That still counts: it is the right word.",
});

function tipText(ctx, id) {
  const line = ctx?.content?.voice?.[id];
  const text = Object.hasOwn(TIP_WORDS, id) ? TIP_WORDS[ (id)] : line?.text;
  if (line == null || typeof text !== 'string') return undefined;
  return childText(text, childName(ctx?.profile));
}

function remembering(ctx) {
  let queued = false;
  return (id) => {
    ctx.settings = { ...ctx.settings, tipsSeen: markTipSeen(ctx.settings?.tipsSeen, id) };
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      Promise.resolve(ctx.save?.()).catch(( err) => console.error('The grown-up tips could not be saved', err));
    });
  };
}

export function offerTips(ctx, host, ids) {
  const slot = host.querySelector('.copilot-tips') ?? host;
  const controls = host.querySelectorAll('.copilot-choice');
  const remember = remembering(ctx);
  const aimShown = () => {
    const shown = (slot.querySelector('.tip-box'));
    if (shown) aim(shown, [...controls].find((c) => c.classList.contains(shown.getAttribute('data-at') ?? '') && !c.hidden));
  };
  const boxes = ids
    .filter((id) => shouldShowTip(ctx?.settings?.tipsSeen, id) && typeof tipText(ctx, id) === 'string'
      && !slot.querySelector(`[data-tip="${id}"]`))
    .map((id) => tipBox({ id, text: tipText(ctx, id), controls: [...controls], onDismiss: ( id) => { remember(id); aimShown(); } }));
  for (const box of boxes) {
    box.setAttribute('data-at', POINTS_AT[box.getAttribute('data-tip') ?? ''] ?? 'yes');
    slot.append(box);
  }
  if (boxes.length) aimShown();
  return boxes;
}
