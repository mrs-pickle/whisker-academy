import { h } from '../../core/dom.js';
import { dayNumber } from '../../core/dates.js';
import { createLock } from '../../core/lock.js';
import { shownWord } from '../../activities/charm.js';
import { CHAPTER_NAMES, CHOOSABLE_LESSONS, LAST_LESSON, plainLessonName } from '../../curriculum/lessons.js';
import { withFirstLevel, withGrownupMove } from '../../engine/auto-advance.js';
import { childWords } from '../../ui/child-words.js';
import { askGrownUp, cornerFrame, refreshHeader } from './gate.js';
import { checksBlock, moveLines, shortDate } from './progress.js';
import { checkReady } from '../../engine/check-form.js';
import { newHeartWords, SETTING_HELP, updateSetting } from './settings.js';
import { contentNote } from './setup.js';
import { closeAdultGate } from '../../ui/adult-gate.js';
import { deviceWords } from '../../core/wording.js';
const DX = deviceWords();

export const BACK_NOTE = 'Move up on its own is on: the next good session will move your child up again. Turn it off below to keep the lesson where you set it.';

export const HOW_MOVING_UP = "Everything your child reads or spells uses only what is taught up to this lesson. With Move up on its own on, a lesson with 85% or more right moves up one lesson. Moving up brings that lesson's heart words in as learning. Moving back hides later words and keeps their progress. Rewards and history always stay.";

export function neighbours(n) {
  const up = CHOOSABLE_LESSONS.find((l) => l.n > n)?.n ?? null;
  const back = [...CHOOSABLE_LESSONS].reverse().find((l) => l.n < n)?.n ?? null;
  return { up, back };
}

export function mount(el, ctx, params = {}) {
  const body = cornerFrame(el, ctx, params, 'level');
  if (!body) return () => {};
  const cw = childWords(ctx);
  const day = Number.isFinite(ctx.day) ? ctx.day : dayNumber(new Date());
  const pending = () => ctx.profile?.levelPending === true;
  const welcome = pending();
  const proven = params.firstTime === true;

  const status = h('p', { class: 'gu-saved', role: 'status', 'aria-live': 'polite' });
  const save = async (quiet = false) => {
    try {
      await ctx.save();
      if (!quiet) status.textContent = 'Saved.';
    } catch (err) {
      console.error('The lesson could not be saved', err);
      status.textContent = DX("Saving didn't work in this browser window.");
    }
  };

  const addedWords = [];
  let addedCard = false;
  const now = h('p', { class: 'gu-today-big gu-level-now' });
  const plain = h('p', { class: 'gu-today-concept gu-level-name' });
  const notes = h('div', { class: 'gu-notes' });
  const drawNotes = () => {
    const n = ctx.settings.taughtUpTo;
    const missing = newHeartWords(ctx.profile.instant, n);
    const beyond = contentNote(n, ctx.content);
    notes.replaceChildren(...[
      beyond && h('p', { class: 'gu-hint' }, beyond),
      addedWords.length > 0 && h('p', { class: 'gu-hint' }, cw(`Added as learning: ${addedWords.map(shownWord).join(', ')}. The game teaches them, as when the game moves up by itself. Change them in Today › Heart words.`)),
      addedCard && h('p', { class: 'gu-hint' }, 'Added a ph sound card, as learning. Change it in Today › Sounds.'),
      missing.length > 0 && h('p', { class: 'gu-hint' }, `Heart words up to lesson ${n} ${cw("that aren't on your child's heart word list yet:")} ${missing.join(', ')}. ${cw("Add them in Today › Heart words once your child's tutor has taught them.")}`),
    ].filter((note) => note));
  };

  const lock = createLock();
  const upButton = (h('button', { type: 'button', class: ['gu-button', 'gu-level-up', !welcome && 'gu-primary'], onClick: () => {
    const { up } = neighbours(ctx.settings.taughtUpTo);
    if (up !== null) moveUp(up);
  } }, 'Move up one lesson'));
  const backButton = (h('button', { type: 'button', class: 'gu-button gu-level-back', onClick: () => {
    const { back } = neighbours(ctx.settings.taughtUpTo);
    if (back !== null) ask(back);
  } }, 'Move back one lesson'));
  const placeholder = pending() ? h('option', { value: '', class: 'gu-level-placeholder', selected: true }, cw("Choose your child's lesson…")) : null;
  const select = (h('select', { class: 'gu-select', id: 'gu-level-choose',
    onChange: () => {
      if (select.value === '') return;
      const n = Number(select.value);
      if (pending() || n !== ctx.settings.taughtUpTo) ask(n);
    } },
  placeholder,
  CHAPTER_NAMES.map(([from, to, chapter]) => h('optgroup', { label: chapter },
    CHOOSABLE_LESSONS.filter((l) => l.n >= from && l.n <= to).map((l) => h('option', { value: String(l.n), selected: !pending() && l.n === ctx.settings.taughtUpTo }, `Lesson ${l.n} · ${plainLessonName(l.n)}`))))));

  const openAssessment = () => {
    ctx.router.go('assessment', { unlocked: true }).catch(( err) => console.error('The Assessment could not open', err));
  };
  const castle = (h('button', { type: 'button', class: 'gu-button gu-primary gu-level-castle', hidden: true, onClick: () => {
    lock.run(() => ctx.router.go('hub')).catch((err) => console.error('The castle could not open', err));
  } }, 'Go to the castle'));
  const banner = welcome ? h('section', { class: 'gu-first-level', role: 'status' }) : null;
  const drawBanner = () => {
    if (!banner) return;
    banner.replaceChildren(...(pending() ? [
      h('p', { class: 'gu-note' }, cw('Choose the lesson your child has been taught up to, then go to the castle.')),
      h('p', { class: 'gu-hint' }, cw("Ask your child's tutor if you're not sure, or let the Assessment find it: 5 to 10 minutes of reading with you alongside.")),
      h('div', { class: 'gu-row' }, h('button', { type: 'button', class: 'gu-button gu-primary gu-first-assess', onClick: openAssessment }, 'Do the Assessment (recommended)')),
    ] : [
      h('p', { class: 'gu-note' }, cw(`Your child's lesson is set: Lesson ${ctx.settings.taughtUpTo}. You can change it here any time.`)),
      h('p', { class: 'gu-hint' }, cw("Your child's first adventure is the Entrance Quest, a short first day at the Academy with you alongside.")),
      castle,
    ]));
    castle.hidden = pending();
  };

  const draw = () => {
    const n = ctx.settings.taughtUpTo;
    now.textContent = pending() ? 'Not chosen yet' : `Lesson ${n} of ${LAST_LESSON}`;
    plain.textContent = pending() ? '' : plainLessonName(n);
    const { up, back } = neighbours(n);
    upButton.disabled = up === null;
    backButton.disabled = back === null;
    upButton.hidden = pending();
    backButton.hidden = pending();
    if (!pending()) placeholder?.remove();
    select.value = pending() ? '' : String(n);
    drawBanner();
    drawNotes();
  };

  const confirm = h('div', { class: 'gu-confirm', role: 'group', 'aria-label': 'Confirm the move', 'aria-describedby': 'gu-level-question', hidden: true });
  const message = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const ask = (to) => {
    const n = updateSetting(ctx.settings, 'taughtUpTo', to).taughtUpTo;
    const first = pending();
    if (n === ctx.settings.taughtUpTo && !first) { draw(); return; }
    const back = !first && n < ctx.settings.taughtUpTo;
    message.textContent = '';
    confirm.replaceChildren(...[
      h('p', { class: 'gu-confirm-question', id: 'gu-level-question' }, first
        ? cw(`Start your child at Lesson ${n}? You can change it here any time.`)
        : cw(`Move your child ${back ? 'back' : 'up'} to Lesson ${n}? Your child's rewards and history stay.`)),
      back && ctx.settings.autoMoveUp !== false ? h('p', { class: 'gu-hint gu-back-note' }, cw(BACK_NOTE)) : null,
      h('div', { class: 'gu-row' },
        h('button', { type: 'button', class: 'gu-button gu-primary gu-confirm-yes', onClick: () => { sure(n); } }, first ? `Yes, start at Lesson ${n}` : `Yes, move to Lesson ${n}`),
        h('button', { type: 'button', class: 'gu-button gu-confirm-no', 'data-back': 'close', onClick: () => { confirm.hidden = true; draw(); } }, 'Cancel')),
    ].filter((node) => node !== null));
    confirm.hidden = false;
    (confirm.querySelector('.gu-confirm-no'))?.focus();
    confirm.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  };
  const sure = (n) => lock.run(async () => {
    if (!(pending() && proven) && !(await askGrownUp(ctx))) { confirm.hidden = true; draw(); message.textContent = cw(pending() ? "Your child's lesson was not set." : "Your child's lesson was not changed."); return; }
    apply(n);
  }).catch((err) => console.error('The lesson could not be moved', err));
  const moveUp = (n) => lock.run(async () => {
    message.textContent = '';
    confirm.hidden = true;
    draw();
    if (!(await askGrownUp(ctx, { lead: cw(`Move your child up to Lesson ${n}?`) }))) { message.textContent = cw("Your child's lesson was not changed."); return; }
    apply(n, { quiet: true });
  }).catch((err) => console.error('The lesson could not be moved', err));
  const apply = (n, { quiet = false } = {}) => {
    const before = ctx.profile;
    const first = pending();
    const moved = (first ? withFirstLevel : withGrownupMove)(ctx.profile, ctx.settings, n, day);
    ctx.profile = moved.profile;
    ctx.settings = updateSetting(ctx.settings, 'taughtUpTo', n);
    const newWords = Object.keys(ctx.profile.instant).filter((word) => !Object.hasOwn(before.instant, word));
    const newCard = ctx.profile.deck.length > before.deck.length;
    if (!quiet) {
      addedWords.push(...newWords);
      addedCard ||= newCard;
    }
    confirm.hidden = true;
    draw();
    refreshHeader(el, ctx);
    message.textContent = first ? `Lesson ${n} is set.` : [`Moved to Lesson ${n}.`,
      quiet && newWords.length > 0 ? `New heart words: ${newWords.map(shownWord).join(', ')}.` : '',
      quiet && newCard ? `New sound card: ${ctx.profile.deck.at(-1)?.g ?? 'ph'}.` : ''].filter(Boolean).join(' ');
    save(quiet);
    if (first && welcome) castle.focus();
  };
  draw();

  const autoGroup = h('div', { class: 'gu-segmented', role: 'group', 'aria-label': SETTING_HELP.autoMoveUp.label });
  const drawAuto = () => autoGroup.replaceChildren(...[[true, 'On'], [false, 'Off']].map(([value, label]) => h('button', {
    type: 'button', class: 'gu-choice', 'aria-pressed': String((ctx.settings.autoMoveUp !== false) === value),
    onClick: () => { ctx.settings = updateSetting(ctx.settings, 'autoMoveUp', value); drawAuto(); save(); },
  }, (label))));
  drawAuto();

  const assessments = Array.isArray(ctx.profile.placements) ? ctx.profile.placements : [];
  const lastPlacement = assessments.at(-1);
  const startedAt = lastPlacement ? (lastPlacement.suggested ?? lastPlacement.lesson ?? lastPlacement.before) : null;
  const assessReady = h('div', { class: 'gu-confirm gu-assess-ready', role: 'group', 'aria-label': 'Start the Assessment', hidden: true },
    h('p', { class: 'gu-confirm-question' }, cw('Start the Assessment now? Sit with your child. About 5 to 10 minutes.')),
    h('div', { class: 'gu-row' },
      h('button', { type: 'button', class: 'gu-button gu-assess-go', onClick: openAssessment }, 'Start'),
      h('button', { type: 'button', class: 'gu-link gu-assess-later', 'data-back': 'close', onClick: () => { assessReady.hidden = true; } }, 'Not now')));
  const assess = h('section', { class: 'gu-setting gu-assess-card', 'data-setting': 'assessment' },
    h('h2', { class: 'gu-setting-label' }, 'The Assessment'),
    lastPlacement ? h('p', {}, `Last Assessment: ${shortDate(lastPlacement.day)}${Number.isInteger(startedAt) ? `, started at Lesson ${startedAt}` : ''}.`) : null,
    h('p', { class: 'gu-hint' }, '5 to 10 minutes, with you alongside. It finds the right lesson.'),
    h('button', { type: 'button', class: ['gu-button', 'gu-assess-start', welcome && 'gu-first-assess-again'], onClick: () => {
      assessReady.hidden = false;
      (assessReady.querySelector('.gu-assess-go'))?.focus();
    } }, assessments.length > 0 && !welcome ? 'Retake the Assessment' : 'Do the Assessment'),
    assessReady);

  const checkMessage = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const ready = !welcome && checkReady(ctx.profile, ctx.content?.checks, day);
  const startCheck = ready ? h('div', { class: 'gu-check-ready' },
    h('p', {}, cw('The monthly check is ready. Your child hears it as "Read to Kitty": about 10 minutes, with you alongside.')),
    h('button', { type: 'button', class: 'gu-button gu-check-start', onClick: () => {
      if (!ctx.settings?.copilot) {
        checkMessage.textContent = cw('Turn on "A grown-up helper plays along" in Settings first: you mark each word as your child reads.');
        return;
      }
      lock.run(() => ctx.router.go('check')).catch((err) => console.error('The monthly check could not open', err));
    } }, 'Start the monthly check'),
    checkMessage) : null;

  const allMoves = moveLines(ctx.profile);
  const checks = checksBlock(ctx);
  body.append(...[
    banner,
    status,
    h('section', { class: 'gu-setting gu-level-main', 'data-setting': 'taughtUpTo' },
      now,
      plain,
      h('div', { class: 'gu-row gu-wrap gu-level-buttons' }, upButton, backButton),
      confirm,
      message,
      notes),
    h('section', { class: 'gu-setting', 'data-setting': 'autoMoveUp' },
      h('h2', { class: 'gu-setting-label' }, cw(SETTING_HELP.autoMoveUp.label)),
      h('p', { class: 'gu-help' }, cw(SETTING_HELP.autoMoveUp.short)),
      autoGroup),
    welcome ? null : assess,
    startCheck,
    h('details', { class: 'gu-fold', 'data-fold': 'choose', ...(welcome ? { open: true } : {}) },
      h('summary', {}, 'Choose any lesson'),
      h('div', { class: 'gu-field' }, h('label', { class: 'gu-label', for: 'gu-level-choose' }, welcome ? cw('The lesson your child has been taught up to') : cw(SETTING_HELP.taughtUpTo.short)), select)),
    h('details', { class: 'gu-fold', 'data-fold': 'how' },
      h('summary', {}, 'How moving up works'),
      h('p', { class: 'gu-help' }, cw(HOW_MOVING_UP))),
    allMoves.length === 0 ? null : h('details', { class: 'gu-fold gu-today-moves', 'data-fold': 'moves' },
      h('summary', {}, `Every move (${allMoves.length})`),
      h('ul', { class: 'gu-list gu-moves' }, allMoves.map((line) => h('li', {}, line)))),
    h('details', { class: 'gu-fold', 'data-fold': 'checks' },
      h('summary', {}, 'Monthly checks'),
      ...(checks.nodes.length > 0 ? checks.nodes : [h('p', { class: 'gu-empty' }, cw('No checks yet. The first comes 28 days after the starting check (the Entrance Quest or the Assessment).'))])),
  ].filter((node) => node !== null));
  if (checks.overlay) (body.closest('.grownup') ?? el).append(checks.overlay);
  return () => { closeAdultGate(); };
}
