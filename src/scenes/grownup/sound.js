import { h } from '../../core/dom.js';
import { createLock } from '../../core/lock.js';
import { normalizeSettings } from '../../profile/settings.js';
import { redirectOld } from './gate.js';
import { deviceWords } from '../../core/wording.js';
import { FLAVOUR } from '../../core/flavour.js';

export const TEST_CLIPS = Object.freeze(['v.hub.hello', 'w.cat']);

export const SILENT_SWITCH_TIP = 'iPhone or iPad: if the silent switch on the side shows orange, flip it back, then test again.';
export const VOLUME_WHILE_PLAYING_TIP = "Press the volume up button while Kitty is talking (tap Test sound), so it turns up the game's sound.";

export function fixItLines(flavour = FLAVOUR) {
  const dx = deviceWords(flavour);
  return Object.freeze([
    dx('Turn the volume up: the buttons on the side of a phone or tablet, or the volume keys or speaker icon on a computer.'),
    flavour === 'app' ? VOLUME_WHILE_PLAYING_TIP : SILENT_SWITCH_TIP,
    'Bluetooth: if headphones or a speaker are connected, the sound plays there. Turn them on, or disconnect them.',
    'Do Not Disturb or a Focus mode: on some phones and tablets it quiets apps. Turn it off, then test again.',
    "The game's own sound: the speaker button with a slash, at the top left of the game, turns it off and on. It is also Game sound in Settings.",
  ]);
}

export const FIX_IT = fixItLines();

export const testClip = (audio) => TEST_CLIPS.find((id) => audio?.has?.(id) === true) ?? null;

export function testSoundControls(ctx, { persist = true, primary = true } = {}) {
  const filled = primary ? 'gu-primary ' : '';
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

  const yes = h('button', { type: 'button', class: `gu-button ${filled}gu-heard-yes`, onClick: () => {
    question.hidden = true;
    answer.replaceChildren(h('p', {}, 'Good: the sound works.'));
  } }, 'Yes');
  const no = h('button', { type: 'button', class: 'gu-button gu-heard-no', onClick: () => {
    question.hidden = true;
    answer.replaceChildren(...[
      h('p', {}, 'Try these, one at a time, then test again:'),
      h('ol', { class: 'gu-fix-list' }, fixItLines(ctx.flavour ?? FLAVOUR).map((line) => h('li', {}, line))),
      soundOff() ? onButton() : null,
    ].filter((node) => node !== null));
  } }, 'No');
  question.append(
    h('p', { class: 'gu-label' }, 'Did you hear Kitty?'),
    h('div', { class: 'gu-row' }, yes, no,
      h('button', { type: 'button', class: 'gu-button', onClick: () => play() }, 'Play it again')));

  return h('div', { class: 'gu-test-sound' },
    h('button', { type: 'button', class: `gu-button ${filled}${primary ? 'gu-big ' : ''}gu-test-play`, onClick: () => play() }, 'Test sound'),
    question,
    answer);
}

export function mount(el, ctx, params = {}) {
  return redirectOld('sound', ctx, params);
}
