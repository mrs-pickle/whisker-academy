import { h } from '../core/dom.js';
import { FLAVOUR } from '../core/flavour.js';
import { onBack } from './back.js';
import { holdToActivate } from './components.js';

const ONES = Object.freeze(['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']);
const TENS = Object.freeze(['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']);

export const TRIES_BEFORE_WAIT = 3;
export const WAIT_MS = 10000;
export const MAX_WAIT_MS = 5 * 60_000;
export const GATE_STATE_KEY = 'whisker-adult-gate';

export const waitAfter = (rounds) => Math.min(MAX_WAIT_MS, WAIT_MS * 2 ** Math.max(0, Math.min(rounds, 32) - 1));

export function numberWords(n) {
  if (!Number.isInteger(n) || n < 0 || n > 199) throw new RangeError(`numberWords takes 0 to 199, not ${n}`);
  if (n >= 100) return n === 100 ? 'one hundred' : `one hundred ${numberWords(n - 100)}`;
  if (n < 20) return ONES[n];
  const ones = n % 10;
  return ones === 0 ? TENS[n / 10] : `${TENS[Math.floor(n / 10)]}-${ONES[ones]}`;
}


export function sumQuestion(random = Math.random) {
  const pick = (lo, hi) => lo + Math.min(hi - lo, Math.floor(random() * (hi - lo + 1)));
  const aOnes = pick(1, 9);
  const bOnes = pick(10 - aOnes, 9);
  const a = pick(1, 7) * 10 + aOnes;
  const b = pick(1, 7) * 10 + bOnes;
  return { a, b, answer: a + b, text: `What is ${numberWords(a)} plus ${numberWords(b)}?` };
}

export function isRightAnswer(typed, answer) {
  if (typeof typed !== 'string') return false;
  const text = typed.trim().toLowerCase();
  if (/^\d{1,3}$/.test(text)) return Number(text) === answer;
  const words = ( s) => s.replace(/[-\s]+/g, ' ').replace(/\band\b/g, ' ').replace(/\s+/g, ' ').trim();
  return text !== '' && words(text) === words(numberWords(answer));
}

export const usesSumGate = (flavour = FLAVOUR) => flavour === 'app';

let strikes = 0;
let rounds = 0;
let waitUntil = 0;

function deviceStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function loadState(storage, at) {
  if (!storage) return;
  try {
    const raw = storage.getItem(GATE_STATE_KEY);
    if (typeof raw !== 'string') return;
    const saved = JSON.parse(raw);
    const count = ( n) => (Number.isInteger(n) && (n) >= 0 ? (n) : 0);
    strikes = Math.max(strikes, Math.min(count(saved?.strikes), TRIES_BEFORE_WAIT - 1));
    rounds = Math.max(rounds, Math.min(count(saved?.rounds), 32));
    const until = Number.isFinite(saved?.waitUntil) ? Math.min(saved.waitUntil, at + MAX_WAIT_MS) : 0;
    waitUntil = Math.max(waitUntil, until);
  } catch { }
}

function saveState(storage) {
  if (!storage) return;
  try {
    if (strikes === 0 && rounds === 0 && waitUntil === 0) storage.removeItem(GATE_STATE_KEY);
    else storage.setItem(GATE_STATE_KEY, JSON.stringify({ strikes, rounds, waitUntil }));
  } catch { }
}

const waitWords = (ms) => (ms <= WAIT_MS ? 'a few seconds' : 'a little while');

let showing = (null);

export function closeAdultGate() {
  showing?.close(false);
}

export function adultGate(ctx, { random = Math.random, root, now = Date.now, lead, storage = deviceStorage() } = {}) {
  void ctx;
  if (showing) return showing.promise;
  loadState(storage, now());
  const doc = globalThis.document;
  const host = root ?? doc.querySelector('.stage') ?? doc.body;
  let finish = () => {};
  const promise = new Promise((resolve) => { finish = resolve; });

  let question = sumQuestion(random);
  let waitTimer;
  let closed = false;

  const prompt = h('p', { class: 'adult-gate-question', id: 'adult-gate-question' }, question.text);
  const message = h('p', { class: 'gu-message adult-gate-message', role: 'status', 'aria-live': 'polite' });
  const input = (h('input', {
    type: 'text', class: 'gu-input adult-gate-answer', id: 'adult-gate-answer', inputmode: 'numeric',
    autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: '30', 'aria-describedby': 'adult-gate-question',
  }));
  const check = (h('button', { type: 'submit', class: 'gu-button gu-primary adult-gate-check' }, 'Check'));
  const cancel = h('button', { type: 'button', class: 'gu-button adult-gate-cancel', onClick: () => close(false) }, 'Cancel');

  const setWaiting = ( on) => {
    input.disabled = on;
    check.disabled = on;
  };
  const wait = (ms) => {
    setWaiting(true);
    waitTimer = setTimeout(() => {
      waitTimer = undefined;
      waitUntil = 0;
      saveState(storage);
      if (closed) return;
      setWaiting(false);
      message.textContent = 'Try this new one.';
      input.focus();
    }, Math.max(0, ms));
  };
  const form = h('form', { class: 'adult-gate-form', onSubmit: ( event) => {
    event.preventDefault();
    if (closed || check.disabled) return;
    if (input.value.trim() === '') {
      message.textContent = 'Type the answer first.';
      input.focus();
      return;
    }
    if (isRightAnswer(input.value, question.answer)) { strikes = 0; rounds = 0; waitUntil = 0; saveState(storage); close(true); return; }
    strikes += 1;
    question = sumQuestion(random);
    prompt.textContent = question.text;
    input.value = '';
    if (strikes >= TRIES_BEFORE_WAIT) {
      strikes = 0;
      rounds += 1;
      const ms = waitAfter(rounds);
      waitUntil = now() + ms;
      saveState(storage);
      message.textContent = `That isn't right. Please wait ${waitWords(ms)}, then try this new one.`;
      wait(ms);
      return;
    }
    saveState(storage);
    message.textContent = 'That isn\'t right. Here is a new one.';
    input.focus();
  } },
  h('label', { class: 'gu-label', for: 'adult-gate-answer' }, 'Answer (in numbers)'),
  h('div', { class: 'gu-row' }, input, check, cancel));

  const onKey = ( event) => {
    if (closed) return;
    if (event.key === 'Escape') { event.preventDefault?.(); close(false); return; }
    if (event.key !== 'Tab') return;
    const stops = [...cover.querySelectorAll('input, button')].filter((el) => !( (el).disabled));
    if (stops.length === 0) return;
    const first = (stops[0]);
    const last = (stops[stops.length - 1]);
    const at = (doc.activeElement);
    const inside = stops.includes(at);
    if (event.shiftKey ? (at === first || !inside) : (at === last || !inside)) {
      event.preventDefault?.();
      (event.shiftKey ? last : first).focus();
    }
  };
  const cover = h('div', { class: 'adult-gate-cover', onKeydown: onKey },
    h('div', { class: 'gu-card adult-gate', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'adult-gate-title' },
      h('h2', { class: 'gu-title adult-gate-title', id: 'adult-gate-title' }, 'For grown-ups'),
      lead ? h('p', { class: 'adult-gate-lead adult-gate-what' }, lead) : null,
      h('p', { class: 'adult-gate-lead' }, 'Please answer this sum to go on.'),
      prompt,
      form,
      message));

  function close(passed) {
    if (closed) return;
    closed = true;
    clearTimeout(waitTimer);
    doc.removeEventListener?.('keydown', onKey, true);
    offBack();
    for (const [node, was] of behind) node.inert = was;
    cover.remove();
    if (opener && opener !== doc.body && opener.isConnected !== false && typeof opener.focus === 'function') opener.focus();
    if (showing?.promise === promise) showing = null;
    finish(passed);
  }

  showing = { promise, close };
  const opener = (doc.activeElement ?? null);
  const behind = [...(host.children ?? [])].filter((node) => node !== cover && (usesSumGate() || !node.classList?.contains('chrome')))
    .map((node) => [node, (node).inert === true]);
  for (const [node] of behind) node.inert = true;
  host.append(cover);
  doc.addEventListener?.('keydown', onKey, true);
  const offBack = onBack(() => close(false));
  if (waitUntil > now()) {
    message.textContent = `Please wait ${waitWords(waitUntil - now())}, then try this one.`;
    wait(waitUntil - now());
  } else {
    if (waitUntil !== 0) { waitUntil = 0; saveState(storage); }
    input.focus();
  }
  return promise;
}

export function grownUpPress(button, onPassed, { ctx, flavour = FLAVOUR, gate = adultGate } = {}) {
  if (!usesSumGate(flavour)) return holdToActivate(button, onPassed);
  let asking = false;
  let gone = false;
  button.addEventListener('click', () => {
    if (asking || gone) return;
    asking = true;
    gate(ctx).then((passed) => { if (passed && !gone) onPassed(); })
      .catch((err) => console.error('The grown-up check could not open', err))
      .finally(() => { asking = false; });
  });
  return { cancel: () => { gone = true; if (asking) closeAdultGate(); } };
}
