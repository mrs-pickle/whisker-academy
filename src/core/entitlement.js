import { FLAGS } from './flags.js';
import { FLAVOUR } from './flavour.js';
import { nativePlugins } from './platform.js';
import { ENTITLEMENT_KEY } from '../profile/students.js';

export const FREE_LAST = 10;




export const purchasesOn = ({ flags = FLAGS, flavour = FLAVOUR } = {}) => flags?.iap === true && flavour === 'app';

export function lessonUnlocked(lesson, { on = false, owned = false } = {}) {
  if (on !== true || owned === true) return true;
  return typeof lesson === 'number' && Number.isFinite(lesson) && lesson <= FREE_LAST;
}

export function normalizeEntitlement(raw) {
  const r = (raw);
  const ok = r !== null && typeof r === 'object' && !Array.isArray(r);
  return {
    owned: ok && r.owned === true,
    checked: ok && Number.isFinite(r.checked) ? r.checked : null,
  };
}

export function createEntitlement({ store = null, adapter = null, on = purchasesOn(), now = Date.now } = {}) {
  let owned = false;
  let answered = 0;
  const keep = async (value) => {
    owned = value;
    try {
      await store?.set(ENTITLEMENT_KEY, { owned: value, checked: now() });
    } catch (err) {
      console.error('The purchase could not be noted on this device', err);
    }
  };
  const asking = async (ask, otherwise) => {
    try {
      return await ask();
    } catch (err) {
      console.warn('The store could not be reached', err);
      return otherwise;
    }
  };
  return {
    on,
    owned: () => on && owned,
    unlocked: (lesson) => lessonUnlocked(lesson, { on, owned }),
    async load() {
      if (!on || !store) return;
      try {
        owned = normalizeEntitlement(await store.get(ENTITLEMENT_KEY)).owned;
      } catch (err) {
        console.error('The purchase could not be read on this device', err);
      }
    },
    async refresh() {
      if (!on || !adapter) return on && owned;
      const before = answered;
      const says = await asking(() => adapter.owned(), null);
      if ((says === true || says === false) && answered === before) await keep(says);
      return owned;
    },
    async buy(gate) {
      if (!on) return 'off';
      if (!adapter) return 'unavailable';
      if (!(await gate())) return 'refused';
      const result = await asking(() => adapter.buy(), ('failed'));
      if (result === 'bought') {
        answered += 1;
        await keep(true);
      }
      return ['bought', 'cancelled', 'pending'].includes(result) ? result : 'failed';
    },
    async restore(gate) {
      if (!on) return 'off';
      if (!adapter) return 'unavailable';
      if (!(await gate())) return 'refused';
      const says = await asking(() => adapter.restore(), null);
      if (says !== true && says !== false) return 'unavailable';
      answered += 1;
      await keep(says);
      return says ? 'restored' : 'none';
    },
    async price() {
      if (!on || !adapter) return null;
      const text = await asking(() => adapter.price(), null);
      return typeof text === 'string' && text.trim() !== '' ? text.trim() : null;
    },
  };
}

async function loadStoreIap() {
  const { createStoreIap } = await import('./store-iap.js');
  return createStoreIap(nativePlugins(), globalThis);
}

export async function startEntitlement(store, { on = purchasesOn(), loadAdapter = loadStoreIap } = {}) {
  if (!on) return createEntitlement({ on: false });
  let adapter = null;
  try {
    adapter = await loadAdapter();
  } catch (err) {
    console.error('The store cannot be reached from this app', err);
  }
  const entitlement = createEntitlement({ store, adapter, on: true });
  await entitlement.load();
  entitlement.refresh().catch((err) => console.warn('The store could not be asked about the purchase', err));
  return entitlement;
}

export const purchasesShown = (ctx) => (ctx?.entitlement ? ctx.entitlement.on === true : purchasesOn());

export const pointerUnlocked = (ctx) => !ctx?.entitlement || ctx.entitlement.unlocked(ctx.settings?.taughtUpTo);
