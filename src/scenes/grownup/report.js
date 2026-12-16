import { pdfBase64 } from '../../core/pdf.js';
import { isNative } from '../../core/platform.js';
import { h } from '../../core/dom.js';
import { FLAVOUR } from '../../core/flavour.js';
import { createLock } from '../../core/lock.js';
import { heroOf } from '../../profile/hero.js';
import { studentText } from '../../ui/child-words.js';
import { pdfCanShowName, reportPdf, reportPdfName } from '../../engine/report-pdf.js';
import { esc, printHtml } from '../../ui/print-pages.js';
import { firstName, KEEP_TOGETHER_ROWS, printReport, reportCsv, reportDates, reportSections, summaryText, tutorReport } from '../../engine/tutor-report.js';
import { closeAdultGate, usesSumGate } from '../../ui/adult-gate.js';
import { askGrownUp, cornerFrame } from './gate.js';
import { passLabel } from './passes.js';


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
  const io = ctx?.nativeIo;
  if (typeof io?.shareFile === 'function' || isNative()) {
    try {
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
  const summary = (h('textarea', { class: 'gu-report-summary', readonly: true, rows: '9', 'aria-label': 'Short summary' }));
  summary.value = summaryText(report);
  const nav = (globalThis.navigator);
  const copy = () => lock.run(async () => {
    const text = summaryText(report, { name: nameInput.value });
    try {
      if (typeof nav?.clipboard?.writeText !== 'function') throw new Error('no clipboard');
      await nav.clipboard.writeText(text);
      message.textContent = 'Summary copied. Paste it into an email or a message.';
    } catch {
      summary.focus();
      summary.select?.();
      message.textContent = 'The summary is selected: copy it from the box with your device\'s Copy.';
    }
  });
  const share = () => lock.run(async () => {
    if (usesSumGate(ctx.flavour ?? FLAVOUR) && !(await askGrownUp(ctx))) { message.textContent = 'Nothing was shared.'; return; }
    try {
      await nav.share({ title: 'Reading practice summary', text: summaryText(report, { name: nameInput.value }) });
      message.textContent = '';
    } catch (err) {
      if ( (err)?.name === 'AbortError') return;
      console.warn('The summary could not be shared', err);
      message.textContent = "The summary couldn't be shared here. Use Copy summary instead.";
    }
  });
  const print = () => lock.run(async () => {
    message.textContent = '';
    try {
      if (!(await printHtml(reportDocument(report, typedName() ? { name: typedName() } : {}), { doc: el.ownerDocument }))) message.textContent = "The print window didn't open. Try again.";
    } catch (err) {
      console.error('The tutor report could not be printed', err);
      message.textContent = "The report couldn't be printed in this browser window.";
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
          : "The PDF couldn't be shared here. Try again, or copy the short summary instead.";
    if ((how === 'saved' || how === 'shared') && nameInput.value.trim() && !pdfCanShowName(nameInput.value)) {
      message.textContent += " The PDF's letters can't show that name, so its Name line is left blank to write in.";
    }
  });
  const csv = () => {
    const name = reportFileName(ctx.day);
    const url = URL.createObjectURL(new Blob([reportCsv(report, { name: nameInput.value })], { type: 'text/csv' }));
    urls.push(url);
    const link = h('a', { href: url, download: name, hidden: true });
    el.append(link);
    link.click();
    link.remove();
    message.textContent = `CSV file made: ${name}. Your browser puts it in your Downloads.`;
  };
  body.append(
    h('p', { class: 'gu-hint' }, app
      ? "A one- or two-page report for your child's tutor, made on this device only. Share PDF opens your Share sheet, so you can send it by Mail or Messages or keep it in Files. It has no name on it unless you type a first name below."
      : "A one- or two-page report for your child's tutor, made on this device only. Save PDF puts it in your Downloads to send by email. Print gives the longer report. Neither has a name on it unless you type a first name below; the printout has blank lines for a name and birth date."),
    h('p', { class: 'gu-hint' }, reportDates(report)),
    h('div', { class: 'gu-field' },
      h('label', { class: 'gu-label', for: 'gu-report-name' }, 'First name (optional, for this report only; never saved or put in a file name)'),
      nameInput),
    h('div', { class: 'gu-row gu-wrap' },
      h('button', { type: 'button', class: 'gu-button gu-primary gu-report-pdf', onClick: () => { makePdf().catch((err) => console.error(err)); } }, app ? 'Share PDF' : 'Save PDF'),
      h('button', { type: 'button', class: 'gu-button', onClick: () => { print().catch((err) => console.error(err)); } }, 'Print'),
      h('button', { type: 'button', class: 'gu-button', onClick: csv }, 'Save as CSV')),
    message,
    h('section', { class: 'gu-report-section', 'data-report': 'summary' },
      h('h2', { class: 'gu-subtitle' }, 'Short summary'),
      h('p', { class: 'gu-hint' }, "A few lines to paste into an email or a text to your child's tutor."),
      summary,
      h('div', { class: 'gu-row gu-wrap' },
        h('button', { type: 'button', class: 'gu-button gu-copy-summary', onClick: () => { copy().catch((err) => console.error(err)); } }, 'Copy summary'),
        typeof nav?.share === 'function'
          ? h('button', { type: 'button', class: 'gu-button gu-share-summary', onClick: () => { share().catch((err) => console.error(err)); } }, 'Share summary')
          : null)),
    ...reportSections(report).map((s) => h('section', { class: 'gu-report-section' },
      h('h2', { class: 'gu-subtitle' }, s.title),
      s.table ? h('table', { class: 'gu-table' },
        h('thead', {}, h('tr', {}, s.table.head.map((c) => h('th', {}, c)))),
        h('tbody', {}, s.table.rows.map((row) => h('tr', {}, row.map((c, i) => (i === 0 ? h('th', {}, c) : h('td', {}, c))))))) : null,
      (s.lines ?? []).map((line) => h('p', {}, line)))));
  return () => { for (const url of urls) URL.revokeObjectURL(url); closeAdultGate(); };
}
