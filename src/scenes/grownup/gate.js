import { h } from '../../core/dom.js';
import { FLAVOUR } from '../../core/flavour.js';
import { createLock } from '../../core/lock.js';
import { LAST_LESSON } from '../../curriculum/lessons.js';
import { childWords } from '../../ui/child-words.js';
import { adultGate, closeAdultGate } from '../../ui/adult-gate.js';
import { backMark } from '../../ui/back.js';
import { artUrl, bigButton } from '../../ui/components.js';
import { readSaved } from '../../profile/saved.js';
import { BRAND } from '../../core/brand.js';
import { deviceWords } from '../../core/wording.js';
import { touchOnly } from '../../core/platform.js';
import { purchasesOn, purchasesShown } from '../../core/entitlement.js';
import { canPrint } from '../../ui/print-pages.js';

export const SCREENS = Object.freeze([
  ['dashboard', 'Today'],
  ['skill', 'Skill'],
  ['deck', 'Sounds'],
  ['letters', 'Letter writing'],
  ['instant', 'Heart words'],
  ['level', 'Lesson'],
  ['report', 'Report & print'],
  ['more', 'More'],
  ['backup', 'Backup'],
  ['settings', 'Settings'],
  ['tips', 'Help'],
  ['soundcheck', 'Narrator clips'],
].map((entry) => Object.freeze(entry)));

export const SECTIONS = Object.freeze([
  ['today', 'Today', ['dashboard'], ['skill', 'deck', 'letters', 'instant']],
  ['lesson', 'Lesson', ['level'], []],
  ['print', 'Report & print', ['report'], []],
  ['more', 'More', ['more'], ['backup', 'settings', 'tips', 'soundcheck', 'purchases', 'privacy', 'credits']],
].map(([id, label, screens, details]) => Object.freeze([id, label, Object.freeze(screens), Object.freeze(details)])));

export const shownLabel = (label, flavour = FLAVOUR) => (label === 'Report & print' && !canPrint({ flavour }) ? 'Report' : label);

export const SHARED_SCREENS = SCREENS;

export const PURCHASES_SCREEN = Object.freeze( (['purchases', 'Purchases']));

export const OLD_SCREENS = Object.freeze({
  skills: 'dashboard', passes: 'dashboard', progress: 'level',
  pages: 'report', 'quest-results': 'report',
  sound: 'settings', about: 'tips',
});

export const currentName = (name) => (typeof name === 'string' && Object.hasOwn(OLD_SCREENS, name) ? OLD_SCREENS[ (name)] : name);

export function redirectOld(old, ctx, params = {}) {
  const to = currentName(old);
  const extra = old === 'quest-results' ? { open: 'answers' } : old === 'passes' ? { open: 'passes' } : {};
  const next = isUnlocked(params) ? `grownup/${to}` : 'grownup/gate';
  const carried = Object.fromEntries(FORWARDED.filter((key) => params[key] !== undefined).map((key) => [key, params[key]]));
  const p = isUnlocked(params) ? { ...params, ...extra } : { next: to, ...carried, ...extra };
  ctx.router.go(next, p).catch(( err) => console.error(`The corner could not open "${to}"`, err));
  return () => {};
}

export const FORWARDED = Object.freeze(['open', 'check', 'assessment']);

export const screensIn = (names, screens = SCREENS) => names.filter((name) => screens.some(([screen]) => screen === name));

export const cornerScreens = (flavour = FLAVOUR) => (flavour === 'app' ? SCREENS.filter(([name]) => name !== 'soundcheck') : SCREENS);

export const screensFor = (brand = BRAND, purchases = purchasesOn(), flavour = FLAVOUR) => Object.freeze([...cornerScreens(flavour), ...brand.cornerScreens, ...(purchases ? [PURCHASES_SCREEN] : [])]);

export const hasSoundCheck = (ctx) => hasScreen(ctx, 'soundcheck');

export const copyScreens = (ctx) => (Array.isArray(ctx?.screens) ? ctx.screens
  : screensFor(ctx?.brand ?? BRAND, purchasesShown(ctx), ctx?.flavour ?? FLAVOUR));

export const hasScreen = (ctx, name) => copyScreens(ctx).some(([screen]) => screen === name);

export const askGrownUp = (ctx, { lead } = {}) => (typeof ctx?.adultGate === 'function' ? ctx.adultGate(ctx, { lead }) : adultGate(ctx, { lead }));

export const sectionOf = (screen) => SECTIONS.find(([, , names, details]) => names.includes(screen) || details.includes(screen))?.[0] ?? null;

export function studentLine(ctx) {
  const name = typeof ctx?.profile?.princessName === 'string' ? ctx.profile.princessName.trim() : '';
  const n = ctx?.settings?.taughtUpTo;
  const lesson = ctx?.profile?.levelPending === true ? 'Lesson not chosen yet' : Number.isInteger(n) ? `Lesson ${n} of ${LAST_LESSON}` : '';
  return [name, lesson].filter((part) => part !== '').join(' · ');
}

const PIN = /^\d{4,8}$/;

const PIN_SCHEME = 'pbkdf2-sha256';
export const PIN_ROUNDS = 300_000;
export const pinCost = { rounds: PIN_ROUNDS };
const MAX_PIN_ROUNDS = 5_000_000;
const SALTED = /^pbkdf2-sha256\$([1-9][0-9]{0,6})\$([0-9a-f]{32})\$([0-9a-f]{64})$/;
const OLD_HASH = /^[0-9a-f]{64}$/;

const toHex = (bytes) => [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
const fromHex = (hex) => new Uint8Array((hex.match(/../g) ?? []).map((pair) => parseInt(pair, 16)));

async function derive(pin, salt, rounds) {
  const subtle = globalThis.crypto.subtle;
  const key = await subtle.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
  return toHex(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, key, 256));
}

export async function hashPin(pin) {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const rounds = pinCost.rounds;
  return `${PIN_SCHEME}$${rounds}$${toHex(salt)}$${await derive(pin, salt, rounds)}`;
}

export const isOldPinHash = (hash) => typeof hash === 'string' && OLD_HASH.test(hash);

export async function checkPin(pin, hash) {
  if (typeof hash !== 'string' || hash === '') return false;
  if (isOldPinHash(hash)) {
    return toHex(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(pin)))) === hash;
  }
  const m = SALTED.exec(hash);
  if (!m || Number(m[1]) > MAX_PIN_ROUNDS) return false;
  return (await derive(pin, fromHex(m[2]), Number(m[1]))) === m[3];
}

async function upgradePin(ctx, pin) {
  const before = ctx.settings;
  ctx.settings = { ...before, pin: await hashPin(pin) };
  try {
    if (typeof ctx.save === 'function' && (await ctx.save()) === false) ctx.settings = before;
  } catch (err) {
    ctx.settings = before;
    console.warn('The PIN could not be saved in its new form', err);
  }
}

export const isValidPin = (pin) => typeof pin === 'string' && PIN.test(pin);

export const isUnlocked = (params) => params?.unlocked === true;

export const nextScreen = (next, screens = SCREENS) => {
  const name = currentName(next);
  return screens.some(([screen]) => screen === name) ? (name) : 'dashboard';
};

export function unsavedBanner(ctx) {
  const dx = deviceWords( (ctx).flavour ?? FLAVOUR);
  if (ctx.store?.persistent === false) {
    return h('p', { class: 'gu-warning', role: 'status' },
      h('strong', {}, dx("Progress can't be saved in this browser window.")),
      dx(' Use Backup to keep a copy before you close it.'));
  }
  if (ctx.saveFailed !== true) return null;
  const cw = childWords(ctx);
  return h('p', { class: 'gu-warning', role: 'status' },
    h('strong', {}, "The last save didn't work."),
    cw(dx(" Use Backup to keep a copy of your child's progress, then reload the page.")));
}

const lessonLine = (ctx) => {
  const n = ctx?.settings?.taughtUpTo;
  return ctx?.profile?.levelPending === true ? 'Lesson not chosen yet' : Number.isInteger(n) ? `Lesson ${n} of ${LAST_LESSON}` : '';
};

const headers = new WeakMap();

const switchable = (ctx) => {
  const students = typeof ctx?.store?.students === 'function' ? ctx.store.students() : [];
  return students.length > 1 && typeof ctx.useStudent === 'function' ? students : [];
};

function drawWho(who, ctx, run) {
  const students = switchable(ctx);
  const switching = students.length > 0;
  const line = switching ? lessonLine(ctx) : studentLine(ctx);
  who.replaceChildren(...[
    switching ? studentSwitcher(ctx, students, run) : null,
    line === '' ? null : h('p', { class: 'gu-student', 'data-student-line': '', ...(switching ? { 'data-lesson-only': '' } : {}) }, line),
  ].filter((node) => node !== null));
}

export function refreshHeader(el, ctx) {
  const who = (el.querySelector('.gu-who'));
  const run = who ? headers.get(who) : undefined;
  const students = switchable(ctx);
  if (who && run && (students.length > 0) !== (el.querySelector('.gu-switch') !== null)) {
    drawWho(who, ctx, run);
    return;
  }
  const line = el.querySelector('.gu-student');
  if (line) line.textContent = line.hasAttribute('data-lesson-only') ? lessonLine(ctx) : studentLine(ctx);
  const select = el.querySelector('.gu-switch');
  const option = select ? [...select.querySelectorAll('option')].find((o) => o.getAttribute('data-student') === ctx?.store?.student) : undefined;
  const name = typeof ctx?.profile?.princessName === 'string' ? ctx.profile.princessName.trim() : '';
  if (option) option.textContent = name || 'Student';
  if (select && run) fillSwitcher( (select), ctx, students);
}

function fillSwitcher(select, ctx, students) {
  Promise.all(students.map(async ({ id }) => {
    const name = (await readSaved(ctx.store.base, id)).profile.princessName.trim() || 'Student';
    return h('option', { value: id, 'data-student': id, selected: id === ctx.store.student }, name);
  })).then((options) => { select.replaceChildren(...options); select.value = ctx.store.student; })
    .catch((err) => console.error('The students could not be read', err));
}

function studentSwitcher(ctx, students, run) {
  const select = (h('select', { class: 'gu-select gu-switch', id: 'gu-switch-student', 'aria-label': 'Switch student',
    onChange: () => {
      const id = select.value;
      if (id === ctx.store.student) return;
      run(async () => { await ctx.useStudent(id); await ctx.router.go('grownup/dashboard', { unlocked: true }); });
    } }));
  fillSwitcher(select, ctx, students);
  return select;
}

export function cornerFrame(el, ctx, params, screen, heading) {
  if (!isUnlocked(params)) {
    ctx.router.go('grownup/gate', { next: screen }).catch(( err) => console.error('The grown-up gate could not open', err));
    return null;
  }
  const lock = createLock();
  const go = (name, p) => {
    lock.run(() => ctx.router.go(name, p)).catch((err) => console.warn(`The grown-up corner could not open "${name}"`, err));
  };
  const screens = copyScreens(ctx);
  const title = heading ?? shownLabel(screens.find(([name]) => name === screen)?.[1] ?? SCREENS.find(([name]) => name === screen)?.[1] ?? '', ctx.flavour ?? FLAVOUR);
  const open = (name) => go(`grownup/${name}`, { unlocked: true });
  const here = sectionOf(screen);
  const who = h('div', { class: 'gu-who' });
  const switchTo = (run) => { lock.run(run).catch((err) => console.warn('The other student could not be opened', err)); };
  headers.set(who, switchTo);
  drawWho(who, ctx, switchTo);
  const body = h('div', { class: 'gu-body' });
  const section = SECTIONS.find(([id]) => id === here);
  const mine = section ? screensIn(section[2], screens) : [];
  const detail = section !== undefined && mine.length > 0 && !mine.includes(screen);
  el.append(h('div', { class: 'grownup gu-corner', 'data-screen': screen },
    h('header', { class: 'gu-header' },
      who,
      h('button', { type: 'button', class: 'gu-button gu-leave', 'data-back': 'leave', onClick: () => go('hub') }, 'Back to the game')),
    h('main', { class: 'gu-main' },
      h('div', { class: 'gu-column' },
        unsavedBanner(ctx),
        detail ? h('button', { type: 'button', class: 'gu-link gu-back-link', 'data-back': 'up', onClick: () => open(mine[0]) }, `‹ ${shownLabel(section?.[1] ?? '', ctx.flavour ?? FLAVOUR)}`) : null,
        h('h1', { class: 'gu-title' }, title),
        body)),
    h('nav', { class: 'gu-nav', 'aria-label': 'Grown-up corner' },
      SECTIONS.flatMap(([id, words, names]) => {
        const first = screensIn(names, screens)[0];
        if (!first) return [];
        return [h('button', {
          type: 'button', class: 'gu-tab gu-section-tab', 'data-corner-section': id,
          'aria-current': id === here ? (first === screen ? 'page' : 'true') : null,
          onClick: () => { if (first !== screen) open(first); },
        }, shownLabel(words, ctx.flavour ?? FLAVOUR))];
      }))));
  return body;
}

export function mount(el, ctx, params = {}) {
  if (typeof ctx.settings.pin !== 'string') {
    ctx.router.go('grownup/setup').catch(( err) => console.error('First-run setup could not open', err));
    return () => {};
  }
  const lock = createLock();
  let gone = false;
  const target = params.next === 'assessment' ? 'assessment' : `grownup/${nextScreen(params.next, copyScreens(ctx))}`;
  const choosing = target === 'grownup/level' && ctx.profile?.levelPending === true;
  const carried = Object.fromEntries(FORWARDED.filter((key) => (params)[key] !== undefined)
    .map((key) => [key, (params)[key]]));
  const opened = choosing ? { unlocked: true, firstTime: true } : { ...carried, unlocked: true };
  const cw = childWords(ctx);
  const leave = () => {
    lock.run(() => ctx.router.go('hub')).catch((err) => console.warn('The hub could not open', err));
  };

  const message = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const input = (h('input', {
    type: 'password', class: 'gu-input gu-pin', inputmode: 'numeric', autocomplete: 'off', maxlength: '8', id: 'gu-gate-pin',
  }));
  const form = h('form', { class: 'gu-gate-form', onSubmit: ( event) => {
    event.preventDefault();
    lock.run(async () => {
      if (input.value === '') {
        message.textContent = 'Type the PIN first.';
        input.focus();
        return;
      }
      if (await checkPin(input.value, ctx.settings.pin)) {
        if (isOldPinHash(ctx.settings.pin)) await upgradePin(ctx, input.value);
        ctx.cornerEntry = 'pin';
        await ctx.router.go(target, opened);
        return;
      }
      input.value = '';
      message.textContent = "That PIN doesn't match. Try again, or tap Forgot your PIN? below.";
      input.focus();
    }).catch((err) => console.error('The grown-up corner could not open', err));
  } },
  h('label', { class: 'gu-label', for: 'gu-gate-pin' }, 'PIN'),
  h('div', { class: 'gu-row' }, input, h('button', { type: 'submit', class: 'gu-button gu-primary' }, 'Open')));

  const forgot = h('button', { type: 'button', class: 'gu-link gu-forgot', onClick: () => {
    lock.run(async () => {
      if (!(await askGrownUp(ctx)) || gone) return;
      ctx.cornerEntry = 'sum';
      await ctx.router.go(target, opened);
    }).catch((err) => console.error('The grown-up corner could not open', err));
  } }, 'Forgot your PIN?');

  el.append(h('div', { class: 'grownup' },
    h('img', { class: 'scene-bg', src: artUrl('bg/grownup'), alt: '' }),
    h('div', { class: 'gu-card gu-gate' },
      unsavedBanner(ctx),
      h('h1', { class: 'gu-title' }, 'Grown-ups only'),
      choosing ? h('p', { class: 'gu-note gu-gate-level' }, cw("Before the first adventure, a grown-up chooses your child's lesson. Type your PIN, then choose the lesson your child has been taught up to.")) : null,
      h('p', {}, target === 'assessment' ? 'Type your PIN to start the Reading check.' : 'Type your PIN to open the grown-up corner.'),
      form,
      message,
      h('p', { class: 'gu-forgot-row' }, forgot),
      h('div', { class: 'gu-back' }, backMark(bigButton({ label: 'Back to the game', icon: 'ui/door-button', onClick: leave }), 'leave')))));
  if (!touchOnly()) input.focus();
  return () => { gone = true; closeAdultGate(); };
}
