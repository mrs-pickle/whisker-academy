import { h } from '../../core/dom.js';
import { childWords } from '../../ui/child-words.js';
import { COPILOT_HELP } from '../../ui/components.js';
import { FLAVOUR } from '../../core/flavour.js';
import { BRAND } from '../../core/brand.js';
import { deviceWords } from '../../core/wording.js';
import { canPrint } from '../../ui/print-pages.js';
import { NARRATION_CREDIT, NOTICES, PRIVACY_PAGE, SOUNDS_CREDIT } from './about.js';
import { createLock } from '../../core/lock.js';
import { appVersion } from '../../core/platform.js';
import { cornerFrame, hasScreen } from './gate.js';

export const STOP_TIP = 'To stop part-way, press the Home button (the house), or close the tab. The rounds finished are kept, and the next visit carries on from the next stone.';
export const PRINT_TIP = 'To print a coloring page, open it in the color-in room and hold the print button for 3 seconds. To print every page your child has earned and not printed yet, press Print new pages in Report & print.';

export const UNDO_TIP = 'Tapped by mistake? Press ↶ Undo. It takes back your last tap, and the word comes up again.';
export const CONTINUE_TIP = 'At the end of a part, you get one more step: Continue or Undo. Press 1 or Enter to go on.';
export const PASS_TIP = 'Stuck? Press → Pass (key 4). It is not scored, and it comes back at the end of the lesson and early in a later one.';
export const TAKE_BACK_TIP = 'When your child builds a word, the big ⌫ button takes back the last letter. So does the Backspace key. It never counts as a miss.';

export const TIPS = Object.freeze([
  COPILOT_HELP,
  'Say "check each sound" instead of giving the word.',
  'Praise effort specifically: name what your child did ("You checked every sound before you said it").',
  'Never compare your child with other children, or with how fast anyone else reads.',
  'This game supplements tutoring; it does not replace it.',
]);

export function mount(el, ctx, params = {}) {
  const body = cornerFrame(el, ctx, params, 'tips');
  if (!body) return () => {};
  const cw = childWords(ctx);
  const family = (ctx.flavour ?? FLAVOUR) !== 'app';
  const dx = deviceWords(ctx.flavour ?? FLAVOUR);
  const brand = ctx.brand ?? BRAND;
  const printing = canPrint({ flavour: ctx.flavour ?? FLAVOUR });
  const credits = creditsFold(family);
  const email = family ? null : brand.supportEmail ?? null;
  const version = family ? null : h('p', { class: 'gu-hint gu-version', hidden: true });
  if (version) {
    appVersion(ctx.plugins).then((v) => {
      if (!v) return;
      version.textContent = `Version ${v}`;
      version.hidden = false;
    }).catch(() => {});
  }
  const privacyScreen = hasScreen(ctx, 'privacy');
  const creditsScreen = hasScreen(ctx, 'credits');
  const lock = createLock();
  const open = (name) => { lock.run(() => ctx.router.go(`grownup/${name}`, { unlocked: true })).catch((err) => console.warn(`${name} could not open`, err)); };
  const fold = (title, ...children) => h('details', { class: 'gu-fold' }, h('summary', {}, title), ...children);
  body.append(...[
    h('h2', { class: 'gu-subtitle' }, `${TIPS.length} ways to help at home`),
    h('ol', { class: 'gu-tips' }, TIPS.map((tip) => h('li', {}, cw(tip)))),
    printing ? fold('Printing a coloring page', h('p', {}, cw(PRINT_TIP))) : null,
    fold('During a lesson',
      h('p', {}, UNDO_TIP),
      h('p', {}, CONTINUE_TIP),
      h('p', {}, PASS_TIP),
      h('p', {}, cw(TAKE_BACK_TIP)),
      h('p', {}, cw('Before each adventure, "Grown-up playing today?" asks Yes or No. With no grown-up, choose No: those moments become self-checks.')),
      h('p', {}, cw(dx(STOP_TIP)))),
    fold('Using a keyboard',
      h('p', {}, 'On the Grown-up\'s turn, press 1 for ✓ Yes, 2 for ↻ Try again, 3 for 🔊 Help, and 4 for → Pass. The "?" on the banner shows the scoring rule.')),
    fold('About Whisker Academy',
      h('p', {}, cw(`${brand.title} is a home practice game for reading and spelling, played with a grown-up beside your child.`)),
      h('p', {}, 'It practices only what has been taught, in UFLI Foundations order.'),
      h('p', {}, 'Nothing leaves this device unless you share it.'),
      email ? h('p', { class: 'gu-email' }, `Questions or problems? Write to us at ${email}.`) : null,
      version),
    h('p', { class: 'gu-row gu-wrap gu-help-links' },
      privacyScreen
        ? h('button', { type: 'button', class: 'gu-link gu-privacy-link', onClick: () => open('privacy') }, 'Privacy')
        : h('a', { class: 'gu-link gu-privacy-link', href: PRIVACY_PAGE, target: '_blank', rel: 'noopener' }, 'Privacy'),
      creditsScreen ? h('span', { class: 'gu-sep', 'aria-hidden': 'true' }, '·') : null,
      creditsScreen ? h('button', { type: 'button', class: 'gu-link gu-credits-link', onClick: () => open('credits') }, 'Credits') : null),
    creditsScreen ? null : credits,
  ].filter((node) => node !== null));
  return () => {};
}

function creditsFold(family) {
  return h('details', { class: 'gu-fold gu-credits', id: 'credits' },
    h('summary', {}, 'Credits'),
    family ? h('p', {}, NARRATION_CREDIT) : null,
    h('p', {}, SOUNDS_CREDIT),
    h('p', {}, NOTICES[0]),
    h('p', {}, 'Third-party material used in this game:'),
    h('ul', { class: 'gu-notices' }, NOTICES.slice(1).map((notice) => h('li', {}, notice))));
}
