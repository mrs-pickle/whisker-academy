import { pdfBase64 } from '../../core/pdf.js';
import { isNative } from '../../core/platform.js';
import { appIo, saveText } from '../../core/file-out.js';
import { h } from '../../core/dom.js';
import { FLAVOUR } from '../../core/flavour.js';
import { createLock } from '../../core/lock.js';
import { heroOf } from '../../profile/hero.js';
import { childWords, studentText } from '../../ui/child-words.js';
import { pdfCanShowName, reportPdf, reportPdfName } from '../../engine/report-pdf.js';
import { canPrint, esc, printHtml } from '../../ui/print-pages.js';
import { firstName, KEEP_TOGETHER_ROWS, printReport, reportCsv, reportDates, reportSections, summaryText, tutorReport } from '../../engine/tutor-report.js';
import { closeAdultGate, usesSumGate } from '../../ui/adult-gate.js';
import { plainLessonName } from '../../curriculum/lessons.js';
import { UNITS } from '../../curriculum/units.js';
import { letterFamilies } from '../../engine/letters.js';
import { askGrownUp, cornerFrame } from './gate.js';
import { letterSheetButton } from './letters.js';
import { coloringCard } from './pages.js';
import { passLabel } from './passes.js';
import { answersInto } from './quest-results.js';
import { answerSets } from './skills.js';
import { deviceWords } from '../../core/wording.js';
const DX = deviceWords();


export const REPORT_TITLE = 'Reading practice report';
export { PRINT_TITLE } from '../../engine/tutor-report.js';

export const reportFileName = (day) => `reading-report-${new Date(day * 86400000).toISOString().slice(0, 10)}.csv`;

export const REPORT_CSS = [
  '@page { size: letter; margin: 1in 1in 0.9in; @bottom-center { content: "Page " counter(page) " of " counter(pages); font-family: "Times New Roman", Times, "Liberation Serif", serif; font-size: 9.5pt; color: #333; } }',
  '* { box-sizing: border-box; }',
  'html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }',
  'body { margin: 0; font-family: "Times New Roman", Times, "Liberation Serif", serif; font-size: 11.5pt; line-height: 1.38; color: #000; background: #fff; }',
  '@media screen { body { max-width: 6.5in; margin: 0.6in auto; } }',
  '.masthead { text-align: center; padding-bottom: 8pt; border-bottom: 1.6pt solid #34495e; margin-bottom: 4pt; }',
  '.masthead h1 { margin: 0; font-size: 19pt; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; }',
  '.masthead .sub { margin: 3pt 0 0; font-size: 11.5pt; font-style: italic; text-align: center; }',
  '.rule2 { border: 0; border-top: 0.5pt solid #34495e; margin: 0 0 12pt; }',
  '.ident { width: 100%; border-collapse: collapse; margin: 0 0 14pt; font-size: 11.5pt; }',
  '.ident td { padding: 2.5pt 0; vertical-align: bottom; border: 0; }',
  '.ident .k { font-weight: 700; white-space: nowrap; width: 1.45in; }',
  '.fill { display: inline-block; min-width: 2.6in; border-bottom: 0.6pt solid #000; height: 1.05em; }',
  'section { margin: 0 0 12pt; }',
  'h2 { font-size: 12.5pt; font-weight: 700; text-decoration: underline; text-underline-offset: 2.5pt; margin: 14pt 0 6pt; break-after: avoid; page-break-after: avoid; }',
  'p { margin: 0 0 7pt; text-align: justify; hyphens: auto; orphans: 3; widows: 3; }',
  '.block { margin: 0 0 10pt; }',
  '.keep { break-inside: avoid; page-break-inside: avoid; }',
  '.caption { font-weight: 700; font-size: 10.5pt; margin: 0 0 3pt; text-align: left; break-after: avoid; }',
  'table.data { width: 100%; border-collapse: collapse; font-size: 10.5pt; line-height: 1.25; }',
  'table.data th, table.data td { border: 0.75pt solid #000; padding: 3pt 6pt; text-align: left; vertical-align: top; }',
  'table.data thead th { background: #d9d9d9; font-weight: 700; }',
  'table.data tbody th { font-weight: 400; }',
  'table.data tr { break-inside: avoid; page-break-inside: avoid; }',
  'table.data thead { display: table-header-group; }',
  '.note { font-size: 9.5pt; font-style: italic; margin: 3pt 0 0; text-align: left; }',
  'ol, ul { margin: 0 0 8pt; padding-left: 22pt; } li { margin: 0 0 5pt; padding-left: 3pt; break-inside: avoid; }',
  'ul li { margin-bottom: 2pt; } .lead { margin-bottom: 3pt; }',
  '.ruled .line { border-bottom: 0.6pt solid #000; height: 21pt; }',
  '.ruled .label { font-weight: 700; display: inline-block; margin-top: 6pt; }',
  '.ruled .label + .fill { min-width: 1.2in; margin-left: 6pt; }',
  '.closing { margin-top: 18pt; break-inside: avoid; page-break-inside: avoid; }',
  '.closing p { text-align: left; }',
  '.sign { display: flex; gap: 0.5in; margin-top: 20pt; }',
  '.sign div { flex: 1; } .sign .k { font-weight: 700; }',
  '.sign .fill, .sign .given { min-width: 0; width: 100%; display: block; height: 1.5em; border-bottom: 0.6pt solid #000; margin-bottom: 3pt; }',
  '.sign small { font-size: 9.5pt; }',
  'table.kv { border-collapse: collapse; margin: 0 0 8pt; } table.kv th { text-align: left; font-weight: 700; padding: 1.5pt 12pt 1.5pt 0; vertical-align: top; white-space: nowrap; } table.kv td { padding: 1.5pt 0; }',
  '.bar { display: inline-block; width: 0.42in; height: 6pt; border: 0.5pt solid #777; background: #eee; margin-right: 4pt; vertical-align: middle; } .bar span { display: block; height: 100%; background: #555; }',
  'footer { margin-top: 18pt; border-top: 0.5pt solid #888; padding-top: 4pt; font-size: 9pt; color: #333; }',
  'footer p { margin: 0; text-align: left; }',
].join('\n');

export const NAMED_SECTIONS = new Set(['Reason for Report', 'Where the Student Is Now', 'Summary']);

export function reportDocument(report, meta = {}) {
  const doc = printReport(report, meta);
  const blank = '<span class="fill"></span>';
  const who = firstName(meta.name ?? '');
  let named = false;
  const t = (text) => esc(named ? studentText(text, who) : text);
  const block = (b) => {
    if (b.kind === 'p') return `<p>${b.label ? `<b>${t(b.label)}:</b> ` : ''}${t(b.text)}</p>`;
    if (b.kind === 'ol') return `<ol>${b.items.map((item) => `<li>${t(item)}</li>`).join('')}</ol>`;
    if (b.kind === 'ul') return `${b.label ? `<p class="lead"><b>${t(b.label)}:</b></p>` : ''}<ul>${b.items.map((item) => `<li>${t(item)}</li>`).join('')}</ul>`;
    if (b.kind === 'kv') return `<table class="kv">${b.rows.map(([k, v]) => `<tr><th>${t(k)}:</th><td>${t(v)}</td></tr>`).join('')}</table>`;
    if (b.kind === 'ruled') {
      return `<div class="ruled keep">${b.lines.map((l) => `<span class="label">${t(l)}</span>${blank}`).join('')}${'<div class="line"></div>'.repeat(b.count)}</div>`;
    }
    const cols = b.widths ? `<colgroup>${b.widths.map((w) => `<col style="width:${w}%">`).join('')}</colgroup>` : '';
    const table = `<table class="data">${cols}<thead><tr>${b.head.map((c) => `<th>${t(c)}</th>`).join('')}</tr></thead>`
      + `<tbody>${b.rows.map((row, r) => `<tr>${row.map((c, i) => (i === 0 ? `<th>${t(c)}</th>` : `<td>${bar(b, r, i)}${t(c)}</td>`)).join('')}</tr>`).join('')}</tbody></table>`;
    return `<div class="block${b.rows.length <= KEEP_TOGETHER_ROWS ? ' keep' : ''}">${b.caption ? `<p class="caption">${t(b.caption)}</p>` : ''}${table}${b.note ? `<p class="note">${t(b.note)}</p>` : ''}</div>`;
  };
  const bar = (b, row, col) => {
    const share = col === b.barCol ? b.bars?.[row] : null;
    return typeof share === 'number' ? `<span class="bar"><span style="width:${Math.round(Math.min(1, Math.max(0, share)) * 100)}%"></span></span>` : '';
  };
  const prepared = doc.preparedBy ? `<span class="given">${esc(doc.preparedBy)}</span>` : blank;
  const closing = `<div class="closing"><p>${t(doc.closing)}</p><div class="sign">`
    + `<div>${prepared}<small><span class="k">Prepared by</span> (parent)</small></div>`
    + `<div style="flex:0.6">${blank}<small><span class="k">Date</span></small></div></div></div>`;
  const sections = doc.sections.map((s, i) => {
    named = NAMED_SECTIONS.has(s.heading);
    const blocks = s.blocks.map(block);
    if (i === doc.sections.length - 1) blocks.push(`<div class="keep">${blocks.pop() ?? ''}${closing}</div>`);
    const [first, ...rest] = blocks;
    named = false;
    return `<section><div class="keep"><h2>${t(s.heading)}</h2>${first ?? ''}</div>${rest.join('')}</section>`;
  }).join('');
  const ident = doc.ident.map((row) => `<tr><td class="k">${esc(row.label)}:</td><td>${row.value ? esc(row.value) : blank}</td></tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(doc.title)}</title><style>${REPORT_CSS}</style></head><body>`
    + `<header class="masthead"><h1>${esc(doc.title)}</h1><p class="sub">${esc(doc.subtitle)}</p></header><hr class="rule2">`
    + `<table class="ident">${ident}</table>`
    + `<main>${sections}</main>`
    + `<footer>${doc.footer.map((line) => `<p>${esc(line)}</p>`).join('')}</footer></body></html>`;
}


export async function savePdf(ctx, el, urls, name, bytes) {
  if (typeof ctx?.nativeIo?.shareFile === 'function' || isNative()) {
    try {
      const io = await appIo(ctx);
      if (typeof io?.shareFile !== 'function') throw new Error('no way to share a file here');
      return await io.shareFile(name, pdfBase64(bytes), 'application/pdf');
    } catch (err) {
      console.error('The PDF could not be shared', err);
      return 'unshared';
    }
  }
  const url = URL.createObjectURL(new Blob([ (bytes)], { type: 'application/pdf' }));
  urls.push(url);
  const link = h('a', { href: url, download: name, hidden: true });
  el.append(link);
  link.click();
  link.remove();
  return 'saved';
}

export function csvMessage(how, name) {
  if (how === 'saved') return `CSV file made: ${name}. Your browser puts it in your Downloads.`;
  if (how === 'shared') return `The CSV file (${name}) went to the place you picked.`;
  if (how === 'cancelled') return 'Nothing was shared.';
  if (how === 'unshared') return "The CSV file couldn't be shared here. Try again.";
  return '';
}

const LEVEL_WORDS = Object.freeze({ 1: 'first', 2: 'second', 3: 'third', 4: 'top' });

export function onScreen(text, cw = (t) => t) {
  const plain = String(text)
    .replace(/\bSpelling tier (\d)( of 4)?/g, (_, n) => `Spelling, ${LEVEL_WORDS[ (Number(n))] ?? n} level`)
    .replace(/\bLesson (\d+) \([^)]*\)/g, (_, n) => `Lesson ${n}: ${plainLessonName(Number(n))}`)
    .replace(/the starting check \(the Entrance Quest or the Assessment\)/g, 'the Assessment')
    .replace(/\bat testing\b/g, 'at the Assessment').replace(/\bAt testing\b/g, 'At the Assessment')
    .replace(/^Known by unit: (.*)\.$/, (_, list) => `Known, by lessons: ${unitsInLessons(list)}.`)
    .replace(/\bthe student's\b/g, "your child's").replace(/\bThe student's\b/g, "Your child's")
    .replace(/\bthe student\b/g, 'your child').replace(/\bThe student\b/g, 'Your child');
  return cw(plain);
}

function unitsInLessons(list) {
  return UNITS.reduce((text, u) => text.replaceAll(`${u.name} `, `Lessons ${u.from} to ${u.to}: `), list);
}

export function letterPreviewLines(ctx, lines) {
  const families = letterFamilies(ctx.content ?? {}, ctx.profile ?? {}, ctx.states ?? new Map());
  const like = (list) => list.flatMap((f) => f.ids).slice(0, 3).join(', ');
  const secure = families.filter((f) => f.secure === f.ids.length);
  const working = families.filter((f) => f.secure < f.ids.length && f.secure + f.practicing > 0);
  return [
    ...lines.filter((line) => /^The student is learning/.test(line)),
    secure.length > 0 ? `Letters written well: like ${like(secure)}.` : 'Letters written well: none yet.',
    ...(working.length > 0 ? [`Still practicing: letters like ${like(working)}.`] : []),
    ...lines.filter((line) => /^Pencil start/.test(line)),
  ];
}

const allZero = (row) => row.length > 1 && row.slice(1).every((c) => /^0\/\d+$/.test(String(c)));

export function previewRows(table, app) {
  const kept = table.rows.filter((row) => !allZero(row));
  return app && kept.length === 0 && table.rows.length > 0 ? null : kept;
}

export function answersSection(ctx, params, cw) {
  const sets = answerSets(ctx.profile);
  const shown = h('div', { class: 'gu-answers-shown' });
  const show = (set) => {
    shown.replaceChildren(h('h3', { class: 'gu-subtitle' }, `${set.label}, ${shortDate(set.day)}`));
    answersInto(shown, ctx, set.params);
  };
  const wanted = params.open === 'answers'
    ? sets.find((s) => (params.check !== undefined && s.params.check === String(params.check)) || (params.assessment !== undefined && s.params.assessment === String(params.assessment))) ?? sets.at(-1)
    : undefined;
  const section = h('details', { class: 'gu-fold', 'data-report': 'answers', 'data-open': 'answers', ...(params.open === 'answers' ? { open: true } : {}) },
    h('summary', {}, 'Every Assessment answer'),
    sets.length === 0 ? h('p', { class: 'gu-empty' }, cw('No Assessment or check yet. The answers show here after the first one.'))
      : h('ul', { class: 'gu-list gu-answer-sets' }, sets.map((s) => h('li', {},
        h('button', { type: 'button', class: 'gu-link', 'data-answers': s.key, onClick: () => show(s) }, `${s.label}, ${shortDate(s.day)}`)))),
    shown);
  if (wanted) show(wanted);
  return section;
}

const shortDate = (day) => new Date(day * 86400000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function mount(el, ctx, params = {}) {
  const body = cornerFrame(el, ctx, params, 'report');
  if (!body) return () => {};
  const report = tutorReport({ profile: ctx.profile, states: ctx.states, content: ctx.content, settings: ctx.settings, day: ctx.day });
  const lock = createLock();
  const urls = [];
  const message = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const nameInput = (h('input', { class: 'gu-input', id: 'gu-report-name', maxlength: '24', autocomplete: 'off',
    onInput: () => { summary.value = summaryText(report, { name: nameInput.value }); } }));
  const typedName = () => firstName(nameInput.value);
  const summary = (h('textarea', { class: 'gu-report-summary', readonly: true, rows: '4', 'aria-label': 'Quick note for the tutor' }));
  summary.value = summaryText(report);
  const nav = (globalThis.navigator);
  const noteMessage = h('p', { class: 'gu-message gu-note-message', role: 'status', 'aria-live': 'polite' });
  const copyNote = async () => {
    const text = summaryText(report, { name: nameInput.value });
    try {
      if (typeof nav?.clipboard?.writeText !== 'function') throw new Error('no clipboard');
      await nav.clipboard.writeText(text);
      noteMessage.textContent = '';
      return true;
    } catch {
      summary.focus();
      summary.select?.();
      noteMessage.textContent = "The note is selected: copy it with your device's Copy.";
      return false;
    }
  };
  const copy = () => lock.run(copyNote);
  let shareWorks = true;
  const share = () => lock.run(async () => {
    if (usesSumGate(ctx.flavour ?? FLAVOUR) && !(await askGrownUp(ctx))) { noteMessage.textContent = 'Nothing was shared.'; return false; }
    try {
      await nav.share({ title: 'Reading practice summary', text: summaryText(report, { name: nameInput.value }) });
      noteMessage.textContent = '';
      return false;
    } catch (err) {
      if ( (err)?.name === 'AbortError') return false;
      console.warn('The summary could not be shared', err);
      shareWorks = false;
      const copied = await copyNote();
      if (copied) noteMessage.textContent = "Couldn't share here, so the note was copied. Paste it into a message.";
      else shareButton.textContent = 'Copy';
      return copied;
    }
  });
  const print = () => lock.run(async () => {
    message.textContent = '';
    try {
      if (!(await printHtml(reportDocument(report, typedName() ? { name: typedName() } : {}), { doc: el.ownerDocument }))) message.textContent = "The print window didn't open. Try again.";
    } catch (err) {
      console.error('The tutor report could not be printed', err);
      message.textContent = DX("The report couldn't be printed in this browser window.");
    }
  });
  const app = (ctx.flavour ?? FLAVOUR) === 'app';
  const makePdf = () => lock.run(async () => {
    message.textContent = '';
    if (usesSumGate(ctx.flavour ?? FLAVOUR) && !(await askGrownUp(ctx))) { message.textContent = 'Nothing was shared.'; return; }
    let bytes;
    try {
      bytes = reportPdf(report, { name: nameInput.value, label: ( item) => passLabel(item, ctx.content, heroOf(ctx.profile)) });
    } catch (err) {
      console.error('The PDF could not be made', err);
      message.textContent = "The PDF couldn't be made here.";
      return;
    }
    const file = reportPdfName(ctx.day);
    const how = await savePdf(ctx, el, urls, file, bytes);
    message.textContent = how === 'saved' ? `PDF made: ${file}. Your browser puts it in your Downloads.`
      : how === 'shared' ? `The PDF (${file}) went to the place you picked.`
        : how === 'cancelled' ? 'Nothing was shared.'
          : "The PDF couldn't be shared here. Try again, or share the quick note below instead.";
    if ((how === 'saved' || how === 'shared') && nameInput.value.trim() && !pdfCanShowName(nameInput.value)) {
      message.textContent += " The PDF's letters can't show that name, so its Name line is left blank to write in.";
    }
  });
  const csv = () => lock.run(async () => {
    message.textContent = '';
    const name = reportFileName(ctx.day);
    message.textContent = csvMessage(await saveText(name, reportCsv(report, { name: nameInput.value }), 'text/csv', { el, urls, ctx }), name);
  });
  const printing = canPrint({ flavour: ctx.flavour ?? FLAVOUR });
  const canShare = typeof nav?.share === 'function';
  const shareButton = h('button', { type: 'button', class: 'gu-button gu-share-summary', onClick: () => {
    (canShare && shareWorks ? share() : copy()).then((copied) => { if (copied) shareButton.textContent = 'Copied'; }).catch((err) => console.error(err));
  } }, canShare ? 'Share' : 'Copy');

  const cw = childWords(ctx);
  const pages = coloringCard(ctx);
  const answers = answersSection(ctx, params, cw);
  const card = (id, title, ...children) => h('section', { class: 'gu-card-section', 'data-report': id }, h('h2', { class: 'gu-subtitle' }, title), ...children);
  body.append(...[
    card('tutor', 'Tutor report',
      h('div', { class: 'gu-field' },
        h('label', { class: 'gu-label', for: 'gu-report-name' }, 'First name on the report (optional)'),
        nameInput,
        h('p', { class: 'gu-hint' }, 'Not saved anywhere.')),
      h('div', { class: 'gu-row gu-wrap' },
        h('button', { type: 'button', class: 'gu-button gu-primary gu-report-pdf', onClick: () => { makePdf().catch((err) => console.error(err)); } }, app ? 'Share the report (PDF)' : 'Save the report (PDF)'),
        printing ? h('button', { type: 'button', class: 'gu-link gu-report-print', onClick: () => { print().catch((err) => console.error(err)); } }, 'Print') : null,
        h('button', { type: 'button', class: 'gu-link gu-report-csv', onClick: () => { csv().catch((err) => console.error('The CSV could not be made', err)); } }, 'Spreadsheet (CSV)')),
      message,
      h('details', { class: 'gu-fold', 'data-report': 'preview' },
        h('summary', {}, 'Preview the report'),
        h('p', { class: 'gu-hint' }, reportDates(report)),
        ...reportSections(report).map((s) => h('section', { class: 'gu-report-section' },
          h('h3', { class: 'gu-subtitle' }, onScreen(s.title)),
          s.table ? h('table', { class: 'gu-table' },
            h('thead', {}, h('tr', {}, s.table.head.map((c) => h('th', {}, onScreen(c))))),
            h('tbody', {}, (previewRows(s.table, app) ?? [null]).map((row) => (row === null
              ? h('tr', { class: 'gu-table-empty' }, h('td', { colspan: String(s.table.head.length) }, 'None yet.'))
              : h('tr', {}, row.map((c, i) => (i === 0 ? h('th', {}, onScreen(c)) : h('td', {}, onScreen(c))))))))) : null,
          (s.title === 'Letter writing' ? letterPreviewLines(ctx, s.lines ?? []) : s.lines ?? []).map((line) => h('p', {}, onScreen(line)))))),
      answers),
    card('summary', 'Quick note for the tutor',
      summary,
      h('div', { class: 'gu-row gu-wrap' }, shareButton),
      noteMessage),
    card('pages', 'Coloring pages', pages.node),
    printing ? card('letters', 'Letters practice sheet',
      h('p', { class: 'gu-help' }, cw('A sheet of the letters your child is practicing this week, to write on paper.')),
      letterSheetButton(ctx)) : null].filter((node) => node !== null));
  if (params.open === 'answers') answers.scrollIntoView?.({ block: 'start' });
  return () => { pages.cleanup(); for (const url of urls) URL.revokeObjectURL(url); closeAdultGate(); };
}
