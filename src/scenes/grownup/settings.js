import { h } from '../../core/dom.js';
import { createLock } from '../../core/lock.js';
import { TINTS } from '../../core/stage.js';
import { LESSONS } from '../../curriculum/lessons.js';
import { HEROES, heroOf, withHero } from '../../profile/hero.js';
import { childWords } from '../../ui/child-words.js';
import { MIX_IT_UP, normalizeSettings } from '../../profile/settings.js';
import { BREAK_STYLES } from '../break.js';
import { askGrownUp, checkPin, cornerFrame, hashPin, isValidPin, refreshHeader } from './gate.js';
import { cleanName, HERO_LABELS, NAME_MAX } from './setup.js';
import { testSoundControls } from './sound.js';
import { closeAdultGate } from '../../ui/adult-gate.js';
import { deviceWords } from '../../core/wording.js';
const DX = deviceWords();


export const SETTING_HELP = Object.freeze(Object.fromEntries(Object.entries({
  taughtUpTo: { label: "Your child's lesson",
    short: 'Pick the last lesson your child was taught.',
    more: "Everything your child reads or spells uses only what is taught up to this lesson. Moving up brings that lesson's heart words in as learning. Moving back hides later words; their progress is kept. Rewards and history always stay." },
  autoMoveUp: { label: 'Move up on its own',
    short: 'When your child gets 85% or more right in a lesson, the game moves up. You can always move back.',
    more: 'Only answers the game can mark count, at least 10 of them, and a Pass counts as a miss. Anything missed in that lesson comes back early. If you move back while this is on, a good lesson moves up again.' },
  sessionMinutes: { label: 'Session length',
    short: "About how long a day's adventure lasts, with short movement breaks between rounds." },
  copilot: { label: 'A grown-up helper plays along',
    short: 'On: you mark each word your child reads. Off: the words are self-checked and not scored.',
    more: 'Your child can switch it at the start of each session, on the screen "Grown-up playing today?".' },
  sShContrast: { label: 'Practice s vs sh (sip, ship)',
    short: 'Puts s and sh side by side as choices, so your child hears the difference.',
    more: "On by default. Off: sh words are still read and spelled, but s is never offered beside sh as a choice." },
  ieEmphasis: { label: 'Extra short i and short e practice',
    short: 'More listening pairs like pig and peg, and more words with short i or e.' },
  endingPairs: { label: 'Words that differ at the end (bus, but)',
    short: 'Listening pairs that differ only in the last sound, once both words are taught.' },
  wordsAlone: { label: 'Words alone after the story',
    short: 'After story time, 3 or 4 words from the page, each alone on a card.',
    more: 'This is how a tutor shows single words. The sound cards give up as many places, so the lesson is no longer.' },
  writeIt: { label: 'Write a missed word',
    short: 'Now and then, after a missed word, your child writes it and checks it. Never scored.',
    more: 'At most twice a lesson: the word shows large, each sound plays, then your child writes it on the screen pad or on paper and flips to compare.' },
  newWordPace: { label: 'New words each lesson',
    short: 'How many new words come into each session. Usual suits most children.',
    more: 'Fewer is for a child who likes more practice first. More is for a child racing ahead. Every choice uses only the lessons taught so far.' },
  cardRoutine: { label: 'How sound cards are said',
    short: "Match the tutor's drill: the sound only, or letter name, key word, then sound.",
    more: 'Letter name, key word, sound is used only for cards that have a key word.' },
  breakStyle: { label: 'Movement breaks',
    short: 'The kind of short movement break between rounds. Mix it up plays all five in turn.' },
  textSpacing: { label: 'Text spacing',
    short: 'Wide spaces the letters and words a little further apart.' },
  tint: { label: 'Background color',
    short: 'Changes the background color of the game.' },
  muted: { label: 'Game sound',
    short: 'Off: nothing in the game plays aloud. Kept on this device for every student.',
    more: 'It is the same as the speaker button with a slash at the top left of the game. Pressing the replay speaker while the sound is off turns it back on.' },
  pin: { label: 'Change PIN',
    short: 'The PIN opens this corner: 4 to 8 digits. Changing it asks the sum too.',
    more: "If you forget the PIN, tap \"Forgot your PIN?\" on the gate and answer a grown-up's sum, then choose a new one here." },
  printWords: { label: 'Add a "Words I can read" strip',
    short: 'Prints up to 4 words your child built that day along the bottom of the page.' },
  flash: { label: "Kitty's blink game",
    short: 'A quick word-flash game on reread days. Optional.',
    more: 'On by default. It opens only once your child reads 20 words well. A word shows, then fades; your child can peek again, with no time limit. Research offers it only as an option once accuracy is secure; rereads build fluency.' },
  tipsSeen: { label: 'Show grown-up tips again',
    short: 'Each tip for you shows once, the first time it is needed. This brings them all back.' },
}).map(([key, entry]) => [key, Object.freeze({ ...entry, help: entry.more ? `${entry.short} ${entry.more}` : entry.short })])));

export const SETTING_GROUPS = Object.freeze([
  ['Everyday', ['sessionMinutes', 'muted', 'breakStyle', 'copilot'], { open: true }],
  ['Easier to see', ['textSpacing', 'tint'], {}],
  ['Teaching choices', ['sShContrast', 'ieEmphasis', 'endingPairs', 'wordsAlone', 'writeIt', 'newWordPace', 'cardRoutine', 'flash'], { summary: 'Most families leave these as they are.' }],
  ['Names, PIN and tips', ['names', 'pin', 'tipsSeen'], {}],
].map(([label, keys, options]) => Object.freeze([label, Object.freeze(keys), Object.freeze(options)])));

export const SET_ELSEWHERE = Object.freeze({ taughtUpTo: 'level', autoMoveUp: 'level', printWords: 'report' });

const capitalized = (id) => id.charAt(0).toUpperCase() + id.slice(1);
const BREAK_LABELS = Object.freeze({ ballet: 'Ballet', jumps: 'Jumping', swim: 'Swimming', stretch: 'Cat stretch', parade: 'Royal parade' });

const CHOICES = Object.freeze({
  autoMoveUp: [[true, 'On'], [false, 'Off']],
  sessionMinutes: [[10, '10 minutes'], [15, '15 minutes'], [20, '20 minutes']],
  copilot: [[true, 'On'], [false, 'Off']],
  sShContrast: [[true, 'On'], [false, 'Off']],
  ieEmphasis: [[true, 'On'], [false, 'Off']],
  endingPairs: [[true, 'On'], [false, 'Off']],
  writeIt: [[true, 'On'], [false, 'Off']],
  wordsAlone: [[true, 'On'], [false, 'Off']],
  newWordPace: [['gentle', 'Fewer'], ['steady', 'Usual'], ['quick', 'More']],
  flash: [[true, 'On'], [false, 'Off']],
  cardRoutine: [['sound', 'Sound only'], ['name-key-sound', 'Letter name, key word, sound']],
  breakStyle: [[MIX_IT_UP, 'Mix it up'], ...BREAK_STYLES.map((style) => [style, BREAK_LABELS[ (style)] ?? capitalized(style)])],
  textSpacing: [['normal', 'Normal'], ['wide', 'Wide']],
  tint: TINTS.map((tint) => [tint, capitalized(tint)]),
  muted: [[false, 'On'], [true, 'Off']],
});

export const moreAbout = (text, cw = (t) => t) => (text ? h('details', { class: 'gu-more-about' }, h('summary', {}, 'More about this'), h('p', { class: 'gu-help' }, cw(text))) : null);

export const updateSetting = (settings, key, value) => normalizeSettings({ ...settings, [key]: value });

export function newHeartWords(instant, taughtUpTo) {
  const words = LESSONS.filter((lesson) => lesson.n <= taughtUpTo).flatMap((lesson) => lesson.heartWords);
  return [...new Set(words)].filter((word) => !Object.hasOwn(instant, word));
}

export async function checkPinChange({ current, next, again, hash, viaSum }) {
  if (!viaSum && !(await checkPin(current, hash))) return "The current PIN doesn't match.";
  if (!isValidPin(next)) return 'Choose a new PIN of 4 to 8 digits.';
  if (next !== again) return "The two new PINs don't match.";
  return null;
}

export function mount(el, ctx, params = {}) {
  const body = cornerFrame(el, ctx, params, 'settings');
  if (!body) return () => {};
  const cw = childWords(ctx);

  const status = h('p', { class: 'gu-saved', role: 'status', 'aria-live': 'polite' });
  const say = (text) => { status.textContent = text; };
  const save = async () => {
    try {
      await ctx.save();
      say('Saved.');
    } catch (err) {
      console.error('Settings could not be saved', err);
      say(DX("Saving didn't work in this browser window."));
    }
  };
  const change = (key, value) => {
    ctx.settings = updateSetting(ctx.settings, key, value);
    save();
  };

  const named = [];
  const withName = (node, text) => {
    if (node) { node.textContent = cw(text); named.push([node, text]); }
    return node;
  };
  const moreNamed = (text) => {
    const more = moreAbout(text, cw);
    if (more && text) withName( (more.querySelector('.gu-help')), text);
    return more;
  };

  const row = (key, ...control) => h('section', { class: 'gu-setting', 'data-setting': key },
    withName(h('h3', { class: 'gu-setting-label', id: `gu-set-${key}` }), SETTING_HELP[key].label),
    withName(h('p', { class: 'gu-help', id: `gu-set-${key}-help` }), SETTING_HELP[key].short),
    ...control.filter((c) => c !== null && c !== false),
    moreNamed(SETTING_HELP[key].more));

  const segmented = (key) => {
    const group = h('div', { class: 'gu-segmented', role: 'group', 'aria-labelledby': `gu-set-${key}`, 'aria-describedby': `gu-set-${key}-help` });
    const draw = () => group.replaceChildren(...CHOICES[key].map(([value, label]) => h('button', {
      type: 'button', class: 'gu-choice', 'aria-pressed': String(ctx.settings[key] === value),
      onClick: () => { change(key, value); draw(); },
    }, label)));
    draw();
    return group;
  };

  const viaSum = ctx.cornerEntry === 'sum';
  const pinMessage = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const pinField = (label, id) => h('div', { class: 'gu-field' }, h('label', { class: 'gu-label', for: id }, label),
    h('input', { class: 'gu-input', id, type: 'password', inputmode: 'numeric', maxlength: '8', autocomplete: 'off' }));
  const pinLock = createLock();
  const pinForm = h('form', { class: 'gu-pin-form', onSubmit: ( event) => {
    event.preventDefault();
    const value = ( id) => (pinForm.querySelector(`[id="${id}"]`))?.value ?? '';
    const typed = { current: value('gu-pin-old'), next: value('gu-pin-new'), again: value('gu-pin-new2') };
    return pinLock.run(async () => {
      const problem = await checkPinChange({ ...typed, hash: ctx.settings.pin, viaSum });
      if (problem) { pinMessage.textContent = problem; return; }
      pinMessage.textContent = '';
      if (!(await askGrownUp(ctx))) { pinMessage.textContent = 'The PIN was not changed.'; return; }
      const pin = await hashPin(typed.next);
      ctx.settings = updateSetting(ctx.settings, 'pin', pin);
      for (const input of pinForm.querySelectorAll('input')) (input).value = '';
      pinMessage.textContent = 'The PIN is changed.';
      save();
    });
  } },
  viaSum && h('p', { class: 'gu-hint' }, "You opened the corner with the grown-up's sum, so the current PIN isn't asked for. Choose a new one."),
  h('div', { class: 'gu-row gu-wrap' }, ...(viaSum ? [] : [pinField('Current PIN', 'gu-pin-old')]), pinField('New PIN', 'gu-pin-new'), pinField('New PIN again', 'gu-pin-new2')),
  h('button', { type: 'submit', class: 'gu-button' }, 'Change PIN'),
  pinMessage);

  const tipsMessage = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const tipsAgain = h('button', { type: 'button', class: 'gu-button', onClick: () => {
    change('tipsSeen', {});
    tipsMessage.textContent = 'The grown-up tips will show again, each the next time it is needed.';
  } }, 'Show grown-up tips again');

  const heroChoices = h('div', { class: 'gu-segmented', role: 'group', 'aria-label': 'The hero' });
  const drawHero = () => heroChoices.replaceChildren(...HEROES.map((hero) => h('button', {
    type: 'button', class: 'gu-choice', 'aria-pressed': String(heroOf(ctx.profile) === hero),
    onClick: () => { ctx.profile = withHero(ctx.profile, hero); drawHero(); save(); },
  }, HERO_LABELS[hero])));
  drawHero();

  const nameMessage = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const nameField = (label, id, value, named = false) => h('div', { class: 'gu-field' },
    named ? withName(h('label', { class: 'gu-label', for: id }), label) : h('label', { class: 'gu-label', for: id }, label),
    h('input', { class: 'gu-input', id, value, maxlength: String(NAME_MAX), autocomplete: 'off' }));
  const nameForm = h('form', { class: 'gu-name-form', onSubmit: ( event) => {
    event.preventDefault();
    const princessName = cleanName( (nameForm.querySelector('[id="gu-name-princess"]')).value);
    const kittenName = cleanName( (nameForm.querySelector('[id="gu-name-kitten"]')).value);
    if (!princessName || !kittenName) { nameMessage.textContent = 'Both names are needed.'; return; }
    ctx.profile = { ...ctx.profile, princessName: princessName.slice(0, NAME_MAX), kittenName: kittenName.slice(0, NAME_MAX) };
    nameMessage.textContent = 'Names saved.';
    for (const [node, text] of named) node.textContent = cw(text);
    save().then(() => refreshHeader(el, ctx));
  } },
  h('div', { class: 'gu-row gu-wrap' },
    nameField("Your child's name", 'gu-name-princess', ctx.profile.princessName ?? ''),
    nameField("The kitten's name", 'gu-name-kitten', ctx.profile.kittenName ?? '', true)),
  h('button', { type: 'submit', class: 'gu-button' }, 'Save names'),
  nameMessage);

  const rows = {
    names: () => h('section', { class: 'gu-setting', 'data-setting': 'names' },
      h('h3', { class: 'gu-setting-label' }, 'Names and hero'),
      withName(h('p', { class: 'gu-help' }), 'The names your child sees in the game, for the hero and the kitten.'),
      h('div', { 'data-setting': 'hero' },
        h('p', { class: 'gu-label' }, 'The hero'),
        heroChoices,
        moreNamed('The hero your child sees, and the word the narrator uses. Coloring pages already earned keep their pictures.')),
      nameForm),
    pin: () => row('pin', pinForm),
    tipsSeen: () => row('tipsSeen', tipsAgain, tipsMessage),
    muted: () => row('muted', segmented('muted'), h('div', { class: 'gu-test-row' }, testSoundControls(ctx, { primary: false }))),
  };
  body.append(
    status,
    ...SETTING_GROUPS.map(([label, keys, options]) => h('details', { class: 'gu-group', 'data-group': label, ...(options.open ? { open: true } : {}) },
      h('summary', { class: 'gu-group-summary' }, label, options.summary ? h('span', { class: 'gu-group-note' }, ` ${options.summary}`) : null),
      keys.map((key) => (rows[key] ? rows[key]() : row( (key), segmented( (key))))))));
  return () => { closeAdultGate(); };
}
