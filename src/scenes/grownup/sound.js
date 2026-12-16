import { h } from '../../core/dom.js';
import { FLAVOUR } from '../../core/flavour.js';
import { createLock } from '../../core/lock.js';
import { childWords } from '../../ui/child-words.js';
import { normalizeSettings } from '../../profile/settings.js';
import { cornerFrame } from './gate.js';

export const TEST_CLIPS = Object.freeze(['v.hub.hello', 'w.cat']);

export const FIX_IT = Object.freeze([
  'Turn the volume up: the buttons on the side of a phone or tablet, or the volume keys or speaker icon on a computer.',
  'iPhone or iPad: if the silent switch on the side shows orange, flip it back, then test again.',
  'Bluetooth: if headphones or a speaker are connected, the sound plays there. Turn them on, or disconnect them.',
  'Do Not Disturb or a Focus mode: on some phones and tablets it quiets apps. Turn it off, then test again.',
  "The game's own sound: the speaker button with a slash, at the top left of the game, turns it off and on. It is also Game sound in More settings.",
]);

export const testClip = (audio) => TEST_CLIPS.find((id) => audio?.has?.(id) === true) ?? null;

export function testSoundControls(ctx, { persist = true } = {}) {
  const lock = createLock();
  const question = h('div', { class: 'gu-test-question', hidden: true });
  const answer = h('div', { class: 'gu-test-answer', role: 'status', 'aria-live': 'polite' });

  const soundOff = () => ctx.settings?.muted === true;
  const turnOn = () => lock.run(async () => {
    ctx.settings = normalizeSettings({ ...ctx.settings, muted: false });
    if (persist) {
      try {
        await ctx.save();
      } catch (err) {
        console.error('The game sound could not be saved', err);
      }
    }
    play();
  }).catch((err) => console.error('The game sound could not be turned on', err));
  const onButton = () => h('button', { type: 'button', class: 'gu-button gu-sound-on', onClick: () => { turnOn(); } }, "Turn the game's sound on");

  const play = () => {
    answer.replaceChildren();
    if (soundOff()) {
      question.hidden = true;
      answer.replaceChildren(
        h('p', {}, h('strong', {}, "The game's sound is off,"), ' so nothing plays. Turn it on, then test again.'),
        onButton());
      return;
    }
    const clip = testClip(ctx.audio);
    if (clip === null) {
      question.hidden = true;
      answer.replaceChildren(h('p', {}, "The game's sound files aren't here yet, so there is nothing to play."));
      return;
    }
    ctx.audio.play(clip)?.catch?.(( err) => console.warn('The test sound could not play', err));
    question.hidden = false;
  };

  const yes = h('button', { type: 'button', class: 'gu-button gu-primary gu-heard-yes', onClick: () => {
    question.hidden = true;
    answer.replaceChildren(h('p', {}, 'Good: the sound works.'));
  } }, 'Yes');
  const no = h('button', { type: 'button', class: 'gu-button gu-heard-no', onClick: () => {
    question.hidden = true;
    answer.replaceChildren(...[
      h('p', {}, 'Try these, one at a time, then test again:'),
      h('ol', { class: 'gu-fix-list' }, FIX_IT.map((line) => h('li', {}, line))),
      soundOff() ? onButton() : null,
    ].filter((node) => node !== null));
  } }, 'No');
  question.append(
    h('p', { class: 'gu-label' }, 'Did you hear Kitty?'),
    h('div', { class: 'gu-row' }, yes, no,
      h('button', { type: 'button', class: 'gu-button', onClick: () => play() }, 'Play it again')));

  return h('div', { class: 'gu-test-sound' },
    h('button', { type: 'button', class: 'gu-button gu-primary gu-big gu-test-play', onClick: () => play() }, 'Test sound'),
    question,
    answer);
}

export function mount(el, ctx, params = {}) {
  const body = cornerFrame(el, ctx, params, 'sound');
  if (!body) return () => {};
  const cw = childWords(ctx);
  const family = (ctx.flavour ?? FLAVOUR) !== 'app';
  body.append(...[
    h('section', { class: 'gu-setting', 'data-setting': 'test-sound' },
      h('h2', { class: 'gu-setting-label' }, 'Test sound'),
      h('p', { class: 'gu-help' }, 'Kitty says hello. If you hear Kitty, the sound is working. This test only plays a sound; it never uses the microphone.'),
      testSoundControls(ctx)),
    family ? h('section', { class: 'gu-setting', 'data-setting': 'sound-check' },
      h('h2', { class: 'gu-setting-label' }, 'Sound check'),
      h('p', { class: 'gu-help' }, cw("Every clip the narrator says, to listen to, flag or record again in your own voice. You don't need it to play.")),
      h('button', { type: 'button', class: 'gu-button', onClick: () => {
        ctx.router.go('grownup/soundcheck', { unlocked: true }).catch(( err) => console.warn('Sound check could not open', err));
      } }, 'Open Sound check')) : null,
  ].filter((node) => node !== null));
  return () => { ctx.audio?.stop?.(); };
}
