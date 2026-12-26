import { FLAVOUR } from './flavour.js';

export const FOUNDER_KEY = 'founder';

export const founderOn = ({ flavour = FLAVOUR } = {}) => flavour === 'app';

export function normalizeFounder(raw) {
  const r = (raw);
  if (r === null || typeof r !== 'object' || Array.isArray(r)) return null;
  if (typeof r.since !== 'string' || !Number.isFinite(Date.parse(r.since))) return null;
  return { since: r.since };
}

export async function markFounder(store, { on = founderOn(), now = () => new Date() } = {}) {
  if (!on || !store) return false;
  try {
    if (normalizeFounder(await store.get(FOUNDER_KEY))) return false;
    await store.set(FOUNDER_KEY, { since: now().toISOString() });
    return true;
  } catch (err) {
    console.error('The founder mark could not be noted on this device', err);
    return false;
  }
}

export async function isFounder(kv) {
  if (!kv) return false;
  try {
    return normalizeFounder(await kv.get(FOUNDER_KEY)) !== null;
  } catch (err) {
    console.error('The founder mark could not be read on this device', err);
    return false;
  }
}
