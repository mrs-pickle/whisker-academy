export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 800;

export const TINTS = Object.freeze(['paper', 'cream', 'blue', 'green', 'rose', 'lilac']);

export function fitScale(width, height) {
  const scale = Math.min(width / STAGE_WIDTH, height / STAGE_HEIGHT);
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

export const isFreeScene = (name) => typeof name === 'string' && name.startsWith('grownup/') && name !== 'grownup/setup';

export function keyboardBox({ vvHeight, vvTop, layoutHeight, scale }) {
  if (![vvHeight, vvTop, layoutHeight, scale].every(Number.isFinite)) return null;
  if (scale > 1.01 || vvHeight <= 0 || vvHeight >= layoutHeight - 1) return null;
  if (layoutHeight - vvHeight < layoutHeight * KEYBOARD_SHARE) return null;
  return { top: Math.max(0, Math.round(vvTop)), height: Math.round(vvHeight) };
}

export const KEYBOARD_SHARE = 0.25;

const FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

export function revealFocused(doc) {
  const el = (doc?.activeElement ?? null);
  if (!el || !FIELDS.has(String(el.tagName).toUpperCase())) return null;
  const target = (el.closest?.('form, .gu-row') ?? el);
  const view = doc.defaultView;
  const scrolls = (node) => /^(auto|scroll)$/.test(view?.getComputedStyle ? view.getComputedStyle(node).overflowY : node.style?.overflowY ?? '');
  let box = el.parentElement;
  while (box && !scrolls(box)) box = box.parentElement;
  if (!box) return null;
  const frame = box.getBoundingClientRect();
  const want = target.getBoundingClientRect().bottom + 8 - frame.bottom;
  const room = el.getBoundingClientRect().top - 8 - frame.top;
  const by = Math.min(want, room);
  if (by <= 0) return null;
  const top = box.scrollTop;
  box.scrollTop += by;
  return { box, top };
}

export const MIN_TARGET = 48;

export const MIN_TEXT = 12;

function setLeast(el, scale) {
  el.style.setProperty('--hit', `${Math.ceil(MIN_TARGET / scale)}px`);
  el.style.setProperty('--min-text', `${Math.ceil(MIN_TEXT / scale)}px`);
}

const focusedField = (doc) => {
  const el = (doc?.activeElement ?? null);
  return el && FIELDS.has(String(el.tagName).toUpperCase()) ? el : null;
};

export function keyboardPan({ visible, scale, top, bottom, fieldTop }) {
  if (![visible, scale, top, bottom, fieldTop].every(Number.isFinite) || scale <= 0) return 0;
  const height = STAGE_HEIGHT * scale;
  if (height <= visible) return 0;
  const mid = STAGE_HEIGHT / 2;
  const dy = (bottom - top) * scale > visible - 16
    ? 8 - visible / 2 - (fieldTop - mid) * scale
    : -((top + bottom) / 2 - mid) * scale;
  const limit = (height - visible) / 2;
  return Math.round(Math.max(-limit, Math.min(limit, dy))) || 0;
}

export function mountStage(root) {
  const doc = root.ownerDocument;
  const el = doc.createElement('div');
  el.className = 'stage';
  root.classList.add('viewport');
  root.replaceChildren(el);

  let scale = 1;
  let free = false;
  let restScale = 0;
  let restWidth = 0;
  let restHeight = 0;
  let shownHeight = 0;
  const squeezed = () => focusedField(doc) !== null && restHeight > 0 && Math.abs(root.clientWidth - restWidth) < 2
    && root.clientHeight < restHeight * (1 - KEYBOARD_SHARE);
  const panFor = (at) => {
    const field = focusedField(doc);
    if (!field || (typeof el.contains === 'function' && !el.contains(field))) return 0;
    const target = (field.closest?.('form, .gu-row') ?? field);
    const box = el.getBoundingClientRect();
    const y = ( v) => (v - box.top) / (at || 1);
    const f = field.getBoundingClientRect();
    const t = target.getBoundingClientRect();
    return keyboardPan({ visible: root.clientHeight, scale: restScale, top: y(t.top), bottom: y(t.bottom), fieldTop: y(f.top) });
  };
  const fit = () => {
    const typing = shownHeight > 0 || squeezed();
    if (typing) el.setAttribute('data-keyboard', '');
    else {
      el.removeAttribute('data-keyboard');
      restWidth = root.clientWidth;
      restHeight = root.clientHeight;
    }
    if (free) {
      scale = 1;
      el.style.transform = '';
      setLeast(el, 1);
      return;
    }
    if (typing && restScale) {
      const at = scale;
      scale = restScale;
      el.style.transform = `translate(-50%, -50%) translateY(${panFor(at)}px) scale(${scale})`;
      return;
    }
    scale = fitScale(root.clientWidth, root.clientHeight);
    restScale = scale;
    el.style.transform = `translate(-50%, -50%) scale(${scale})`;
    setLeast(el, scale);
  };
  fit();
  const view = doc.defaultView;
  const resized = () => {
    const was = el.hasAttribute('data-keyboard');
    fit();
    if (el.hasAttribute('data-keyboard') && !was) revealFocused(doc);
  };
  if (view?.ResizeObserver) new view.ResizeObserver(resized).observe(root);
  else view?.addEventListener('resize', resized);
  const vv = view?.visualViewport;
  const followKeyboard = () => {
    const box = keyboardBox({ vvHeight: vv.height, vvTop: vv.offsetTop, layoutHeight: doc.documentElement?.clientHeight ?? 0, scale: vv.scale ?? 1 });
    if (box) {
      root.setAttribute('data-keyboard', '');
      root.style.setProperty('--vv-top', `${box.top}px`);
      root.style.setProperty('--vv-h', `${box.height}px`);
    } else {
      root.removeAttribute('data-keyboard');
      root.style.removeProperty('--vv-top');
      root.style.removeProperty('--vv-h');
      if (view.scrollY) view.scrollTo?.(0, 0);
    }
    const height = box?.height ?? 0;
    if (height === shownHeight) return;
    shownHeight = height;
    fit();
    if (box) revealFocused(doc);
  };
  if (vv) {
    vv.addEventListener('resize', followKeyboard);
    vv.addEventListener('scroll', followKeyboard);
  }
  doc.addEventListener?.('focusin', () => {
    if (!el.hasAttribute('data-keyboard') || !focusedField(doc)) return;
    fit();
    revealFocused(doc);
  });
  const setFree = (on, kind = '') => {
    free = on === true;
    if (free) el.setAttribute('data-free', kind);
    else el.removeAttribute('data-free');
    fit();
  };
  return { el, scale: () => scale, setFree };
}

export function applyComfort(el, { textSpacing, tint }) {
  el.setAttribute('data-spacing', textSpacing === 'wide' ? 'wide' : 'normal');
  el.setAttribute('data-tint', TINTS.includes(tint) ? tint : 'paper');
}
