import { h } from '../../core/dom.js';
import { dayNumber } from '../../core/dates.js';
import { createLock } from '../../core/lock.js';
import { CHOOSABLE_LESSONS, LAST_LESSON, LESSONS } from '../../curriculum/lessons.js';
import { withGrownupMove } from '../../engine/auto-advance.js';
import { heroWords } from '../../profile/hero.js';
import { askGrownUp, cornerFrame, studentLine } from './gate.js';
import { shortDate } from './progress.js';
import { newHeartWords, SETTING_HELP, updateSetting } from './settings.js';
import { contentNote } from './setup.js';
import { closeAdultGate } from '../../ui/adult-gate.js';

export const BACK_NOTE = 'Move up automatically is on: her next good session will move her up again. Turn it off below to keep her where you set her.';

export function neighbours(n) {
  const up = CHOOSABLE_LESSONS.find((l) => l.n > n)?.n ?? null;
  const back = [...CHOOSABLE_LESSONS].reverse().find((l) => l.n < n)?.n ?? null;
  return { up, back };
}

export function mount(el, ctx, params = {}) {
  const body = cornerFrame(el, ctx, params, 'level');
  if (!body) return () => {};
  const hx = heroWords(ctx);
  const day = Number.isFinite(ctx.day) ? ctx.day : dayNumber(new Date());

  const status = h('p', { class: 'gu-saved', role: 'status', 'aria-live': 'polite' });
  const save = async () => {
    try {
      await ctx.save();
      status.textContent = 'Saved.';
    } catch (err) {
      console.error('Her lesson could not be saved', err);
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
      addedWords.length > 0 && h('p', { class: 'gu-hint' }, hx(`Added as learning: ${addedWords.join(', ')}. The game teaches them, as when it moves her itself. Change them in Skills > Heart words.`)),
      addedCard && h('p', { class: 'gu-hint' }, 'Added a ph sound card, as learning. Change it in Skills > Sounds.'),
      missing.length > 0 && h('p', { class: 'gu-hint' }, `Heart words up to lesson ${n} ${hx("that aren't on her heart word list yet:")} ${missing.join(', ')}. ${hx('Add them in Skills > Heart words once her tutor has taught them.')}`),
    ].filter((note) => note));
  };

  const upButton = (h('button', { type: 'button', class: 'gu-button gu-level-up', onClick: () => {
    const { up } = neighbours(ctx.settings.taughtUpTo);
    if (up !== null) ask(up);
  } }, 'Move up one lesson'));
  const backButton = (h('button', { type: 'button', class: 'gu-button gu-level-back', onClick: () => {
    const { back } = neighbours(ctx.settings.taughtUpTo);
    if (back !== null) ask(back);
  } }, 'Move back one lesson'));
  const select = (h('select', { class: 'gu-select', id: 'gu-level-choose',
    onChange: () => { const n = Number(select.value); if (n !== ctx.settings.taughtUpTo) ask(n); } },
  CHOOSABLE_LESSONS.map((l) => h('option', { value: String(l.n), selected: l.n === ctx.settings.taughtUpTo }, `${l.n}: ${l.concept}`))));

  const draw = () => {
    const n = ctx.settings.taughtUpTo;
    const concept = LESSONS.find((l) => l.n === n)?.concept;
    now.textContent = `Lesson ${n} of ${LAST_LESSON}${concept ? `: ${concept}` : ''}`;
    const { up, back } = neighbours(n);
    upButton.disabled = up === null;
    backButton.disabled = back === null;
    select.value = String(n);
    drawNotes();
  };

  const confirm = h('div', { class: 'gu-confirm', role: 'group', 'aria-label': 'Confirm the move', 'aria-describedby': 'gu-level-question', hidden: true });
  const message = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const ask = (to) => {
    const n = updateSetting(ctx.settings, 'taughtUpTo', to).taughtUpTo;
    if (n === ctx.settings.taughtUpTo) { draw(); return; }
    const name = typeof ctx.profile?.princessName === 'string' ? ctx.profile.princessName.trim() : '';
    const back = n < ctx.settings.taughtUpTo;
    message.textContent = '';
    confirm.replaceChildren(...[
      h('p', { class: 'gu-confirm-question', id: 'gu-level-question' }, hx(`Move ${name || 'her lesson'} ${back ? 'back' : 'up'} to Lesson ${n}? Her rewards and history stay.`)),
      back && ctx.settings.autoMoveUp !== false ? h('p', { class: 'gu-hint gu-back-note' }, hx(BACK_NOTE)) : null,
      h('div', { class: 'gu-row' },
        h('button', { type: 'button', class: 'gu-button gu-primary gu-confirm-yes', onClick: () => { sure(n); } }, `Yes, move to Lesson ${n}`),
        h('button', { type: 'button', class: 'gu-button gu-confirm-no', onClick: () => { confirm.hidden = true; draw(); } }, 'Cancel')),
    ].filter((node) => node !== null));
    confirm.hidden = false;
    (confirm.querySelector('.gu-confirm-no'))?.focus();
    confirm.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  };
  const lock = createLock();
  const sure = (n) => lock.run(async () => {
    if (!(await askGrownUp(ctx))) { message.textContent = hx('Her lesson was not changed.'); return; }
    apply(n);
  }).catch((err) => console.error('Her lesson could not be moved', err));
  const apply = (n) => {
    const before = ctx.profile;
    const moved = withGrownupMove(ctx.profile, ctx.settings, n, day);
    ctx.profile = moved.profile;
    ctx.settings = updateSetting(ctx.settings, 'taughtUpTo', n);
    addedWords.push(...Object.keys(ctx.profile.instant).filter((word) => !Object.hasOwn(before.instant, word)));
    addedCard ||= ctx.profile.deck.length > before.deck.length;
    confirm.hidden = true;
    draw();
    const header = el.querySelector('.gu-student');
    if (header) header.textContent = studentLine(ctx);
    message.textContent = `Moved to Lesson ${n}.`;
    save();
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
  const assess = h('div', { class: 'gu-assess-again' },
    h('p', { class: 'gu-hint' }, hx(`The Assessment: about 10 minutes of reading with you beside her, as on her first day. It suggests a UFLI lesson; you keep her lesson or change it. It never takes away anything she earned.${
      lastPlacement ? ` Last done ${shortDate(lastPlacement.day)}${lastPlacement.suggested === null ? '' : `, suggesting lesson ${lastPlacement.suggested}`}.` : ''}`)),
    h('button', { type: 'button', class: 'gu-button gu-assess-start', onClick: () => {
      ctx.router.go('assessment').catch(( err) => console.error('The Assessment could not open', err));
    } }, hx('Find her lesson again: the Assessment')));

  body.append(
    status,
    h('section', { class: 'gu-setting', 'data-setting': 'taughtUpTo' },
      h('h2', { class: 'gu-setting-label' }, hx(SETTING_HELP.taughtUpTo.label)),
      now,
      h('div', { class: 'gu-row gu-wrap gu-level-buttons' }, upButton, backButton),
      h('div', { class: 'gu-field' }, h('label', { class: 'gu-label', for: 'gu-level-choose' }, 'Choose a lesson…'), select),
      confirm,
      message,
      notes,
      h('p', { class: 'gu-help' }, hx(SETTING_HELP.taughtUpTo.help))),
    h('section', { class: 'gu-setting', 'data-setting': 'autoMoveUp' },
      h('h2', { class: 'gu-setting-label' }, hx(SETTING_HELP.autoMoveUp.label)),
      h('p', { class: 'gu-help' }, hx(SETTING_HELP.autoMoveUp.help)),
      autoGroup),
    h('section', { class: 'gu-setting', 'data-setting': 'assessment' },
      h('h2', { class: 'gu-setting-label' }, 'Retake the Assessment'),
      assess));
  return () => { closeAdultGate(); };
}
