import { h } from '../../core/dom.js';
import { TINTS } from '../../core/stage.js';
import { LESSONS } from '../../curriculum/lessons.js';
import { HEROES, heroOf, withHero } from '../../profile/hero.js';
import { childWords } from '../../ui/child-words.js';
import { MIX_IT_UP, normalizeSettings } from '../../profile/settings.js';
import { BREAK_STYLES } from '../break.js';
import { askGrownUp, checkPin, cornerFrame, hashPin, hasSoundCheck, isValidPin } from './gate.js';
import { cleanName, HERO_LABELS, NAME_MAX } from './setup.js';
import { startOverSection } from './start-over.js';
import { closeAdultGate } from '../../ui/adult-gate.js';


export const SETTING_HELP = Object.freeze({
  taughtUpTo: { label: "Your child's lesson",
    help: "The UFLI lesson your child is on. Everything your child reads or spells uses only patterns up to this lesson. Your child's tutor can move it here at any time; each move asks first, and is kept as \"set by you\" beside the game's own moves. With Move up automatically on, the game also moves up by itself, one UFLI lesson at a time, after a session that goes well. Moving up here brings the heart words of each new lesson onto the heart word list (Skills > Heart words) as learning, the same as when the game moves up: the game teaches them, and a word becomes known once your child reads it well. Moving back hides later words from the sessions; the progress on them is kept for when the lesson moves up again. Rewards and history always stay." },
  autoMoveUp: { label: 'Move up automatically',
    help: "When your child finishes a session with 85% or better, once some of the current UFLI lesson's own words have come up, the game moves to the next UFLI lesson. The score counts only answers the game can mark, at least 10 of them: self-checked answers are left out, and each Pass counts as a miss. There is no daily limit: a good Play more session moves up too. Anything missed or passed in that session comes back early in the next sessions until your child gets it right. Heart words from a lesson the game moves into are taught as learning words, not marked known. If you move the lesson back while this is on, the next good session moves it up again: turn this off to keep the lesson where you set it." },
  sessionMinutes: { label: 'Session length',
    help: "About how long a day's adventure lasts, in active minutes, with short movement breaks between rounds." },
  copilot: { label: 'A grown-up helper plays along',
    help: "Whether a grown-up usually sits with your child. On: you judge the reading with ✓ Yes, ↻ Try again or 🔊 Help. Off: your child hears the word or sound said and self-checks, and those moments aren't scored. Your child can switch it at the start of each session." },
  sShContrast: { label: 's and sh contrasts',
    help: "On: 's' and 'sh' are put side by side as choices: listening pairs from lesson 45 (sip or ship?), sound cards, letter tiles and word chains. Off: 'sh' words are still read and spelled, but 's' is never put beside 'sh' as a choice." },
  ieEmphasis: { label: 'Extra short i and short e practice',
    help: 'Adds i/e listening pairs (pig/peg, sit/set) and picks words with short i or e more often.' },
  endingPairs: { label: 'Ending sound pairs',
    help: 'Listening pairs that differ only in the last sound, such as bus or but, kiss or kit, back or bat. A pair comes when it is new or due for review, and only once your child\'s tutor has taught both words.' },
  wordsAlone: { label: 'Words alone after the story',
    help: 'Right after story time, 3 or 4 short words from the page just read, each on its own card with no picture and no sentence, to read the way a tutor shows single words. The sound cards give up as many places, so the lesson does not grow longer.' },
  writeIt: { label: 'Write it after a missed word',
    help: 'Now and then, at most twice a lesson, after a missed word: the word shows large, your child taps each sound as it plays, then writes it on the screen pad or on paper, chalkboard or sand, and flips to compare. Your child checks it, alone. It is never scored and never comes during a break.' },
  newWordPace: { label: 'New-word pace',
    help: "How many new words come into each session. Steady is the usual pace. Gentle brings fewer, for a child who likes more practice first. Quick brings more, and more again in a big lesson, for a child racing ahead; with \"Play more\" at the end of a session your child can play several sessions a day, each with its own new words. Every pace uses only the lessons taught up to the current one: once they have all come up, they are practiced until the lesson moves on." },
  cardRoutine: { label: 'Sound card routine',
    help: "How your child answers a sound card, to match the tutor's drill. \"Letter name, key word, sound\" is used only for cards with a key word (set them in Skills > Sounds); other cards stay sound only." },
  breakStyle: { label: 'Movement break style',
    help: 'The kind of 30–60 second movement break between rounds. Mix it up plays all five in turn, so none comes back until the others have had a go. Pick one to play only that.' },
  textSpacing: { label: 'Text spacing',
    help: 'Wide spaces the letters and the words a little further apart.' },
  tint: { label: 'Background tint',
    help: 'Changes the background color of the game.' },
  muted: { label: 'Game sound',
    help: 'Off: nothing in the game plays aloud, not the narrator, the words and sounds, your recordings or the effects, and nothing waits for them. It is the same as the speaker-with-a-slash button beside the replay speaker at the top left, and it is kept on this device for both students. Pressing the replay speaker while the sound is off turns it back on.' },
  pin: { label: 'Grown-up PIN',
    help: "The PIN that opens this corner (4 to 8 digits). If you forget it, tap \"Forgot your PIN?\" on the gate and answer a grown-up's sum, then choose a new PIN here. Changing the PIN asks the sum too." },
  printWords: { label: '"Words I can read" strip',
    help: 'A printed coloring page has a line along the bottom with up to 4 words your child built that day, like "Words I can read: mop • net • bell". Turn it off to print the page alone.' },
  flash: { label: "Kitty's blink game",
    help: "On: at the end of story time on a reread day (every 5th lesson), with you alongside, a word your child already reads well shows, then fades. Your child can peek again as often as needed, and there is never a limit on answering; the word always comes back with its sound. It opens only once your child reads 20 words well, with high accuracy over the last 5 sessions, so it may not appear for a while. The research suggests this only as an option once accuracy is secure, and found no study of it as training; rereads are what build fluency. If your child dislikes it, turn it off: nothing is lost." },
  tipsSeen: { label: 'Grown-up tips',
    help: 'Directions meant for you (when to judge, waiting before you help, when to start timing) are never spoken aloud. Each shows once, in a small box, the first time it is needed, and goes after your first tap. Press the button to see them all once more.' },
});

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
  newWordPace: [['gentle', 'Gentle'], ['steady', 'Steady'], ['quick', 'Quick']],
  flash: [[true, 'On'], [false, 'Off']],
  cardRoutine: [['sound', 'Sound only'], ['name-key-sound', 'Letter name, key word, sound']],
  breakStyle: [[MIX_IT_UP, 'Mix it up'], ...BREAK_STYLES.map((style) => [style, BREAK_LABELS[ (style)] ?? capitalized(style)])],
  textSpacing: [['normal', 'Normal'], ['wide', 'Wide']],
  tint: TINTS.map((tint) => [tint, capitalized(tint)]),
  muted: [[false, 'On'], [true, 'Off']],
});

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
      say("Saving didn't work in this browser window.");
    }
  };
  const change = (key, value) => {
    ctx.settings = updateSetting(ctx.settings, key, value);
    save();
  };

  const row = (key, ...control) => h('section', { class: 'gu-setting', 'data-setting': key },
    h('h2', { class: 'gu-setting-label' }, cw(SETTING_HELP[key].label)),
    h('p', { class: 'gu-help' }, cw(SETTING_HELP[key].help)),
    ...control);

  const segmented = (key) => {
    const group = h('div', { class: 'gu-segmented', role: 'group', 'aria-label': cw(SETTING_HELP[key].label) });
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
  const pinForm = h('form', { class: 'gu-pin-form', onSubmit: async ( event) => {
    event.preventDefault();
    const value = ( id) => (pinForm.querySelector(`[id="${id}"]`))?.value ?? '';
    const problem = await checkPinChange({ current: value('gu-pin-old'), next: value('gu-pin-new'), again: value('gu-pin-new2'), hash: ctx.settings.pin, viaSum });
    if (problem) { pinMessage.textContent = problem; return; }
    pinMessage.textContent = '';
    if (!(await askGrownUp(ctx))) { pinMessage.textContent = 'The PIN was not changed.'; return; }
    ctx.settings = updateSetting(ctx.settings, 'pin', await hashPin(value('gu-pin-new')));
    for (const input of pinForm.querySelectorAll('input')) (input).value = '';
    pinMessage.textContent = 'The PIN is changed.';
    save();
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
  const nameField = (label, id, value) => h('div', { class: 'gu-field' }, h('label', { class: 'gu-label', for: id }, label),
    h('input', { class: 'gu-input', id, value, maxlength: String(NAME_MAX), autocomplete: 'off' }));
  const nameForm = h('form', { class: 'gu-name-form', onSubmit: ( event) => {
    event.preventDefault();
    const princessName = cleanName( (nameForm.querySelector('#gu-name-princess')).value);
    const kittenName = cleanName( (nameForm.querySelector('#gu-name-kitten')).value);
    if (!princessName || !kittenName) { nameMessage.textContent = 'Both names are needed.'; return; }
    ctx.profile = { ...ctx.profile, princessName: princessName.slice(0, NAME_MAX), kittenName: kittenName.slice(0, NAME_MAX) };
    nameMessage.textContent = 'Names saved.';
    save();
  } },
  h('div', { class: 'gu-row gu-wrap' },
    nameField("Your child's name", 'gu-name-princess', ctx.profile.princessName ?? ''),
    nameField(cw("The kitten's name"), 'gu-name-kitten', ctx.profile.kittenName ?? '')),
  h('button', { type: 'submit', class: 'gu-button' }, 'Save names'),
  nameMessage);

  body.append(
    status,
    h('p', { class: 'gu-hint' }, cw("Your child's lesson and Move up automatically are on Level.")),
    row('sessionMinutes', segmented('sessionMinutes')),
    row('newWordPace', segmented('newWordPace')),
    row('copilot', segmented('copilot')),
    row('sShContrast', segmented('sShContrast')),
    row('ieEmphasis', segmented('ieEmphasis')),
    row('endingPairs', segmented('endingPairs')),
    row('wordsAlone', segmented('wordsAlone')),
    row('writeIt', segmented('writeIt')),
    row('cardRoutine', segmented('cardRoutine')),
    row('breakStyle', segmented('breakStyle')),
    row('textSpacing', segmented('textSpacing')),
    row('tint', segmented('tint')),
    row('muted', segmented('muted')),
    row('flash', segmented('flash')),
    row('tipsSeen', tipsAgain, tipsMessage),
    row('pin', pinForm),
    h('section', { class: 'gu-setting', 'data-setting': 'names' },
      h('h2', { class: 'gu-setting-label' }, 'Names'),
      h('p', { class: 'gu-help' }, cw(hasSoundCheck(ctx) ? 'The names your child sees in the game, for the hero and the kitten. To have the narrator say them, record them in Sound check.' : 'The names your child sees in the game, for the hero and the kitten.')),
      h('div', { 'data-setting': 'hero' },
        h('p', { class: 'gu-label' }, 'The hero'),
        heroChoices,
        h('p', { class: 'gu-help' }, cw('The hero your child sees, and the word the narrator uses. Coloring pages already earned keep their pictures.'))),
      nameForm),
    startOverSection(ctx));
  return () => { closeAdultGate(); };
}
