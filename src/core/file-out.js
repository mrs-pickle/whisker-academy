import { h } from './dom.js';
import { isNative, nativePlugins } from './platform.js';
import { adultGate } from '../ui/adult-gate.js';



export function downloadText(el, urls, text, name, mime = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  urls.push(url);
  const link = h('a', { href: url, download: name, hidden: true });
  el.append(link);
  link.click();
  link.remove();
}

async function loadNativeIo() {
  const { createNativeIo } = await import('./native-io.js');
  return createNativeIo(nativePlugins());
}

export async function appIo(ctx) {
  return ctx?.nativeIo ?? loadNativeIo();
}

export async function saveText(name, text, mime, { el, urls, ctx, native = isNative(), io, gate = adultGate }) {
  if (!native) {
    downloadText(el, urls, text, name, mime);
    return 'saved';
  }
  if (!(await gate(ctx))) return 'refused';
  try {
    return await (io ?? ctx?.nativeIo ?? await loadNativeIo()).shareText(name, text, mime);
  } catch (err) {
    console.error('The file could not be shared', err);
    return 'unshared';
  }
}
