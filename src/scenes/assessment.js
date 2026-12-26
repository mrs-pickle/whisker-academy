import { h } from '../core/dom.js';
import { LAST_LESSON, LESSONS } from '../curriculum/lessons.js';
import { HEART_CHECK_MS, heartCheckWords, sampleVouches } from '../engine/heart-words.js';
import { questDetail } from '../engine/quest-results.js';
import { ASSESSMENT_DEADLINES, assessmentPlan, atLesson, confirmNew, confirmRetake } from '../engine/placement.js';
import { isReadAloud, MIX_MAX_ITEMS, mixPlan, mixState, mixSummary } from '../engine/placement-mix.js';
import { cardSoundClips, createActivityView, wait } from '../activities/cards.js';
import { childWords } from '../ui/child-words.js';
import { clampTaughtUpTo } from '../profile/settings.js';
import { closeAdultGate } from '../ui/adult-gate.js';
import { COPILOT_HELP, layeredArt } from '../ui/components.js';
import { createPartsProgress, partsBar } from '../ui/parts-bar.js';
import { castArt } from '../ui/story-stage.js';
import { checkPage } from './check.js';
import { buildBaseline, questEndLines, questPage, seedWeakItems, spellTierFromDictation } from './entrance.js';
import { askHeartWords } from './assessment-heart.js';
import { askMix } from './assessment-mix.js';
import { askGrownUp as askSum } from './grownup/gate.js';
import { dictateWords, readPassage } from './reading-check.js';
import { isTooFast } from './passage-timer.js';
import { createActiveClock, libraryForTheDay, partsForTheDay } from './session.js';
import { usesSumGate } from '../ui/adult-gate.js';
import { isUnlocked } from './grownup/gate.js';
import { FLAVOUR } from '../core/flavour.js';


export const LEAVE_ASSESSMENT = "Leave the Assessment? Nothing is saved until you confirm your child's lesson at the end.";
const HELP = `${COPILOT_HELP} Today: one mark per word or phrase (Try again means not yet); Help counts as a miss. Nothing shows whether your child's picks are right.`;
const STORY_NOTE = "Say \"your best story voice\", never \"fast\". Your child reads to the end; Stop ends it without a timing.";
export const ASSESSMENT_VOICE = Object.freeze({
  first: { welcome: 'v.entrance.welcome', thanks: 'v.entrance.thanks', passage: 'v.entrance.passage' },
  again: { welcome: 'v.check.welcome', thanks: 'v.check.thanks', passage: 'v.check.passage', done: 'v.check.done' },
  dictation: 'v.entrance.dictation',
});
export const ladderGuess = (profile, settings) => (Number.isInteger(profile?.assessFrom) ? (profile.assessFrom) : settings.taughtUpTo);

export const ASSESSMENT_PARTS = Object.freeze(['word games', 'heart words', 'spelling and a story']);

const CLOSE_MS = 1800;
const FIRST_WORDS_LESSON = 4;

export function suggestionNote(suggested, cw) {
  if (suggested === null) return cw(`The first lesson asked about was not read yet, so there is no suggestion. Lesson ${FIRST_WORDS_LESSON} is the first with practice words; the tutor's lesson is better if you know it.`);
  const concept = LESSONS.find((l) => l.n === suggested)?.concept ?? '';
  return cw(`Suggested: lesson ${suggested}${concept ? ` (${concept})` : ''}, the highest lesson whose items your child got (2 right before 2 not yet), next to one not yet. It is a suggestion: the tutor's number wins.`);
}

export function heartCard(heart) {
  const right = heart.words.filter((x) => x.right).length;
  const told = `Heart words: ${right} of ${heart.words.length} read right.`;
  return sampleVouches(heart)
    ? `${told} Those read right start as known, and so do the heart words not asked up to your child's lesson, since nearly all of them were read right. The ones missed are taught in the sessions.`
    : `${told} Those read right start as known. The ones missed, and any not asked, start as learning and are taught in the sessions.`;
}

export function mixReading(answers) {
  const read = answers.filter((a) => isReadAloud(a.item) && a.item.word);
  return {
    lines: read.map((a) => ({ kind: a.item.type === 'nonsense' ? 'nonsense' : 'real', size: 1, words: [ (a.item.word).w], marks: [a.correct], stopped: false })),
    results: read.map((a) => ({ word: (a.item.word), mode: ('read'), correct: a.correct, helped: a.helped === true, ms: a.ms ?? 0 })),
  };
}

export const mixRecord = (answers) => answers.map((a) => ({ type: a.item.type, lesson: a.item.probe, text: a.item.text,
  ...(a.picked !== undefined ? { picked: a.picked } : {}), correct: a.correct }));

export function mount(el, ctx, params = {}) {
  if (usesSumGate(ctx.flavour ?? FLAVOUR) && !isUnlocked(params)) {
    ctx.router.go('grownup/gate', { next: 'assessment' }).catch(( err) => console.error('The grown-up gate could not open', err));
    return () => {};
  }
  const first = ctx.profile?.baseline == null;
  const voice = first ? ASSESSMENT_VOICE.first : ASSESSMENT_VOICE.again;
  const cw = childWords(ctx);
  const doc = el.ownerDocument;
  const clock = createActiveClock();
  const onInput = () => clock.input();
  const stopClock = () => {
    doc.removeEventListener('pointerdown', onInput, true);
    doc.removeEventListener('keydown', onInput, true);
  };
  const view = createActivityView(el, ctx, { name: first ? 'entrance' : 'check', bg: 'bg/hall' });
  view.root.classList.add('activity-assessment');
  const bar = partsBar([...ASSESSMENT_PARTS]);
  view.root.append(bar);
  const progress = createPartsProgress(bar, { now: () => clock.ms() });
  let box = null;
  const closeBox = () => {
    box?.remove();
    box = null;
    if (!card) view.root.removeAttribute('data-keys-held');
  };
  const stopAsking = ctx.onHome?.(( leave) => {
    if (box) return;
    const stay = h('button', { type: 'button', class: 'gu-button gu-primary', 'data-back': 'close', onClick: closeBox }, 'Stay');
    box = h('div', { class: 'quest-leave-cover assess-leave' },
      h('div', { class: 'quest-leave', role: 'group', 'aria-label': 'Leave the Assessment' },
        h('p', { class: 'quest-leave-text' }, cw(LEAVE_ASSESSMENT)),
        h('div', { class: 'gu-row' }, stay, h('button', { type: 'button', class: 'gu-button', onClick: leave }, 'Leave'))));
    view.root.setAttribute('data-keys-held', '');
    view.root.append(box);
    stay.focus();
  });
  let card = null;
  const hall = (pose) => h('div', { class: 'entrance-hall' },
    layeredArt(castArt('princess', ctx.profile.look), 'entrance-princess'),
    pose ? layeredArt(castArt('kitten', ctx.profile.look, pose), 'entrance-kitten') : null);
  let heartMs = 0;
  const open = (part) => clock.ms() - (part === 'mix' ? 0 : heartMs) < ASSESSMENT_DEADLINES[part];

  const run = async () => {
    clock.input();
    doc.addEventListener('pointerdown', onInput, true);
    doc.addEventListener('keydown', onInput, true);
    view.show(hall(first ? '' : 'sit'));
    await view.prompt([voice.welcome]);

    const mix = mixPlan(ctx.content, ladderGuess(ctx.profile, ctx.settings), { soundOf: cardSoundClips });
    progress.begin(0, { most: MIX_MAX_ITEMS, budgetMs: ASSESSMENT_DEADLINES.mix });
    const answers = await askMix(view, mix, { open: () => open('mix'), helpText: HELP, onStep: progress.step });
    progress.end();
    const { suggested } = mixState(mix, answers);
    const reading = mixReading(answers);
    const plan = assessmentPlan(ctx.content, suggested, ctx.profile);
    if (answers.length > 0 && view.live()) await view.say([voice.thanks], 700);
    const heartFrom = clock.ms();
    const toAsk = heartCheckWords(ctx.content, suggested, ctx.profile, first, ctx.settings.taughtUpTo);
    progress.begin(1, { most: toAsk.length, budgetMs: HEART_CHECK_MS });
    const heartWords = await askHeartWords(view, toAsk, { clock, onStep: progress.step });
    heartMs = clock.ms() - heartFrom;
    progress.end();
    const heart = suggested !== null && heartWords.length > 0 ? { level: suggested, words: heartWords } : null;
    if (heart && view.live()) await view.say([voice.thanks], 700);
    progress.begin(2, { most: plan.dictation.length + (plan.passage ? 1 : 0) });
    const dictation = await dictateWords(view, plan.dictation, { open: () => open('dictation'), voice: { intro: ASSESSMENT_VOICE.dictation, thanks: voice.thanks }, onStep: progress.step });
    const passage = plan.passage && view.live()
      ? await readPassage(view, plan.passage, { prompt: voice.passage, thanks: voice.thanks }, first ? {} : { stop: true, note: STORY_NOTE }) : null;
    if (!view.live()) return;
    stopClock();
    progress.end();

    view.show(hall('cheer'));
    await Promise.all([view.prompt(first ? questEndLines(ctx.audio) : [ASSESSMENT_VOICE.again.done]), wait(CLOSE_MS)]);
    if (!view.live()) return;

    const day = ctx.day;
    const lines = reading.lines;
    const before = ctx.settings.taughtUpTo;
    const heartNote = heart ? cw(heartCard(heart)) : null;
    const chosen = await askGrownUp({ suggested, before, summary: mixSummary(mix, answers), heartNote, dictation, passage });
    if (!view.live()) return;
    const lesson = chosen.lesson ?? before;
    const detail = questDetail({ day, taughtUpTo: lesson, lines, dictation,
      passage: passage && plan.passage ? { id: plan.passage.id, wcpm: passage.wcpm, errors: (passage.errors) } : null });
    const record = { day, suggested, before, lesson: chosen.lesson, first, detail, items: mixRecord(answers), ...(heart ? { heart } : {}) };
    const placements = [...(Array.isArray(ctx.profile.placements) ? ctx.profile.placements : []), record];
    if (first) {
      const baseline = buildBaseline({ day, lines, dictation, passage: passage ? { wcpm: passage.wcpm, errors: passage.errors ?? 0 } : null });
      const set = confirmNew(ctx.profile, ctx.settings, lesson, { check: heart, day });
      ctx.settings = set.settings;
      ctx.profile = { ...set.profile, baseline, baselineDetail: detail, spellTier: baseline.dictation.tier, placements };
      for (const [key, state] of seedWeakItems(atLesson([...reading.results, ...dictation], lesson), ctx.states, day)) ctx.states.set(key, state);
      const earned = questPage(ctx.profile, { pages: await libraryForTheDay(ctx), content: ctx.content, day, dictation });
      ctx.profile = earned.profile;
      if (earned.pages) ctx.pages = earned.pages;
    } else {
      const set = confirmRetake(ctx.profile, ctx.settings, chosen.lesson, { check: heart, day });
      ctx.settings = set.settings;
      ctx.profile = { ...set.profile, placements, ...(chosen.spellTier ? { spellTier: chosen.spellTier } : {}) };
      const [library, parts] = await Promise.all([libraryForTheDay(ctx), partsForTheDay(ctx)]);
      const earned = checkPage(ctx.profile, { pages: library, parts, content: ctx.content, states: ctx.states, day });
      ctx.profile = earned.profile;
      if (earned.pages) ctx.pages = earned.pages;
    }
    stopAsking?.();
    closeBox();
    await ctx.save().catch(( err) => console.error('The Assessment could not be saved', err));
    leaving = true;
    await ctx.router.go('hub');
  };

  function askGrownUp({ suggested, before, summary, heartNote = null, dictation, passage }) {
    return new Promise((resolve) => {
      const start = suggested ?? (first ? FIRST_WORDS_LESSON : before);
      const input = (h('input', { class: 'gu-input assess-lesson', id: 'assess-lesson', type: 'number', min: '1', max: String(LAST_LESSON), step: '1', value: String(start), inputmode: 'numeric' }));
      const message = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
      const tier = spellTierFromDictation(dictation);
      const offerTier = !first && dictation.length > 0 && tier !== ctx.profile.spellTier;
      const tierBox = (h('input', { type: 'checkbox', id: 'assess-tier' }));
      let asking = false;
      const use = () => {
        const n = Number(input.value);
        if (!Number.isInteger(n) || n < 1 || n > LAST_LESSON) { message.textContent = `Type a lesson from 1 to ${LAST_LESSON}.`; input.focus(); return; }
        const lesson = clampTaughtUpTo(n);
        const done = () => resolve({ lesson, ...(offerTier && tierBox.checked ? { spellTier: tier } : {}) });
        if (lesson === before) { done(); return; }
        if (asking) return;
        asking = true;
        askSum(ctx).then((passed) => {
          asking = false;
          if (passed) done();
          else message.textContent = cw("Your child's lesson was not changed. Answer the sum to use this lesson.");
        }).catch((err) => { asking = false; console.error('The sum could not be asked', err); });
      };
      const keep = () => resolve({ lesson: null, ...(offerTier && tierBox.checked ? { spellTier: tier } : {}) });
      card = h('div', { class: 'assess-result-cover' },
        h('div', { class: 'gu-card assess-result', role: 'group', 'aria-label': 'For the grown-up' },
          h('h2', { class: 'gu-title' }, 'For the grown-up'),
          h('p', { class: 'assess-suggestion' }, suggestionNote(suggested, cw)),
          summary.length > 0 ? h('ul', { class: 'assess-summary mix' }, summary.map((line) => h('li', {}, line))) : null,
          heartNote ? h('p', { class: 'gu-hint assess-heart-note' }, heartNote) : null,
          passage && Number.isFinite(passage.wcpm) ? h('p', { class: 'gu-hint' }, isTooFast(passage.wcpm)
            ? 'The timing of the story looked too fast to be right.'
            : `The story: ${passage.wcpm} words correct per minute.`) : null,
          first ? null : h('p', { class: 'gu-hint' }, cw(`Your child's lesson now: ${before}. Keeping it changes nothing; a new lesson moves the words on or back, and keeps everything earned.`)),
          h('div', { class: 'gu-field' }, h('label', { class: 'gu-label', for: 'assess-lesson' }, cw("Your child's lesson")), input),
          offerTier ? h('label', { class: 'gu-check' }, tierBox, ` ${cw(`Also start your child's spelling at tier ${tier} (now tier ${ctx.profile.spellTier})`)}`) : null,
          message,
          h('div', { class: 'gu-row' },
            h('button', { type: 'button', class: 'gu-button gu-primary', 'data-choice': 'use', onClick: use }, first ? 'Start at this lesson' : 'Use this lesson'),
            first ? null : h('button', { type: 'button', class: 'gu-button', 'data-choice': 'keep', onClick: keep }, `Keep lesson ${before}`))));
      view.root.setAttribute('data-keys-held', '');
      view.root.append(card);
      input.focus();
    });
  }

  let leaving = false;
  run().catch((err) => {
    console.error('The Assessment stopped', err);
    if (view.live() && !leaving) {
      leaving = true;
      ctx.router.go('hub').catch(( e) => console.error('The Assessment could not go back to the castle', e));
    }
  }).finally(stopClock);
  return () => { stopClock(); closeAdultGate(); };
}
