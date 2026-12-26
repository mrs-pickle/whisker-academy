import { h } from '../core/dom.js';
import { createArrivalGuard, createLock } from '../core/lock.js';
import { composePage } from '../engine/page-recipe.js';
import { pageBlobId, pageFillKey, pagesNow, storyFillKey } from '../profile/pages.js';
import { newProfile } from '../profile/profile.js';
import { artUrl, bigButton, kittenBubble, layeredArt } from '../ui/components.js';
import { grownUpPress, usesSumGate } from '../ui/adult-gate.js';
import { backMark } from '../ui/back.js';
import { FLAVOUR } from '../core/flavour.js';
import { ERASE_COLOR, cleanOps, fillAt, fillMask, lineMask, paintOf, regionSeeds, replayFills } from '../ui/floodfill.js';
import { pageUrl } from '../ui/page-parts.js';
import { MAX_PIXELS, MAX_SIDE, tooBigToOpen, tooBigToShow } from '../ui/prepare-image.js';
import { canPrint, notePrinted, printOptions, printPages } from '../ui/print-pages.js';
import { castArt } from '../ui/story-stage.js';


export const COLORIN_LINES = Object.freeze({ pick: 'colorin.pick', start: 'colorin.start', empty: 'colorin.empty' });

const STARTER_CRAYONS = Object.freeze(newProfile().unlocked.crayons.map((c) => c.toLowerCase()));
const OWN_ART = Object.freeze(STARTER_CRAYONS.slice(0, 8));

export const CRAYON_NAMES = Object.freeze({
  '#e63946': 'red', '#f4a261': 'orange', '#f6d55c': 'yellow', '#6bbf59': 'green', '#4a90d9': 'blue', '#9b6bcc': 'purple',
  '#f28fb5': 'pink', '#8d5b3e': 'brown', '#87ceeb': 'light blue', '#b5e48c': 'light green', '#2e7d32': 'dark green',
  '#ffdab9': 'peach', '#c8b6ff': 'lavender', '#9e9e9e': 'gray', '#333333': 'black', '#2a9d8f': 'teal',
  '#00b4d8': 'sky blue', '#ff006e': 'hot pink', '#e0ac69': 'tan', '#ffd700': 'gold', '#5a3825': 'dark brown',
  '#8338ec': 'violet', '#ff7f50': 'coral', '#c77dff': 'light purple', '#fb8500': 'bright orange', '#1d3557': 'navy blue',
  '#ff4d6d': 'watermelon', '#98ff98': 'mint green', '#40e0d0': 'turquoise', '#6d597a': 'plum', '#ff69b4': 'bubblegum pink',
  '#556b2f': 'olive green', '#74c69d': 'sea green', '#4b0082': 'indigo', '#ffb703': 'sunflower yellow', '#b5838d': 'dusty rose',
  '#800020': 'burgundy', '#a0522d': 'sienna', '#e76f51': 'terracotta', '#6a8eae': 'blue gray', '#f4a7bb': 'light pink',
  '#8ab17d': 'sage green', '#9ef01a': 'lime green', '#5e60ce': 'periwinkle', '#f2c14e': 'mustard', '#7f5539': 'cocoa',
});

export function crayonName(hex) {
  const key = String(hex).toLowerCase();
  if (Object.hasOwn(CRAYON_NAMES, key)) return CRAYON_NAMES[ (key)];
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(key.slice(i, i + 2), 16) / 255);
  if (![r, g, b].every(Number.isFinite)) return 'a color';
  const max = Math.max(r, g, b), min = Math.min(r, g, b), light = (max + min) / 2;
  if (max - min < 0.12) return light > 0.85 ? 'white' : light < 0.2 ? 'black' : 'gray';
  const d = max - min;
  const hue = (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  const names = [[15, 'red'], [45, 'orange'], [70, 'yellow'], [160, 'green'], [200, 'teal'], [255, 'blue'], [290, 'purple'], [335, 'pink'], [360, 'red']];
  const name = (names.find(([upTo]) => hue < upTo) ?? names[0])[1];
  return light > 0.75 ? `light ${name}` : light < 0.3 ? `dark ${name}` : name;
}
export const ERASER = 'eraser';
const CRAYON = /^#[0-9a-f]{6}$/i;
const FILL_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const REGION = /^r\d+$/;
const PAGE_SVG = /^colorin\/[a-z0-9-]+$/;
const FAMILY = 'family:';
const MADE = 'made:';




export const fillsKey = (pageId) => storyFillKey(pageId);

export const fillsKeyFamily = (id) => pageFillKey(id);

export const familyPageParam = (id) => FAMILY + id;

export const pageParam = (page) => (page.source === 'family' ? familyPageParam(page.id) : page.source === 'made' ? MADE + page.id : page.id);

export function applyFill(fills, pageId, region, color) {
  return { ...fills, [region]: color };
}

export function cleanFills(value) {
  const fills = {};
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return fills;
  for (const [region, color] of Object.entries(value)) {
    if (REGION.test(region) && typeof color === 'string' && FILL_COLOR.test(color)) fills[region] = color.toLowerCase();
  }
  return fills;
}

export function storyColoring(value) {
  if (value !== null && typeof value === 'object' && !Array.isArray(value) && (Object.hasOwn(value, 'ops') || Object.hasOwn(value, 'regions'))) {
    const { regions, ops } = (value);
    return { regions: cleanFills(regions), ops: Array.isArray(ops) ? ops : [] };
  }
  return { regions: cleanFills(value), ops: [] };
}

export function familyColoring(value) {
  if (Array.isArray(value)) return { old: value, ops: [] };
  if (value !== null && typeof value === 'object') {
    const { old, ops } = (value);
    return { old: Array.isArray(old) ? old : [], ops: Array.isArray(ops) ? ops : [] };
  }
  return { old: [], ops: [] };
}

const sixDigits = (hex) => (hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex).toLowerCase();

export function regionFills(regions, regionOf, mask, w, h) {
  return regionSeeds(regionOf, mask, w, h).flatMap(({ x, y, region }) => {
    const color = regions[`r${region}`];
    return color ? [{ x, y, color: sixDigits(color) }] : [];
  });
}


export function createColoring(pageId, saved) {
  let fills = cleanFills(saved);
  const past = [];
  return {
    fills: () => fills,
    fill(region, color) {
      if (fills[region] === color) return false;
      past.push(fills);
      fills = applyFill(fills, pageId, region, color);
      return true;
    },
    erase(region) {
      if (!Object.hasOwn(fills, region)) return false;
      past.push(fills);
      const { [region]: _gone, ...rest } = fills;
      fills = rest;
      return true;
    },
    undo() {
      const before = past.pop();
      if (!before) return false;
      fills = before;
      return true;
    },
    canUndo: () => past.length > 0,
  };
}

export function crayonList(profile) {
  const kept = profile?.unlocked?.crayons;
  const colors = (Array.isArray(kept) ? kept : []).filter((c) => typeof c === 'string' && CRAYON.test(c)).map((c) => c.toLowerCase());
  return colors.length > 0 ? [...new Set(colors)] : [...STARTER_CRAYONS];
}

export const crayonArt = (hex) => (OWN_ART.includes(hex) ? `ui/crayon-${hex.slice(1)}` : null);

export function unlockedPages(colorin, profile) {
  const kept = profile?.unlocked?.colorin;
  const have = new Set(Array.isArray(kept) ? kept : []);
  return pageList(colorin).filter((page) => have.has(page.id));
}

const pageList = (colorin) => (Array.isArray(colorin) ? colorin : [])
  .filter((page) => typeof page?.id === 'string' && typeof page.svg === 'string' && PAGE_SVG.test(page.svg));

export function galleryPages(colorin, profile, library) {
  const list = Array.isArray(library) ? library : [];
  const kept = profile?.unlocked?.colorin;
  const unlocked = Array.isArray(kept) ? kept : [];
  const shown = [];
  const earnedStory = new Set(list.filter((p) => p.source === 'story' && Number.isFinite(p.earnedDay)).map((p) => p.id));
  const have = new Set(unlocked);
  for (const page of pageList(colorin).filter((p) => have.has(p.id) || earnedStory.has(p.id))) {
    const day = list.find((p) => p.source === 'story' && p.id === page.id)?.earnedDay;
    shown.push({ page: { source: 'story', id: page.id, page }, day: Number.isFinite(day) ? (day) : -Infinity, rank: unlocked.indexOf(page.id) });
  }
  for (const meta of list) {
    if (meta.source === 'story' || !Number.isFinite(meta.earnedDay)) continue;
    shown.push({ page: { source: meta.source, id: meta.id, meta }, day: (meta.earnedDay), rank: meta.order });
  }
  return shown.sort((a, b) => (a.day === b.day ? b.rank - a.rank : b.day - a.day)).map((s) => s.page);
}

export function askedPage(param, colorin, library) {
  if (typeof param !== 'string') return undefined;
  for (const [prefix, source] of ([[FAMILY, 'family'], [MADE, 'made']])) {
    if (!param.startsWith(prefix)) continue;
    const id = param.slice(prefix.length);
    const meta = (Array.isArray(library) ? library : []).find((p) => p.source === source && p.id === id);
    return meta ? { source, id, meta } : undefined;
  }
  const page = pageList(colorin).find((p) => p.id === param);
  return page ? { source: 'story', id: page.id, page } : undefined;
}

const PAGE_AREA = Object.freeze({ left: 176, top: 8, width: 1024, height: 640 });

export function fitPage(width, height) {
  const scale = Math.min(PAGE_AREA.width / width, PAGE_AREA.height / height);
  const wide = Math.round(width * scale);
  const tall = Math.round(height * scale);
  return { left: PAGE_AREA.left + Math.round((PAGE_AREA.width - wide) / 2), top: PAGE_AREA.top + Math.round((PAGE_AREA.height - tall) / 2), width: wide, height: tall };
}


export const ONE_ROW = 16;
const TWO_ROW_WIDTH = 1096 - 10 - 16 - 72 - 4;
const TWO_ROW_CRAYON = Object.freeze({ min: 50, max: 54, gap: 4 });

export function crayonTray(count, hit = 0) {
  if (count <= ONE_ROW || hit > TWO_ROW_CRAYON.max) return { rows: 1 };
  const { min, max, gap } = TWO_ROW_CRAYON;
  const columns = Math.ceil(count / 2);
  const width = Math.max(min, Math.min(max, Math.floor((TWO_ROW_WIDTH + gap) / columns) - gap));
  return { rows: 2, columns, width, slides: columns * (width + gap) - gap > TWO_ROW_WIDTH };
}
const leastHit = (el) => {
  try {
    const value = parseFloat(el.ownerDocument?.defaultView?.getComputedStyle?.(el).getPropertyValue('--hit') ?? '');
    return Number.isFinite(value) ? value : 0;
  } catch { return 0; }
};
const CARD = Object.freeze({ width: 280, height: 175 });





export async function readFills(store, key) {
  try {
    return { saved: await store.get(key), readable: true };
  } catch (err) {
    console.error(`The coloring under ${key} could not be read, so this visit's coloring is not saved`, err);
    return { saved: undefined, readable: false };
  }
}

const storyArt = (page) => ({
  id: page.id,
  text: () => globalThis.fetch(`assets/art/${page.svg}.svg`).then((response) => {
    if (!response.ok) throw new Error(`${page.svg}.svg: HTTP ${response.status}`);
    return response.text();
  }),
});

const madeArt = (ctx, meta) => ({ id: meta.id, text: async () => composePage( (meta.recipe), await ctx.readParts()) });

function svgOf(text, id, doc) {
  const parsed = new globalThis.DOMParser().parseFromString(text, 'image/svg+xml');
  if (parsed.documentElement.nodeName !== 'svg' || parsed.getElementsByTagName('parsererror').length > 0) {
    throw new Error(`The picture of ${id} is not a picture`);
  }
  const svg = (doc.importNode(parsed.documentElement, true));
  svg.classList.add('colorin-svg');
  return svg;
}

async function loadPage(ctx, page, doc) {
  const [text, { saved, readable }] = await Promise.all([page.text(), readFills(ctx.store, fillsKey(page.id))]);
  const svg = svgOf(text, page.id, doc);
  const stored = storyColoring(saved);
  const picture = await drawnPicture(text, svg, stored, readable).catch(( err) => {
    console.error(`The picture of ${page.id} could not be drawn to color by area`, err);
    return null;
  });
  const regions = new Map();
  for (const el of svg.querySelectorAll('[data-region]')) {
    const id = el.getAttribute('data-region') ?? '';
    if (REGION.test(id)) regions.set(id, { el, drawn: el.getAttribute('fill') ?? '#ffffff' });
  }
  const coloring = createColoring(page.id, stored.regions);
  const paint = () => {
    const fills = coloring.fills();
    for (const [id, region] of regions) region.el.setAttribute('fill', fills[id] ?? region.drawn);
  };
  if (!picture) paint();
  return { svg, picture, regions, coloring, paint, readable, stored };
}

async function svgImage(text) {
  const img = new globalThis.Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
  await img.decode();
  return img;
}

function pixelsOf(img, w, h) {
  const canvas = canvasOf(w, h);
  const g = typeof canvas.getContext === 'function' ? canvas.getContext('2d', { willReadFrequently: true }) : null;
  if (!g) return null;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  g.drawImage(img, 0, 0, w, h);
  return g.getImageData(0, 0, w, h).data;
}

const REGION_BLUE = 201;

export function regionMapSvg(text) {
  const root = new globalThis.DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
  root.setAttribute('shape-rendering', 'crispEdges');
  for (const el of root.querySelectorAll('[data-region]')) {
    const n = Number((el.getAttribute('data-region') ?? '').slice(1));
    el.setAttribute('fill', `rgb(${n & 255},${(n >> 8) & 255},${REGION_BLUE})`);
  }
  return new globalThis.XMLSerializer().serializeToString(root);
}

export async function drawnPicture(text, svg, stored, readable) {
  const width = Number(svg.getAttribute('width'));
  const height = Number(svg.getAttribute('height'));
  if (typeof globalThis.Image !== 'function' || !(width > 0 && height > 0) || !canDraw()) return null;
  const lines = await svgImage(text);
  const mask = once(() => fillMask( (pixelsOf(lines, width, height)), width, height));
  let base = [];
  if (Object.keys(stored.regions).length > 0) {
    const map = (pixelsOf(await svgImage(regionMapSvg(text)), width, height));
    const regionOf = new Int32Array(width * height);
    for (let i = 0, p = 0; i < regionOf.length; i++, p += 4) {
      if (map[p + 2] === REGION_BLUE && map[p + 3] === 255) regionOf[i] = map[p] + 256 * map[p + 1];
    }
    base = regionFills(stored.regions, regionOf, mask(), width, height);
  }
  const ops = cleanOps(stored.ops, width, height);
  return areaPicture({ width, height, lines, mask, base, ops, readable, scale: 2 });
}

function once(make) {
  let made = null;
  return () => (made ??= { value: make() }).value;
}

const canDraw = () => {
  const canvas = canvasOf(1, 1);
  return typeof canvas.getContext === 'function' && canvas.getContext('2d') !== null;
};

function areaPicture({ mask, older, ...parts }) {
  const picture = ({
    ...parts,
    get mask() { return mask(); },
    older,
    layer: new Uint8ClampedArray(parts.width * parts.height * 4),
  });
  if (parts.base.length > 0 || parts.ops.length > 0) picture.layer = layerOf(picture);
  return picture;
}

function layerOf(picture) {
  const { width, height, base, ops, older } = picture;
  const all = [...base, ...ops];
  if (all.length === 0) return new Uint8ClampedArray(width * height * 4);
  return replayFills(width, height, picture.mask, all, older && base.length > 0 ? { mask: older(), count: base.length } : undefined);
}


const canvasOf = (width, height, className) => (h('canvas', { class: className, width, height }));
const context2d = (canvas, options) => (canvas.getContext('2d', options));
const colorsImage = (picture) => new globalThis.ImageData(picture.layer, picture.width, picture.height);

async function loadFamilyPicture(ctx, meta) {
  const [blob, { saved, readable }] = await Promise.all([
    Promise.resolve(ctx.store.getBlob(pageBlobId(meta.id))),
    readFills(ctx.store, fillsKeyFamily(meta.id)),
  ]);
  if (!(blob instanceof Blob)) throw new Error(`The picture of ${meta.id} is not saved`);
  if (await tooBigToOpen(blob)) throw new Error(`The picture of ${meta.id} is too big to open`);
  const bitmap = await globalThis.createImageBitmap(blob);
  const { width, height } = bitmap;
  if (!(width <= MAX_SIDE && height <= MAX_SIDE && width * height <= MAX_PIXELS)) {
    bitmap.close();
    throw new Error(`The picture of ${meta.id} is too big to open`);
  }
  const lines = canvasOf(width, height);
  const g = context2d(lines, { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.fillRect(0, 0, width, height);
  g.drawImage(bitmap, 0, 0);
  bitmap.close();
  const pixels = once(() => g.getImageData(0, 0, width, height).data);
  const { old, ops } = familyColoring(saved);
  return areaPicture({
    width, height, lines, readable, scale: 1,
    mask: once(() => fillMask(pixels(), width, height)),
    older: once(() => lineMask(pixels(), width, height)),
    base: cleanOps(old, width, height),
    ops: cleanOps(ops, width, height),
  });
}

function drawColored(target, picture) {
  const colors = canvasOf(picture.width, picture.height);
  context2d(colors).putImageData(colorsImage(picture), 0, 0);
  const g = context2d(target);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, target.width, target.height);
  g.drawImage(colors, 0, 0, target.width, target.height);
  g.globalCompositeOperation = 'multiply';
  g.drawImage(picture.lines, 0, 0, target.width, target.height);
  g.globalCompositeOperation = 'source-over';
}

const familyCard = async (ctx, meta) => cardOf(await loadFamilyPicture(ctx, meta));

function cardOf(picture) {
  const scale = Math.min(1, (CARD.width * 2) / picture.width, (CARD.height * 2) / picture.height);
  const card = canvasOf(Math.max(1, Math.round(picture.width * scale)), Math.max(1, Math.round(picture.height * scale)), 'colorin-card-canvas');
  drawColored(card, picture);
  return card;
}

function crayonPicture(hex) {
  const own = crayonArt(hex);
  const img = h('img', { src: artUrl(own ?? 'ui/crayon'), alt: '', draggable: 'false' });
  return own ? h('span', { class: 'colorin-crayon-art' }, img)
    : h('span', { class: 'colorin-crayon-art gift-crayon', style: { '--crayon': hex } }, img);
}

const eraserPicture = () => h('span', { class: 'colorin-eraser-art', 'aria-hidden': 'true' });

function printButton(onHeld, ctx) {
  const flavour = ctx?.flavour ?? FLAVOUR;
  if (!canPrint({ flavour })) return { button: null, cancel: () => {} };
  const sum = usesSumGate(flavour);
  const button = h('button', { type: 'button', class: 'colorin-print', 'aria-label': sum ? 'Print this page (for grown-ups)' : 'Print this page: grown-ups, hold for 3 seconds' },
    h('span', { class: 'colorin-print-fill', 'aria-hidden': 'true' }),
    h('span', { class: 'colorin-print-label' }, sum ? 'Print' : 'Hold to print'));
  return { button, ...grownUpPress(button, onHeld, { ctx, flavour }) };
}

const STORY_PAGE = Object.freeze({ w: 1280, h: 800 });

function printableBlob(blob, w, h) {
  const src = URL.createObjectURL(blob);
  return { src, w, h, release: () => URL.revokeObjectURL(src) };
}

const storyPrintable = (svg) => printableBlob(new Blob([new globalThis.XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }), STORY_PAGE.w, STORY_PAGE.h);

async function areaPrintable(picture) {
  const w = picture.width * picture.scale;
  const h = picture.height * picture.scale;
  const sheet = canvasOf(w, h);
  drawColored(sheet, picture);
  const blob = await new Promise((resolve) => sheet.toBlob(resolve, 'image/png'));
  if (!(blob instanceof Blob)) throw new Error('The colored page could not be drawn for printing');
  return printableBlob(blob, w, h);
}

async function printShown(room, page, view) {
  const meta = room.library.find((p) => p.source === page.source && p.id === page.id);
  const shown = await view.printable();
  let printed;
  try {
    printed = await printPages([{ src: shown.src, w: shown.w, h: shown.h, words: meta?.words ?? [] }], { doc: room.doc, ...printOptions(room.ctx) });
  } finally {
    shown.release();
  }
  if (meta && printed) await notePrinted(room.ctx, [meta.id], room.ctx.day);
}

const toolButton = ({ label, icon, onClick, className }) => h('button', { type: 'button', class: ['colorin-tool', className], onClick },
  icon, h('span', { class: 'colorin-tool-label' }, label));

function pagesIcon(room, page) {
  const img = (h('img', { class: 'colorin-pages-icon', alt: '', draggable: 'false' }));
  if (page.source === 'story') {
    img.src = `assets/art/${page.page.svg}.svg`;
    return img;
  }
  const { meta } = page;
  if (meta.source === 'made') {
    room.ctx.readParts().then(( parts) => {
      if (room.live()) img.src = pageUrl( (meta.recipe), parts);
    }).catch(( err) => console.error(`The picture of ${page.id} could not be drawn`, err));
    return img;
  }
  Promise.resolve(room.ctx.store.getBlob(pageBlobId(page.id))).then(async ( blob) => {
    if (!room.live() || !(blob instanceof Blob)) return;
    if ((await tooBigToShow(blob)) || !room.live()) return;
    const url = URL.createObjectURL(blob);
    room.onExit(() => URL.revokeObjectURL(url));
    img.src = url;
  }).catch(( err) => console.error(`The picture of ${page.id} could not be read`, err));
  return img;
}

const backButton = (room) => backMark(bigButton({ label: 'Back', icon: 'ui/door-button', onClick: () => room.go('hub') }), 'leave');

const CLICK_REACH = 10;

function colorByArea(room, picture, { sheet, crayon, canUndo }, drawing, saved) {
  const { width, height, mask, ops } = picture;
  const colors = canvasOf(width, height, 'colorin-family-colors');
  const paint = () => context2d(colors).putImageData(colorsImage(picture), 0, 0);
  drawing.classList.add('colorin-family-lines');
  let made = 0;
  const persist = () => {
    canUndo(made > 0);
    if (!picture.readable) return;
    const { key, value } = saved();
    Promise.resolve(room.ctx.store.set(key, value))
      .catch(( err) => console.error('The coloring could not be saved', err));
  };
  const area = h('div', { class: 'colorin-family', onClick: ( event) => {
    if (!room.arrival.allows(event)) return;
    const box = area.getBoundingClientRect();
    if (!(box.width > 0 && box.height > 0)) return;
    const x = Math.min(width - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * width)));
    const y = Math.min(height - 1, Math.max(0, Math.floor(((event.clientY - box.top) / box.height) * height)));
    const held = crayon();
    const color = held === ERASER ? ERASE_COLOR : held;
    const rgba = paintOf(color);
    const done = rgba ? fillAt(picture.layer, mask, width, height, x, y, rgba, Math.ceil((CLICK_REACH * width) / box.width)) : null;
    if (!done || done.changed === 0) return;
    ops.push({ x: done.x, y: done.y, color });
    made++;
    paint();
    persist();
  } }, colors, drawing);
  paint();
  sheet.append(area);
  return {
    undo() {
      if (made === 0) return;
      ops.pop();
      made--;
      picture.layer = layerOf(picture);
      paint();
      persist();
    },
    printable: () => areaPrintable(picture),
  };
}

async function showStoryPage(room, page, host) {
  const loaded = await loadPage(room.ctx, page, room.doc);
  if (!room.live()) return null;
  const { picture, stored } = loaded;
  if (picture) {
    return colorByArea(room, picture, host, loaded.svg, () => ({ key: fillsKey(page.id), value: { regions: stored.regions, ops: [...picture.ops] } }));
  }
  const { sheet, crayon, canUndo } = host;
  const persist = () => {
    canUndo(loaded.coloring.canUndo());
    if (!loaded.readable) return;
    const fills = loaded.coloring.fills();
    const value = stored.ops.length > 0 ? { regions: fills, ops: stored.ops } : fills;
    Promise.resolve(room.ctx.store.set(fillsKey(page.id), value))
      .catch(( err) => console.error('The coloring could not be saved', err));
  };
  loaded.svg.addEventListener('click', (event) => {
    if (!room.arrival.allows(event)) return;
    const target = (event.target);
    const id = target?.closest?.('[data-region]')?.getAttribute('data-region');
    if (!id || !loaded.regions.has(id)) return;
    const held = crayon();
    if (!(held === ERASER ? loaded.coloring.erase(id) : loaded.coloring.fill(id, held))) return;
    loaded.paint();
    persist();
  });
  sheet.append(loaded.svg);
  return {
    undo() {
      if (!loaded.coloring.undo()) return;
      loaded.paint();
      persist();
    },
    printable: async () => storyPrintable(loaded.svg),
  };
}

async function showFamilyPage(room, meta, host) {
  const picture = await loadFamilyPicture(room.ctx, meta);
  if (!room.live()) return null;
  const fit = fitPage(picture.width, picture.height);
  const { sheet } = host;
  sheet.classList.add('family');
  Object.assign(sheet.style, { left: `${fit.left}px`, top: `${fit.top}px`, width: `${fit.width}px`, height: `${fit.height}px` });
  return colorByArea(room, picture, host, (picture.lines), () => ({ key: fillsKeyFamily(meta.id), value: { old: picture.base, ops: [...picture.ops] } }));
}

const regionsOf = (ctx, page) => (page.source === 'story' ? storyArt(page.page) : madeArt(ctx, page.meta));

function showPage(room, page, others) {
  const { ctx, root } = room;
  const colors = crayonList(ctx.profile);
  let crayon = colors[0];
  let view = null;
  const sheet = h('div', { class: 'colorin-sheet' });
  const crayons = [];
  const pick = (held, button) => {
    crayon = held;
    for (const c of crayons) c.setAttribute('aria-pressed', String(c === button));
    button.classList.remove('pop');
    void button.offsetWidth;
    button.classList.add('pop');
  };
  for (const hex of colors) {
    const button = h('button', { type: 'button', class: 'colorin-crayon', 'aria-label': `${crayonName(hex)} crayon`, 'aria-pressed': String(hex === crayon),
      'data-color': hex, onClick: () => pick(hex, button) }, crayonPicture(hex));
    crayons.push(button);
  }
  const eraser = h('button', { type: 'button', class: 'colorin-crayon colorin-eraser', 'aria-label': 'Eraser', 'aria-pressed': 'false',
    onClick: () => pick(ERASER, eraser) }, eraserPicture());
  crayons.push(eraser);
  const undo = (toolButton({ label: 'Undo', icon: h('span', { class: 'colorin-undo-icon', 'aria-hidden': 'true' }),
    className: 'colorin-undo', onClick: () => view?.undo() }));
  undo.disabled = true;
  const printing = createLock();
  const print = printButton(() => {
    const shown = view;
    if (!shown) return;
    printing.run(() => printShown(room, page, shown)).catch((err) => console.error(`The page ${page.id} could not be printed`, err));
  }, room.ctx);
  room.onExit(print.cancel);

  const layout = crayonTray(colors.length, leastHit(room.root));
  const tray = h('div', { class: ['colorin-tray', layout.rows === 2 && 'two-rows'], role: 'group', 'aria-label': 'Crayons',
    style: layout.rows === 2 ? { '--cols': String(layout.columns), '--crayon-w': `${layout.width}px` } : {} }, crayons);
  if (layout.rows === 2 && layout.slides) {
    tray.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      tray.scrollLeft += e.deltaY;
      e.preventDefault();
    }, { passive: false });
  }
  root.append(
    h('div', { class: 'colorin-tools' },
      undo,
      backMark(toolButton({ label: 'Pages', icon: pagesIcon(room, others[0] ?? page), onClick: () => room.go('colorin') }), 'up'),
      toolButton({ label: 'Back', icon: h('img', { src: artUrl('ui/door-button'), alt: '', draggable: 'false' }), onClick: () => room.go('hub') }),
      print.button),
    sheet,
    tray);

  const host = { sheet, crayon: () => crayon, canUndo: (yes) => { undo.disabled = !yes; } };
  (page.source === 'family' ? showFamilyPage(room, page.meta, host) : showStoryPage(room, regionsOf(ctx, page), host))
    .then((shown) => {
      view = shown;
      if (shown) ctx.say(COLORIN_LINES.start);
    })
    .catch((err) => console.error(`The page ${page.id} could not be shown`, err));
}

function showGallery(room, pages) {
  const { ctx, root } = room;
  let drawing = Promise.resolve();
  const waiting = new Map();
  const draw = (p, frame) => {
    const show = (picture) => { if (room.live()) frame.append(picture); };
    const failed = (err) => console.error(`The page ${p.id} could not be shown`, err);
    const card = p.source === 'family' ? () => familyCard(ctx, p.meta)
      : () => loadPage(ctx, regionsOf(ctx, p), room.doc).then(({ svg, picture }) => (picture && picture.base.length + picture.ops.length > 0 ? cardOf(picture) : svg));
    drawing = drawing.then(() => (room.live() ? card().then(show) : undefined)).catch(failed);
  };
  const cardFor = (p) => {
    const frame = h('span', { class: 'colorin-card-picture' });
    const param = p.source === 'story' ? p.id : pageParam(p.meta);
    const card = h('button', { type: 'button', class: 'colorin-card', 'aria-label': p.source === 'story' ? p.page.title ?? p.id : 'Coloring page', 'data-page': param,
      onClick: ( event) => { if (room.arrival.allows(event)) room.go('colorin', { page: param }); } }, frame);
    waiting.set(card, () => draw(p, frame));
    return card;
  };
  const grid = h('div', { class: 'colorin-pages colorin-shelf', role: 'group', 'aria-label': 'My coloring pages' }, pages.map(cardFor));
  root.append(grid, h('div', { class: 'colorin-leave' }, backButton(room)));
  const drawCard = (card) => {
    const start = waiting.get(card);
    waiting.delete(card);
    start?.();
  };
  const Observer = globalThis.IntersectionObserver;
  if (typeof Observer === 'function') {
    const seen = new Observer((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        seen.unobserve(entry.target);
        drawCard(entry.target);
      }
    }, { root: grid, rootMargin: '240px 0px' });
    for (const card of waiting.keys()) seen.observe(card);
    room.onExit(() => seen.disconnect());
  } else {
    for (const card of [...waiting.keys()]) drawCard(card);
  }
  ctx.say(COLORIN_LINES.pick);
}

function showEmpty(room) {
  const { ctx, root } = room;
  const words = ctx.content?.voice?.[COLORIN_LINES.empty]?.text;
  const bubble = h('div', { class: 'colorin-empty-bubble' }, kittenBubble({ lineId: COLORIN_LINES.empty }));
  root.append(
    h('div', { class: 'colorin-empty' },
      h('div', { class: 'colorin-blank' }, typeof words === 'string' ? h('p', { class: 'colorin-empty-text' }, words) : null),
      h('div', { class: 'colorin-empty-kitten' }, layeredArt(castArt('kitten', ctx.profile?.look, 'sit')), bubble)),
    h('div', { class: 'colorin-leave' }, backButton(room)));
  ctx.say(COLORIN_LINES.empty).then(() => bubble.remove());
}

export function mount(el, ctx, params = {}) {
  const lock = createLock();
  let live = true;
  const exits = [];
  const root = h('div', { class: 'colorin' }, h('img', { class: 'scene-bg', src: artUrl('bg/colorin'), alt: '' }));
  el.append(root);
  const room = {
    ctx,
    root,
    doc: el.ownerDocument,
    go: (name, p) => {
      lock.run(() => ctx.router.go(name, p)).catch(( err) => console.error(`The color-in room could not open "${name}"`, err));
    },
    arrival: createArrivalGuard(),
    live: () => live,
    onExit: (fn) => { exits.push(fn); },
    library: [],
  };

  Promise.resolve().then(() => pagesNow(ctx)).catch(( err) => {
    console.error('The coloring pages could not be read', err);
    return [];
  }).then((library) => {
    if (!live) return;
    room.library = library;
    const pages = galleryPages(ctx.content?.colorin, ctx.profile, library);
    const page = askedPage(params.page, ctx.content?.colorin, library);
    if (page) showPage(room, page, pages.filter((p) => p.source !== page.source || p.id !== page.id));
    else if (pages.length > 0) showGallery(room, pages);
    else showEmpty(room);
  }).catch(( err) => console.error('The color-in room could not be shown', err));
  return () => {
    live = false;
    for (const exit of exits) exit();
  };
}
