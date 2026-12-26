import { bytesFromBase64, createPdf, fitsWinAnsi, PAGE_HEIGHT, PAGE_WIDTH, textWidth, wrapText } from '../core/pdf.js';
import { BRAND } from '../core/brand.js';
import { REPORT_LOGO } from './report-logo.js';
import { firstName } from './tutor-report.js';
import { PDF_TITLE, pdfModel } from './tutor-report.js';


const LEFT = 54;
const WIDTH = PAGE_WIDTH - 2 * LEFT;
const TOP = 50;
const BOTTOM = PAGE_HEIGHT - 62;
const BODY = 9;
const SMALL = 8.5;
const NOTE = 7.5;
const lead = ( size) => size * 1.28;
const LABEL_WIDTH = 140;

export const GAME_NAME = BRAND.title;
export const GAME_WEBSITE = BRAND.website ?? null;
const LOGO = 43;
let logoImage = (null);
const logo = () => (logoImage ??= { width: REPORT_LOGO.width, height: REPORT_LOGO.height, data: bytesFromBase64(REPORT_LOGO.base64) });

export const reportPdfName = (day) => `whisker-academy-report-${new Date(day * 86400000).toISOString().slice(0, 10)}.pdf`;

export const pdfCanShowName = (name) => fitsWinAnsi(firstName(name));

export const reportPdf = (r, options = {}) => layoutPdf(pdfModel(r, { ...options, name: pdfCanShowName(options.name ?? '') ? options.name : '' }), { created: r.to * 86400000 });


export function layoutPdf(model, { created = 0 } = {}) {
  const pdf = createPdf({ title: PDF_TITLE, created });
  const text = (x, y, t, o = {}) => pdf.text(x, y, t, { size: BODY, ...o });

  const lines = (t, { size = BODY, bold = false, gray = 0, x = LEFT, width = WIDTH, after = 3, keep = false } = {}) => {
    const ls = wrapText(t, width, bold, size);
    return { h: ls.length * lead(size) + after, keep, draw: (y) => ls.forEach((l, i) => text(x, y + size + i * lead(size), l, { size, bold, gray })) };
  };

  const labelled = (label, t) => {
    const head = `${label}:`;
    const extra = textWidth(head, true, BODY) - textWidth(head, false, BODY);
    const ls = wrapText(`${head} ${t}`, WIDTH - extra, false, BODY);
    return { h: ls.length * lead(BODY) + 4, draw: (y) => ls.forEach((l, i) => {
      const base = y + BODY + i * lead(BODY);
      if (i > 0) { text(LEFT, base, l); return; }
      text(LEFT, base, head, { bold: true });
      text(LEFT + textWidth(head, true, BODY) + textWidth(' ', false, BODY), base, l.slice(head.length + 1));
    }) };
  };

  const chunks = (b) => {
    if (b.kind === 'p') return [b.label ? labelled(b.label, b.text) : lines(b.text, { after: 4 })];
    if (b.kind === 'kv') {
      return b.rows.map(([k, v]) => {
        const ls = wrapText(v, WIDTH - LABEL_WIDTH, false, BODY);
        const ks = wrapText(`${k}:`, LABEL_WIDTH - 14, true, BODY);
        return { h: Math.max(ls.length, ks.length) * lead(BODY) + 1.5, draw: (y) => {
          ks.forEach((l, i) => text(LEFT, y + BODY + i * lead(BODY), l, { bold: true }));
          ls.forEach((l, i) => text(LEFT + LABEL_WIDTH, y + BODY + i * lead(BODY), l));
        } };
      }).concat([{ h: 3, draw: () => {} }]);
    }
    if (b.kind === 'ul' || b.kind === 'ol') {
      const out = b.kind === 'ul' && b.label ? [lines(b.label, { bold: true, after: 1, keep: true })] : [];
      b.items.forEach((item, n) => {
        const mark = b.kind === 'ol' ? `${n + 1}.` : '•';
        const ls = wrapText(item, WIDTH - 16, false, BODY);
        out.push({ h: ls.length * lead(BODY) + 2, draw: (y) => {
          text(LEFT + 3, y + BODY, mark);
          ls.forEach((l, i) => text(LEFT + 16, y + BODY + i * lead(BODY), l));
        } });
      });
      out.push({ h: 4, draw: () => {} });
      return out;
    }
    if (b.kind === 'ruled') return [];
    const widths = (b.widths ?? b.head.map(() => 100 / b.head.length)).map((w) => (w / 100) * WIDTH);
    const xs = widths.map((_, i) => LEFT + widths.slice(0, i).reduce((a, w) => a + w, 0));
    const PAD = 2.6;
    const bar = (b);
    const BAR_W = 30;
    const rowChunk = (cells, bold, share = null) => {
      const wrapped = cells.map((c, i) => wrapText(c, widths[i] - 2 * PAD - (i === bar.barCol && share !== null ? BAR_W + 4 : 0), bold, SMALL));
      const h = Math.max(...wrapped.map((w) => w.length)) * lead(SMALL) + 2 * PAD - 1;
      return { h, draw: ( y) => {
        if (bold) pdf.rect(LEFT, y, WIDTH, h, { fill: 0.88 });
        wrapped.forEach((ls, i) => {
          let x = xs[i] + PAD;
          if (i === bar.barCol && share !== null) {
            const top = y + PAD + 1.5;
            pdf.rect(x, top, BAR_W, 6, { fill: 0.92, stroke: 0.55, width: 0.4 });
            if (share > 0) pdf.rect(x, top, BAR_W * Math.min(1, share), 6, { fill: 0.35 });
            x += BAR_W + 4;
          }
          ls.forEach((l, j) => text(x, y + PAD + SMALL - 1 + j * lead(SMALL), l, { size: SMALL, bold }));
        });
        pdf.line(LEFT, y + h, LEFT + WIDTH, y + h, { width: 0.4, gray: 0.55 });
      } };
    };
    const header = rowChunk(b.head, true);
    const out = [];
    if (b.caption) out.push(lines(b.caption, { size: SMALL, bold: true, after: 2, keep: true }));
    out.push({ ...header, keep: true });
    b.rows.forEach((row, i) => out.push({ ...rowChunk(row, false, bar.bars?.[i] ?? null), repeat: header, ...(b.rows.length >= 3 && i === b.rows.length - 2 ? { keep: true } : {}) }));
    out.push(b.note ? lines(b.note, { size: NOTE, gray: 0.25, after: 5 }) : { h: 5, draw: () => {} });
    if (b.note) out.at(-1).h += 1.5;
    return out;
  };

  pdf.addPage();
  const headTop = TOP - 22;
  pdf.image(LEFT, headTop, LOGO, LOGO, logo());
  text(LEFT + LOGO + 10, headTop + (GAME_WEBSITE ? 19 : 26), GAME_NAME, { size: 13, bold: true });
  if (GAME_WEBSITE) text(LEFT + LOGO + 10, headTop + 33, GAME_WEBSITE, { size: BODY, gray: 0.3 });
  pdf.line(LEFT, headTop + LOGO + 7, LEFT + WIDTH, headTop + LOGO + 7, { width: 0.5, gray: 0.6 });
  let y = headTop + LOGO + 16;
  text(LEFT, y + 17, model.title, { size: 17, bold: true });
  y += 24;
  text(LEFT, y + BODY, model.subtitle, { size: BODY, gray: 0.3 });
  y += 15;
  pdf.line(LEFT, y, LEFT + WIDTH, y, { width: 1.2, gray: 0.2 });
  y += 8;
  for (const [label, value] of model.ident) {
    text(LEFT, y + BODY, `${label}:`, { bold: true });
    if (value) text(LEFT + 92, y + BODY, value);
    else pdf.line(LEFT + 92, y + BODY + 1.5, LEFT + 92 + 170, y + BODY + 1.5, { width: 0.6 });
    y += lead(BODY) + 2;
  }
  y += 4;

  const newPage = () => {
    pdf.addPage();
    text(LEFT, TOP - 14, GAME_WEBSITE ? `${GAME_NAME} · ${GAME_WEBSITE}` : GAME_NAME, { size: NOTE, gray: 0.35 });
    const cont = `${model.title} (continued)`;
    text(LEFT + WIDTH - textWidth(cont, false, NOTE), TOP - 14, cont, { size: NOTE, gray: 0.35 });
    y = TOP;
  };

  const flow = [];
  for (const section of model.sections) {
    flow.push({ h: 20, keep: true, draw: (top) => {
      text(LEFT, top + 12.5, section.heading, { size: 11, bold: true });
      pdf.line(LEFT, top + 16, LEFT + WIDTH, top + 16, { width: 0.5, gray: 0.45 });
    } });
    for (const b of section.blocks) flow.push(...chunks(b));
  }
  flow.forEach((chunk, i) => {
    let need = chunk.h;
    for (let j = i; flow[j]?.keep && flow[j + 1]; j++) need += flow[j + 1].h;
    if (y + need > BOTTOM && y > TOP) {
      newPage();
      if (chunk.repeat) { chunk.repeat.draw(y); y += chunk.repeat.h; }
    }
    chunk.draw(y);
    y += chunk.h;
  });

  const pages = pdf.pageCount;
  for (let i = 0; i < pages; i++) {
    pdf.onPage(i);
    pdf.line(LEFT, BOTTOM + 14, LEFT + WIDTH, BOTTOM + 14, { width: 0.5, gray: 0.5 });
    text(LEFT, BOTTOM + 26, model.footer, { size: NOTE, gray: 0.2 });
    const page = `Page ${i + 1} of ${pages}`;
    text(LEFT + WIDTH - textWidth(page, false, NOTE), BOTTOM + 26, page, { size: NOTE, gray: 0.2 });
  }
  return pdf.bytes();
}
