import { readSaved } from './saved.js';
import { DEVICE_SETTINGS, clearLeftovers } from './students.js';

function goBack(store, id, wasRegistered) {
  if (store.student === id) return;
  if (wasRegistered) store.use(id);
  else store.startNew();
}

export async function saveOrKeep(game) {
  try {
    await game.save();
  } catch (err) {
    if ( (err)?.name === 'DataCloneError') throw err;
    console.error('Progress could not be saved', err);
  }
}

export async function switchStudent(game, change) {
  if (game.dayEnding) await game.dayEnding;
  const store = game.store;
  const before = store.student;
  const wasRegistered = store.registered();
  const settings = game.settings;
  change();
  const next = store.student;
  const onList = store.registered();
  goBack(store, before, wasRegistered);
  const save = game.save;
  if (wasRegistered) await saveOrKeep(game);
  if (next !== before || !onList) {
    let saved;
    let asked = false;
    game.save = ( ...args) => { asked = true; return save.apply(game, args); };
    try {
      if (!onList) await clearLeftovers(store, next);
      for (;;) {
        saved = await readSaved(store.base, next);
        if (!asked) break;
        asked = false;
        if (wasRegistered) await saveOrKeep({ save: () => save.call(game) });
      }
    } finally {
      game.save = save;
    }
    for (const key of DEVICE_SETTINGS) if (game.settings[key] !== settings[key]) saved.settings = { ...saved.settings, [key]: game.settings[key] };
    change();
    Object.assign(game, saved, { pages: null });
  }
  Object.assign(game, { setupDraft: null, giftWaits: false });
  await game.audio.reloadOverrides();
}
