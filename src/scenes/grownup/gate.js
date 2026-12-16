import { h } from '../../core/dom.js';
import { FLAVOUR } from '../../core/flavour.js';
import { createLock } from '../../core/lock.js';
import { LAST_LESSON } from '../../curriculum/lessons.js';
import { childWords } from '../../ui/child-words.js';
import { adultGate, closeAdultGate } from '../../ui/adult-gate.js';
import { artUrl, bigButton } from '../../ui/components.js';

export const SCREENS = Object.freeze([
  ['dashboard', 'Today'],
  ['skills', 'All skills'],
  ['skill', 'Skill'],
  ['deck', 'Sounds'],
  ['letters', 'Letter writing'],
  ['instant', 'Heart words'],
  ['quest-results', 'Every answer'],
  ['progress', 'Practice and checks'],
  ['passes', 'Passes'],
  ['report', 'Tutor report'],
  ['pages', 'Coloring pages'],
  ['level', 'Level'],
  ['settings', 'More settings'],
  ['sound', 'Sound'],
  ['soundcheck', 'Sound check'],
  ['backup', 'Backup & restore'],
  ['tips', 'How to help at home'],
  ['about', 'About'],
].map((entry) => Object.freeze(entry)));

export const SECTIONS = Object.freeze([
  ['today', 'Today', ['dashboard'], []],
  ['skills', 'Skills', ['skills', 'progress', 'passes'], ['skill', 'deck', 'letters', 'instant', 'quest-results']],
  ['print', 'Report & print', ['report', 'pages'], []],
  ['settings', 'Settings', ['level', 'settings', 'sound', 'soundcheck', 'backup', 'purchases'], []],
  ['help', 'Help', ['tips', 'about', 'privacy', 'credits'], []],
].map(([id, label, screens, details]) => Object.freeze([id, label, Object.freeze(screens), Object.freeze(details)])));

export const screensIn = (names, screens = SCREENS) => names.filter((name) => screens.some(([screen]) => screen === name));

export const cornerScreens = (flavour = FLAVOUR) => (flavour === 'app' ? SCREENS.filter(([name]) => name !== 'soundcheck') : SCREENS);

export const hasSoundCheck = (ctx) => cornerScreens(ctx?.flavour ?? FLAVOUR).some(([name]) => name === 'soundcheck');

export const askGrownUp = (ctx) => (typeof ctx?.adultGate === 'function' ? ctx.adultGate(ctx) : adultGate(ctx));

export const sectionOf = (screen) => SECTIONS.find(([, , names, details]) => names.includes(screen) || details.includes(screen))?.[0] ?? null;

export function studentLine(ctx) {
  const name = typeof ctx?.profile?.princessName === 'string' ? ctx.profile.princessName.trim() : '';
  const n = ctx?.settings?.taughtUpTo;
  const lesson = ctx?.profile?.levelPending === true ? 'Lesson not chosen yet' : Number.isInteger(n) ? `Lesson ${n} of ${LAST_LESSON}` : '';
  return [name, lesson].filter((part) => part !== '').join(' · ');
}

const PIN = /^\d{4,8}$/;

export async function hashPin(pin) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(pin)));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function checkPin(pin, hash) {
  if (typeof hash !== 'string' || hash === '') return false;
  return (await hashPin(pin)) === hash;
}

export const isValidPin = (pin) => typeof pin === 'string' && PIN.test(pin);

export const isUnlocked = (params) => params?.unlocked === true;

export const nextScreen = (next) => (SCREENS.some(([name]) => name === next) ? (next) : 'dashboard');

export function unsavedBanner(ctx) {
  if (ctx.store?.persistent === false) {
    return h('p', { class: 'gu-warning', role: 'status' },
      h('strong', {}, "Progress can't be saved in this browser window."),
      ' Use Backup & restore to keep a copy before you close it.');
  }
  if (ctx.saveFailed !== true) return null;
  const cw = childWords(ctx);
  return h('p', { class: 'gu-warning', role: 'status' },
    h('strong', {}, "The last save didn't work."),
    cw(" Use Backup & restore to keep a copy of your child's progress, then reload the page."));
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
  const screens = cornerScreens(ctx.flavour ?? FLAVOUR);
  const title = heading ?? SCREENS.find(([name]) => name === screen)?.[1] ?? '';
  const label = ( name) => SCREENS.find(([s]) => s === name)?.[1] ?? name;
  const open = (name) => { if (name !== screen) go(`grownup/${name}`, { unlocked: true }); };
  const here = sectionOf(screen);
  const student = studentLine(ctx);
  const body = h('div', { class: 'gu-body' });
  el.append(h('div', { class: 'grownup' },
    h('img', { class: 'scene-bg', src: artUrl('bg/grownup'), alt: '' }),
    h('header', { class: 'gu-header' },
      h('p', { class: 'gu-corner-title' }, 'Grown-up corner'),
      student === '' ? null : h('p', { class: 'gu-student', 'data-student-line': '' }, student),
      h('button', { type: 'button', class: 'gu-button gu-leave', onClick: () => go('hub') }, 'Back to the castle')),
    h('nav', { class: 'gu-nav', 'aria-label': 'Grown-up corner' },
      SECTIONS.flatMap(([id, words, names]) => {
        const mine = screensIn(names, screens);
        if (mine.length === 0) return [];
        const only = mine.length === 1;
        const detail = id === here && !mine.includes(screen);
        const tab = h('button', {
          type: 'button', class: 'gu-tab gu-section-tab', 'data-corner-section': id,
          'aria-current': id === here ? (only && !detail ? 'page' : 'true') : null,
          'aria-expanded': only ? null : String(id === here),
          onClick: () => { if (id !== here || detail) open(mine[0]); },
        }, words);
        if (only || id !== here) return [tab];
        return [tab, ...mine.map((name, i) => h('button', {
          type: 'button', class: 'gu-tab gu-subtab', 'aria-current': name === screen ? 'page' : detail && i === 0 ? 'true' : null,
          onClick: () => { if (name !== screen) open(name); },
        }, label(name)))];
      })),
    h('main', { class: 'gu-main' }, unsavedBanner(ctx), h('h1', { class: 'gu-title' }, title), body)));
  return body;
}

export function mount(el, ctx, params = {}) {
  if (typeof ctx.settings.pin !== 'string') {
    ctx.router.go('grownup/setup').catch(( err) => console.error('First-run setup could not open', err));
    return () => {};
  }
  const lock = createLock();
  let gone = false;
  const target = params.next === 'assessment' ? 'assessment' : `grownup/${nextScreen(params.next)}`;
  const choosing = target === 'grownup/level' && ctx.profile?.levelPending === true;
  const opened = choosing ? { unlocked: true, firstTime: true } : { unlocked: true };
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
      if (await checkPin(input.value, ctx.settings.pin)) { ctx.cornerEntry = 'pin'; await ctx.router.go(target, opened); return; }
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
      h('p', {}, 'Type your PIN to open the grown-up corner.'),
      form,
      message,
      h('p', { class: 'gu-forgot-row' }, forgot),
      h('div', { class: 'gu-back' }, bigButton({ label: 'Back to the castle', icon: 'ui/door-button', onClick: leave })))));
  input.focus();
  return () => { gone = true; closeAdultGate(); };
}
