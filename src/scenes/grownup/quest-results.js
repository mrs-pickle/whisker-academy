import { h } from '../../core/dom.js';
import { createLock } from '../../core/lock.js';
import { isHeartCheck } from '../../engine/heart-words.js';
import { isCheckRecord, isPlacement, isQuestDetail, rebuildQuestDetail } from '../../engine/quest-results.js';
import { childWords } from '../../ui/child-words.js';
import { FLAVOUR } from '../../core/flavour.js';
import { canPrint, esc, FONT_URL, printHtml } from '../../ui/print-pages.js';
import { redirectOld } from './gate.js';
import { weekLabel } from './progress.js';
import { deviceWords } from '../../core/wording.js';
const DX = deviceWords();



export const REBUILT_NOTE = 'Rebuilt from saved records: missed words are exact.';
export const REBUILT_UNSURE_NOTE = 'Rebuilt from saved records: some marks could not be recovered. Those words say "not recorded".';
export const REBUILT_MISMATCH_NOTE = 'Rebuilt from saved records: the marks do not quite add up to the saved scores, so a "try again" may be a word your child read right in the quest and missed in practice later that day.';
const same = (text) => text;
const noteFor = (detail, cw) => (!detail.rebuilt ? null
  : detail.checked === 'unsure' ? REBUILT_UNSURE_NOTE : detail.checked === 'mismatch' ? cw(REBUILT_MISMATCH_NOTE) : REBUILT_NOTE);
const TITLE = 'Entrance Quest results';
export const CHECK_TITLE = 'Monthly check results';
export const ASSESSMENT_TITLE = 'Assessment results';

export function markChip(mark) {
  if (mark === true) return { kind: 'right', label: '✓' };
  if (mark === false) return { kind: 'missed', label: 'try again' };
  if (mark === 'unknown') return { kind: 'unknown', label: 'not recorded' };
  return { kind: 'unreached', label: 'not reached' };
}

export function spellChip({ word, built, correct }) {
  return { word, ...markChip(correct === 'unknown' ? 'unknown' : correct === true), built: correct === false && Array.isArray(built) ? built.join('') : null };
}

const passageText = (passage) => ( (passage)?.stopped === true ? 'Not timed: stopped before the end.'
  : passage?.wcpm == null ? 'Not read.' : `${passage.wcpm} words correct per minute, ${passage.errors ?? 0} missed`);

export function resultSections(detail) {
  const lines = (kind) => detail.lines.filter((l) => l.kind === kind)
    .map((l) => l.words.map((word, i) => ({ word, ...markChip(l.marks[i]) })));
  return [
    { title: 'Real words', rows: lines('real') },
    { title: 'Made-up words', rows: lines('nonsense') },
    { title: 'Spelling', rows: detail.dictation.length > 0 ? [detail.dictation.map(spellChip)] : [] },
    { title: 'Passage', rows: [], text: passageText(detail.passage) },
  ];
}

const chipText = (chip) => `${chip.word} ${chip.label}${chip.built ? ` (built: ${chip.built})` : ''}`;

const playedOn = (detail) => `Played on ${weekLabel(detail.day)}, Lesson ${detail.taughtUpTo}.`;

function questRecord(profile, content, states) {
  const baseline = profile.baseline;
  if (baseline == null || !Number.isFinite(baseline.day)) return null;
  const kept = profile.baselineDetail;
  const current = isQuestDetail(kept) && !(kept.rebuilt && kept.checked === undefined);
  if (current && kept.day === baseline.day) return { detail: kept, kept: true };
  return { detail: rebuildQuestDetail(baseline, content, states, profile.startLesson), kept: false };
}

export function resultsDocument(detail, cw = same, title = TITLE) {
  const sections = resultSections(detail).map((s) => `<h2>${esc(s.title)}</h2>`
    + (s.text !== undefined ? `<p>${esc(s.text)}</p>`
      : s.rows.length === 0 ? `<p class="empty">${cw(title === TITLE ? 'None in the quest.' : 'None in this check.')}</p>`
        : s.rows.map((row) => `<p class="line">${row.map((c) => `<span class="chip ${c.kind}">${esc(chipText(c))}</span>`).join(' ')}</p>`).join('')));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>`
    + `@font-face { font-family: 'Andika'; src: url("${FONT_URL}") format('woff2'); font-weight: 400; font-style: normal; }`
    + '@page { margin: 12mm; }'
    + "body { margin: 0; font-family: 'Andika', sans-serif; font-size: 11pt; line-height: 1.3; color: #000; background: #fff; }"
    + 'h1 { margin: 0 0 1.5mm; font-size: 18pt; } h2 { margin: 3mm 0 1mm; font-size: 13pt; break-after: avoid; } p { margin: 0 0 1.5mm; }'
    + '.note { font-style: italic; } .empty { color: #444; }'
    + '.line { padding-left: 2mm; border-left: 0.6mm solid #999; break-inside: avoid; }'
    + '.chip { display: inline-block; margin: 0.4mm 1mm 0.4mm 0; padding: 0 2mm; border: 0.3mm solid #000; border-radius: 3mm; white-space: nowrap; }'
    + '.chip.missed { font-weight: 700; border-width: 0.6mm; } .chip.unreached { color: #444; border-style: dashed; } .chip.unknown { color: #444; border-style: dotted; }'
    + `</style></head><body><h1>${esc(title)}</h1><p>${esc(playedOn(detail))}</p>`
    + (noteFor(detail, cw) ? `<p class="note">${esc(noteFor(detail, cw) ?? '')}</p>` : '')
    + `${sections.join('')}</body></html>`;
}

export function mount(el, ctx, params = {}) {
  return redirectOld('quest-results', ctx, params);
}

export function answersInto(body, ctx, params = {}) {
  const cw = childWords(ctx);
  const index = Number(params.check);
  const chosen = params.check !== undefined && Number.isInteger(index) ? ctx.profile.checks?.[index] : undefined;
  if (params.check !== undefined) return showCheck(body, ctx, cw, isCheckRecord(chosen) ? chosen : null);
  if (params.assessment !== undefined) {
    const at = Number(params.assessment);
    const placement = Number.isInteger(at) ? ctx.profile.placements?.[at] : undefined;
    return showAssessment(body, cw, isPlacement(placement) ? placement : null, canPrint({ flavour: ctx.flavour ?? FLAVOUR }));
  }
  const record = questRecord(ctx.profile, ctx.content, ctx.states);
  if (!record) {
    body.append(h('p', { class: 'gu-empty' }, 'No answers here yet.'));
    return () => {};
  }
  const { detail } = record;
  if (!record.kept) {
    ctx.profile = { ...ctx.profile, baselineDetail: detail };
    Promise.resolve(ctx.save()).catch(( err) => console.error('The rebuilt Entrance Quest results could not be saved', err));
  }

  drawResults(body, cw, detail, TITLE, canPrint({ flavour: ctx.flavour ?? FLAVOUR }));
  return () => {};
}

function showCheck(body, ctx, cw, detail) {
  if (!detail) body.append(h('p', { class: 'gu-empty' }, 'That monthly check is not here.'));
  else {
    body.append(h('h2', { class: 'gu-subtitle' }, CHECK_TITLE));
    drawResults(body, cw, detail, CHECK_TITLE, canPrint({ flavour: ctx.flavour ?? FLAVOUR }));
  }
  return () => {};
}

function showAssessment(body, cw, placement, printing) {
  if (!placement) {
    body.append(h('p', { class: 'gu-empty' }, 'That Assessment is not here.'));
    return () => {};
  }
  body.append(h('h2', { class: 'gu-subtitle' }, ASSESSMENT_TITLE));
  drawResults(body, cw, placement.detail, ASSESSMENT_TITLE, printing);
  const words = isHeartCheck(placement.heart) ? placement.heart.words : [];
  if (words.length > 0) {
    body.append(h('section', { class: 'gu-quest-section' },
      h('h2', { class: 'gu-subtitle' }, 'Heart words'),
      h('div', { class: 'gu-answer-line' }, words.map(( x) => {
        const chip = markChip(x.right);
        return h('span', { class: ['gu-answer', chip.kind] }, h('span', { class: 'gu-answer-word', lang: 'en' }, x.w), ' ', h('span', { class: 'gu-answer-mark' }, chip.label));
      }))));
  }
  return () => {};
}

function drawResults(body, cw, detail, title, printing = true) {
  const lock = createLock();
  const message = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const print = () => lock.run(async () => {
    message.textContent = '';
    try {
      if (!(await printHtml(resultsDocument(detail, cw, title), { doc: body.ownerDocument }))) message.textContent = "The print window didn't open. Try again.";
    } catch (err) {
      console.error('The results could not be printed', err);
      message.textContent = DX("The results couldn't be printed in this browser window.");
    }
  });

  const chipEl = (chip) => h('span', { class: ['gu-answer', chip.kind] },
    h('span', { class: 'gu-answer-word', lang: 'en' }, chip.word), ' ',
    h('span', { class: 'gu-answer-mark' }, chip.label),
    chip.built ? ` (built: ${chip.built})` : null);
  body.append(...[
    noteFor(detail, cw) ? h('p', { class: 'gu-note' }, noteFor(detail, cw)) : null,
    h('p', { class: 'gu-hint' }, playedOn(detail)),
    printing ? h('div', { class: 'gu-row' }, h('button', { type: 'button', class: 'gu-link gu-print-answers', onClick: () => { print().catch((err) => console.error('The Entrance Quest results could not be printed', err)); } }, 'Print these answers')) : null,
    printing ? message : null,
    ...resultSections(detail).map((section) => h('section', { class: 'gu-quest-section' },
      h('h2', { class: 'gu-subtitle' }, section.title),
      section.text !== undefined ? h('p', {}, section.text)
        : section.rows.length === 0 ? h('p', { class: 'gu-empty' }, cw(title === TITLE ? 'None in the quest.' : 'None in this check.'))
          : section.rows.map((row) => h('div', { class: 'gu-answer-line' }, row.map(chipEl)))))].filter((node) => node !== null));
}
