import { h } from '../core/dom.js';

export const RUNNING_MAX = 0.95;

const fraction = (n) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

export function partFraction({ done, most, elapsedMs = 0, budgetMs = 0 }) {
  const byItems = most > 0 ? fraction(done / most) : 0;
  const byTime = budgetMs > 0 ? fraction(elapsedMs / budgetMs) : 0;
  return Math.min(RUNNING_MAX, Math.max(byItems, byTime));
}

export function partsBar(names) {
  const bar = h('div', { class: 'parts-bar', role: 'progressbar', 'aria-label': 'How far along', 'aria-valuemin': '0', 'aria-valuemax': '100', 'data-names': JSON.stringify(names) },
    h('div', { class: 'parts-bar-track' }, names.map(() => h('div', { class: 'parts-bar-seg' }, h('div', { class: 'parts-bar-fill' })))),
    h('span', { class: 'parts-bar-label' }));
  setPartsBar(bar, 0, 0);
  return bar;
}

export function setPartsBar(bar, at, filled) {
  const names = (JSON.parse(bar.getAttribute('data-names') ?? '[]'));
  const f = fraction(filled);
  bar.querySelectorAll('.parts-bar-seg').forEach((seg, i) => {
    (seg).style.setProperty('--done', `${i < at ? 100 : i > at ? 0 : Math.round(f * 100)}%`);
    seg.classList.toggle('now', i === at);
  });
  const text = `Part ${at + 1} of ${names.length}: ${names[at] ?? ''}`;
  bar.setAttribute('aria-valuenow', String(names.length > 0 ? Math.round(((at + f) / names.length) * 100) : 0));
  bar.setAttribute('aria-valuetext', text);
  (bar.querySelector('.parts-bar-label')).textContent = text;
}

export function createPartsProgress(bar, { now }) {
  let at = 0;
  let peak = 0;
  let most = 0;
  let budgetMs = 0;
  let from = now();
  const show = (f) => {
    peak = Math.max(peak, f);
    setPartsBar(bar, at, peak);
  };
  return {
    begin(part, size) {
      if (part < at || (part === at && peak > 0)) return;
      at = part;
      peak = 0;
      most = size.most;
      budgetMs = size.budgetMs ?? 0;
      from = now();
      show(0);
    },
    step(done) {
      if (peak < 1) show(partFraction({ done, most, elapsedMs: now() - from, budgetMs }));
    },
    end() { show(1); },
  };
}
