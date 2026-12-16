import { h } from '../../core/dom.js';
import { dayNumber } from '../../core/dates.js';
import { createLock } from '../../core/lock.js';
import { shownWord } from '../../activities/charm.js';
import { CHOOSABLE_LESSONS, LAST_LESSON, LESSONS } from '../../curriculum/lessons.js';
import { withFirstLevel, withGrownupMove } from '../../engine/auto-advance.js';
import { childWords } from '../../ui/child-words.js';
import { askGrownUp, cornerFrame, studentLine } from './gate.js';
import { shortDate } from './progress.js';
import { newHeartWords, SETTING_HELP, updateSetting } from './settings.js';
import { contentNote } from './setup.js';
import { closeAdultGate } from '../../ui/adult-gate.js';

export const BACK_NOTE = 'Move up automatically is on: the next good session will move your child up again. Turn it off below to keep the lesson where you set it.';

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
  const save = async () => {
    try {
      await ctx.save();
      status.textContent = 'Saved.';
    } catch (err) {
      console.error('The lesson could not be saved', err);
      status.textContent = "Saving didn't work in this browser window.";
    }
  };

  const addedWords = [];
  let addedCard = false;
  const now = h('p', { class: 'gu-today-big gu-level-now' });
  const notes = h('div', { class: 'gu-notes' });
  const drawNotes = () => {
    const n = ctx.settings.taughtUpTo;
    const missing = newHeartWords(ctx.profile.instant, n);
    const beyond = contentNote(n, ctx.content);
    notes.replaceChildren(...[
      beyond && h('p', { class: 'gu-hint' }, beyond),
      addedWords.length > 0 && h('p', { class: 'gu-hint' }, cw(`Added as learning: ${addedWords.map(shownWord).join(', ')}. The game teaches them, as when the game moves up by itself. Change them in Skills > Heart words.`)),
      addedCard && h('p', { class: 'gu-hint' }, 'Added a ph sound card, as learning. Change it in Skills > Sounds.'),
      missing.length > 0 && h('p', { class: 'gu-hint' }, `Heart words up to lesson ${n} ${cw("that aren't on your child's heart word list yet:")} ${missing.join(', ')}. ${cw("Add them in Skills > Heart words once your child's tutor has taught them.")}`),
    ].filter((note) => note));
  };

  const lock = createLock();
  const upButton = (h('button', { type: 'button', class: 'gu-button gu-level-up', onClick: () => {
    const { up } = neighbours(ctx.settings.taughtUpTo);
    if (up !== null) ask(up);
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
  CHOOSABLE_LESSONS.map((l) => h('option', { value: String(l.n), selected: !pending() && l.n === ctx.settings.taughtUpTo }, `${l.n}: ${l.concept}`))));

  const openAssessment = () => {
    ctx.router.go('assessment').catch(( err) => console.error('The Assessment could not open', err));
  };
  const castle = (h('button', { type: 'button', class: 'gu-button gu-primary gu-level-castle', hidden: true, onClick: () => {
    lock.run(() => ctx.router.go('hub')).catch((err) => console.error('The castle could not open', err));
  } }, 'Go to the castle'));
  const banner = welcome ? h('section', { class: 'gu-first-level', role: 'status' }) : null;
  const drawBanner = () => {
    if (!banner) return;
    banner.replaceChildren(...(pending() ? [
      h('p', { class: 'gu-note' }, cw('Choose the lesson your child has been taught up to, then go to the castle.')),
      h('p', { class: 'gu-hint' }, cw("Everything your child reads or spells uses only the patterns taught up to this lesson. Ask your child's tutor if you're not sure, or let the Assessment find it: 5 to 10 minutes of reading with you alongside.")),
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
    const concept = LESSONS.find((l) => l.n === n)?.concept;
    now.textContent = pending() ? 'Not chosen yet' : `Lesson ${n} of ${LAST_LESSON}${concept ? `: ${concept}` : ''}`;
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
        h('button', { type: 'button', class: 'gu-button gu-confirm-no', onClick: () => { confirm.hidden = true; draw(); } }, 'Cancel')),
    ].filter((node) => node !== null));
    confirm.hidden = false;
    (confirm.querySelector('.gu-confirm-no'))?.focus();
    confirm.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  };
  const sure = (n) => lock.run(async () => {
    if (!(pending() && proven) && !(await askGrownUp(ctx))) { message.textContent = cw(pending() ? "Your child's lesson was not set." : "Your child's lesson was not changed."); return; }
    apply(n);
  }).catch((err) => console.error('The lesson could not be moved', err));
  const apply = (n) => {
    const before = ctx.profile;
    const first = pending();
    const moved = (first ? withFirstLevel : withGrownupMove)(ctx.profile, ctx.settings, n, day);
    ctx.profile = moved.profile;
    ctx.settings = updateSetting(ctx.settings, 'taughtUpTo', n);
    addedWords.push(...Object.keys(ctx.profile.instant).filter((word) => !Object.hasOwn(before.instant, word)));
    addedCard ||= ctx.profile.deck.length > before.deck.length;
    confirm.hidden = true;
    draw();
    const header = el.querySelector('.gu-student');
    if (header) header.textContent = studentLine(ctx);
    message.textContent = first ? `Lesson ${n} is set.` : `Moved to Lesson ${n}.`;
    save();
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
  const taken = assessments.length > 0 && !welcome;
  const assess = h('div', { class: 'gu-assess-again' },
    h('p', { class: 'gu-hint' }, cw(`The Assessment: 5 to 10 minutes of reading with you alongside${taken ? ', as on the first day' : ''}. It suggests a UFLI lesson; you keep your child's lesson or change it. It never takes away anything your child earned.${
      lastPlacement ? ` Last done ${shortDate(lastPlacement.day)}${lastPlacement.suggested === null ? '' : `, suggesting lesson ${lastPlacement.suggested}`}.` : ''}`)),
    h('button', { type: 'button', class: 'gu-button gu-assess-start', onClick: openAssessment },
      cw(taken ? "Find your child's lesson again: the Assessment" : 'Do the Assessment')));

  body.append(...(banner ? [banner] : []),
    status,
    h('section', { class: 'gu-setting', 'data-setting': 'taughtUpTo' },
      h('h2', { class: 'gu-setting-label' }, cw(SETTING_HELP.taughtUpTo.label)),
      now,
      h('div', { class: 'gu-row gu-wrap gu-level-buttons' }, upButton, backButton),
      h('div', { class: 'gu-field' }, h('label', { class: 'gu-label', for: 'gu-level-choose' }, welcome ? cw('The lesson your child has been taught up to') : 'Choose a lesson…'), select),
      confirm,
      message,
      notes,
      h('p', { class: 'gu-help' }, cw(SETTING_HELP.taughtUpTo.help))),
    h('section', { class: 'gu-setting', 'data-setting': 'autoMoveUp' },
      h('h2', { class: 'gu-setting-label' }, cw(SETTING_HELP.autoMoveUp.label)),
      h('p', { class: 'gu-help' }, cw(SETTING_HELP.autoMoveUp.help)),
      autoGroup),
    h('section', { class: 'gu-setting', 'data-setting': 'assessment' },
      h('h2', { class: 'gu-setting-label' }, assessments.length > 0 ? 'Retake the Assessment' : 'The Assessment'),
      assess));
  return () => { closeAdultGate(); };
}
