import { h } from '../core/dom.js';
import { FLAVOUR } from '../core/flavour.js';
import { nativePlugins } from '../core/platform.js';
import { holdToActivate } from './components.js';

const ONES = Object.freeze(['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']);
const TENS = Object.freeze(['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']);

export const TRIES_BEFORE_WAIT = 3;
export const WAIT_MS = 10000;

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
let waitUntil = 0;

let showing = (null);

export function closeAdultGate() {
  showing?.close(false);
}

export function adultGate(ctx, { random = Math.random, root, app = nativePlugins()?.App, now = Date.now, lead } = {}) {
  void ctx;
  if (showing) return showing.promise;
  const doc = globalThis.document;
  const host = root ?? doc.querySelector('.stage') ?? doc.body;
  let finish = () => {};
  const promise = new Promise((resolve) => { finish = resolve; });

  let question = sumQuestion(random);
  let waitTimer;
  let backHandle = null;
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
    if (isRightAnswer(input.value, question.answer)) { strikes = 0; close(true); return; }
    strikes += 1;
    question = sumQuestion(random);
    prompt.textContent = question.text;
    input.value = '';
    if (strikes >= TRIES_BEFORE_WAIT) {
      strikes = 0;
      waitUntil = now() + WAIT_MS;
      message.textContent = 'That isn\'t right. Please wait a few seconds, then try this new one.';
      wait(WAIT_MS);
      return;
    }
    message.textContent = 'That isn\'t right. Here is a new one.';
    input.focus();
  } },
  h('label', { class: 'gu-label', for: 'adult-gate-answer' }, 'Answer (in numbers or words)'),
  h('div', { class: 'gu-row' }, input, check, cancel));

  const onKey = ( event) => {
    if (event.key === 'Escape') { event.preventDefault?.(); close(false); }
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
    cover.remove();
    if (opener && opener !== doc.body && opener.isConnected !== false && typeof opener.focus === 'function') opener.focus();
    if (showing?.promise === promise) showing = null;
    const handle = backHandle;
    backHandle = null;
    Promise.resolve(handle?.remove?.()).catch(() => {});
    finish(passed);
  }

  showing = { promise, close };
  const opener = (doc.activeElement ?? null);
  host.append(cover);
  if (waitUntil > now()) {
    message.textContent = 'Please wait a few seconds, then try this one.';
    wait(waitUntil - now());
  } else {
    waitUntil = 0;
    input.focus();
  }
  if (typeof app?.addListener === 'function') {
    Promise.resolve(app.addListener('backButton', () => close(false))).then((handle) => {
      if (closed) Promise.resolve(handle?.remove?.()).catch(() => {});
      else backHandle = handle;
    }).catch(() => {});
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
