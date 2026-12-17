import { h } from '../../core/dom.js';
import { FLAVOUR } from '../../core/flavour.js';
import { createLock } from '../../core/lock.js';
import { LAST_LESSON } from '../../curriculum/lessons.js';
import { childWords } from '../../ui/child-words.js';
import { adultGate, closeAdultGate } from '../../ui/adult-gate.js';
import { artUrl, bigButton } from '../../ui/components.js';
import { readSaved } from '../../profile/saved.js';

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

export const hasSoundCheck = (ctx) => hasScreen(ctx, 'soundcheck');

export const copyScreens = (ctx) => (Array.isArray(ctx?.screens) ? ctx.screens : cornerScreens(ctx?.flavour ?? FLAVOUR));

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

export const nextScreen = (next) => {
  const name = currentName(next);
  return SCREENS.some(([screen]) => screen === name) ? (name) : 'dashboard';
};

export function unsavedBanner(ctx) {
  if (ctx.store?.persistent === false) {
    return h('p', { class: 'gu-warning', role: 'status' },
      h('strong', {}, "Progress can't be saved in this browser window."),
      ' Use Backup to keep a copy before you close it.');
  }
  if (ctx.saveFailed !== true) return null;
  const cw = childWords(ctx);
  return h('p', { class: 'gu-warning', role: 'status' },
    h('strong', {}, "The last save didn't work."),
    cw(" Use Backup to keep a copy of your child's progress, then reload the page."));
}

const lessonLine = (ctx) => {
  const n = ctx?.settings?.taughtUpTo;
  return ctx?.profile?.levelPending === true ? 'Lesson not chosen yet' : Number.isInteger(n) ? `Lesson ${n} of ${LAST_LESSON}` : '';
};

export function refreshHeader(el, ctx) {
  const line = el.querySelector('.gu-student');
  if (!line) return;
  line.textContent = line.hasAttribute('data-lesson-only') ? lessonLine(ctx) : studentLine(ctx);
}

function studentSwitcher(ctx, students, run) {
  const select = (h('select', { class: 'gu-select gu-switch', id: 'gu-switch-student', 'aria-label': 'Switch student',
    onChange: () => {
      const id = select.value;
      if (id === ctx.store.student) return;
      run(async () => { await ctx.useStudent(id); await ctx.router.go('grownup/dashboard', { unlocked: true }); });
    } }));
  Promise.all(students.map(async ({ id }) => {
    const name = (await readSaved(ctx.store.base, id)).profile.princessName.trim() || 'Student';
    return h('option', { value: id, 'data-student': id, selected: id === ctx.store.student }, name);
  })).then((options) => { select.replaceChildren(...options); select.value = ctx.store.student; })
    .catch((err) => console.error('The students could not be read', err));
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
  const title = heading ?? screens.find(([name]) => name === screen)?.[1] ?? SCREENS.find(([name]) => name === screen)?.[1] ?? '';
  const open = (name) => go(`grownup/${name}`, { unlocked: true });
  const here = sectionOf(screen);
  const students = typeof ctx.store?.students === 'function' ? ctx.store.students() : [];
  const switching = students.length > 1 && typeof ctx.useStudent === 'function';
  const line = switching ? lessonLine(ctx) : studentLine(ctx);
  const body = h('div', { class: 'gu-body' });
  const section = SECTIONS.find(([id]) => id === here);
  const mine = section ? screensIn(section[2], screens) : [];
  const detail = section !== undefined && mine.length > 0 && !mine.includes(screen);
  el.append(h('div', { class: 'grownup gu-corner', 'data-screen': screen },
    h('header', { class: 'gu-header' },
      h('div', { class: 'gu-who' },
        switching ? studentSwitcher(ctx, students, (run) => { lock.run(run).catch((err) => console.warn('The other student could not be opened', err)); }) : null,
        line === '' ? null : h('p', { class: 'gu-student', 'data-student-line': '', ...(switching ? { 'data-lesson-only': '' } : {}) }, line)),
      h('button', { type: 'button', class: 'gu-button gu-leave', onClick: () => go('hub') }, 'Back to the game')),
    h('nav', { class: 'gu-nav', 'aria-label': 'Grown-up corner' },
      SECTIONS.flatMap(([id, words, names]) => {
        const first = screensIn(names, screens)[0];
        if (!first) return [];
        return [h('button', {
          type: 'button', class: 'gu-tab gu-section-tab', 'data-corner-section': id,
          'aria-current': id === here ? (first === screen ? 'page' : 'true') : null,
          onClick: () => { if (first !== screen) open(first); },
        }, words)];
      })),
    h('main', { class: 'gu-main' },
      h('div', { class: 'gu-column' },
        unsavedBanner(ctx),
        detail ? h('button', { type: 'button', class: 'gu-link gu-back-link', onClick: () => open(mine[0]) }, `‹ ${section?.[1] ?? ''}`) : null,
        h('h1', { class: 'gu-title' }, title),
        body))));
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
      h('div', { class: 'gu-back' }, bigButton({ label: 'Back to the game', icon: 'ui/door-button', onClick: leave })))));
  input.focus();
  return () => { gone = true; closeAdultGate(); };
}
