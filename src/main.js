import { openStore } from './core/storage.js';
import { createOneWindow, flagFailedSaves } from './core/one-window.js';
import { loadContent } from './content/load.js';
import { readSaved } from './profile/saved.js';
import { createStudentStore } from './profile/students.js';
import { runMigrations } from './profile/migrate.js';
import { saveOrKeep, switchStudent } from './profile/switch-student.js';
import { heroVariant } from './profile/hero.js';
import { withPointerLog } from './profile/profile.js';
import { todayFrom } from './core/dates.js';
import { createRng } from './core/rng.js';
import { createAudio, unlockOnGestures } from './core/audio.js';
import { createRouter, parseLaunch } from './core/router.js';
import { mountStage, applyComfort, isFreeScene } from './core/stage.js';
import { h } from './core/dom.js';
import { speakerButton, fullscreenButton } from './ui/components.js';
import { watchBack } from './ui/back.js';
import { createHome, homeParams, homeScene } from './ui/home.js';
import { createMute } from './ui/mute.js';
import { cachedParts } from './ui/page-parts.js';
import { takeReturn } from './core/update-return.js';
import { hideSplash, isNative, nativePlugins } from './core/platform.js';
import { watchLifecycle } from './core/lifecycle.js';
import { FLAVOUR } from './core/flavour.js';
import { startEntitlement } from './core/entitlement.js';
import { markFounder } from './core/founder.js';

const AUDIO_BASE = 'assets/audio/';
const AUDIO_MANIFEST = 'assets/audio/manifest.json';
const WINDOWS_CHANNEL = 'meadows-world';
const ELSEWHERE = 'elsewhere';
const BOOT_ERROR = Object.freeze({
  family: 'The castle is still waking up. Close this window and open the game again.',
  app: 'The castle is still waking up. Close the app and open it again.',
});


async function readJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

async function loadManifest() {
  try {
    const manifest = await readJson(AUDIO_MANIFEST);
    if (isPlainObject(manifest)) return manifest;
    console.error(`${AUDIO_MANIFEST} is not a list of clips; playing without sound.`);
  } catch (err) {
    if (err instanceof SyntaxError) console.error(`${AUDIO_MANIFEST} is not valid JSON; playing without sound.`, err);
  }
  return {};
}

const stateEntries = (ctx) => [
  ['settings', ctx.settings],
  ['profile', ctx.profile],
  ['states', Object.fromEntries(ctx.states)],
  ['today', ctx.today ?? undefined],
  ...(Array.isArray(ctx.pages) ? ([['pages', ctx.pages]]) : []),
];

async function finishCutOff(game) {
  if (!isPlainObject(game.today)) return;
  try {
    const { finishCutOffDay } = await import('./scenes/session.js');
    await finishCutOffDay(game);
  } catch (err) {
    console.error('A day cut off in its last clip could not be finished', err);
  }
}

async function loadNativeFs() {
  try {
    const { createNativeFs } = await import('./core/native-fs.js');
    return createNativeFs(nativePlugins()?.Filesystem);
  } catch (err) {
    console.error("The device's files cannot be reached; progress is kept in the app's web storage only", err);
    return null;
  }
}

async function clearSharedFiles() {
  try {
    const { clearShared } = await import('./core/native-io.js');
    await clearShared(nativePlugins());
  } catch (err) {
    console.warn('Files shared before could not be cleared from the cache', err);
  }
}

async function boot() {
  const native = isNative();
  if (native) clearSharedFiles().catch(() => {});
  const launch = parseLaunch(location.search, location.hostname, { native });
  const root = document.getElementById('stage');
  if (!root) throw new Error('index.html has no #stage element');
  const stage = mountStage(root);
  const sceneLayer = h('div', { class: 'scene-layer' });

  const nativeFs = native ? await loadNativeFs() : null;
  const store = createStudentStore(await openStore({ backend: launch.store, nativeFs }), { day: () => todayFrom(launch.dayOffset) });
  let ctx;
  let catchUp = null;
  const catchUpNow = () => {
    if (!catchUp) return false;
    try { catchUp(); } catch (err) { console.error('Progress could not be gathered', err); }
    return true;
  };
  let away = false;
  const standAside = () => {
    if (away || !ctx) return;
    away = true;
    ctx.audio.stop();
    ctx.router.go(ELSEWHERE).catch((err) => console.error('The game could not stop here', err));
  };
  const windows = createOneWindow({
    store,
    channel: store.persistent && typeof BroadcastChannel === 'function' ? new BroadcastChannel(WINDOWS_CHANNEL) : null,
    entries: () => (ctx ? stateEntries(ctx) : []),
    beforeStandDown: async () => { catchUpNow(); },
    onStop: () => standAside(),
  });
  const starting = windows.start();
  const content = await loadContent(readJson);
  if (content.missing.length) console.warn('Content files not found:', content.missing.join(', '));
  const audio = createAudio({
    manifest: await loadManifest(),
    base: AUDIO_BASE,
    store,
    onMissing: (id) => console.debug(`No audio for ${id}`),
    variant: () => heroVariant(ctx?.profile),
    muted: () => ctx?.settings?.muted === true,
  });
  const playing = await starting;
  if (playing) await runMigrations(store.base, { day: () => todayFrom(launch.dayOffset) });
  if (playing) markFounder(store.base).catch(() => {});
  await store.reload();
  await audio.reloadOverrides();
  const { settings, profile, states, today } = await readSaved(store);
  const entitlement = await startEntitlement(store.base);

  let replay = null;
  let replayGap;
  const speaker = speakerButton({ onReplay: () => { if (replay) mute.replay(() => { if (replay) audio.playSeq(replay, replayGap); }); } });
  const setReplay = (ids, gap) => {
    replay = ids && ids.length ? [...ids] : null;
    replayGap = gap;
    speaker.hidden = replay === null;
  };
  setReplay(null);
  applyComfort(stage.el, settings);
  const home = createHome({ audio, open: async () => {
    if (away) return;
    const to = homeScene(game.profile, store.registered());
    await game.router.goNow(to, to === 'hub' ? homeParams(game.router.current()) : {});
  } });
  const mute = createMute({ audio, game: () => ctx });
  stage.el.append(sceneLayer, h('div', { class: 'chrome' }, speaker, mute.button, home.button, native ? null : fullscreenButton()));

  const game = ({
    store,
    entitlement,
    content,
    settings,
    profile,
    states,
    today,
    pages: null,
    audio,
    readParts: cachedParts(),
    router: (null),
    get day() { return todayFrom(launch.dayOffset); },
    rng: createRng(Date.now()),
    saveFailed: false,
    async save(extra) {
      applyComfort(stage.el, game.settings);
      game.profile = withPointerLog(game.profile, game.settings.taughtUpTo, game.day);
      const pages = game.pages;
      const saved = await windows.save(extra);
      if (saved && game.pages === pages) game.pages = null;
      return saved;
    },
    onLeave(gather) {
      catchUp = gather;
      return () => { if (catchUp === gather) catchUp = null; };
    },
    holdSaves: (run) => windows.hold(run),
    onHome: home.ask,
    async playHere() {
      await windows.hold(async () => {
        await windows.takeOver();
        await runMigrations(store.base, { day: () => todayFrom(launch.dayOffset) });
        const next = await store.prepare();
        const saved = await readSaved(store.base, next.student);
        next.apply();
        Object.assign(game, saved, { pages: null });
      });
      await audio.reloadOverrides();
      applyComfort(stage.el, game.settings);
      away = false;
      await game.router.go(launch.scene && launch.scene !== ELSEWHERE ? launch.scene : 'start', launch.params);
    },
    async useStudent(id) {
      await switchTo(() => store.use(id));
      await saveOrKeep(game);
    },
    async newStudent() {
      await switchTo(() => { store.startNew(); });
    },
    say(lineId) {
      const id = `v.${lineId}`;
      setReplay([id]);
      return audio.play(id);
    },
    setReplay,
    setFree(on, kind) { stage.setFree(on === true, kind); },
  });
  ctx = game;
  const switchTo = async (change) => {
    await switchStudent(game, change);
    applyComfort(stage.el, game.settings);
  };
  game.save = flagFailedSaves(game, game.save);
  const saveHidden = flagFailedSaves(game, () => windows.hide());
  const markStudent = () => {
    if (store.registered()) sceneLayer.setAttribute('data-student', store.student);
    else sceneLayer.removeAttribute('data-student');
  };
  game.router = createRouter(sceneLayer, game, { onNavigate: (name) => { audio.stop(); setReplay(null); stage.setFree(isFreeScene(name)); home.arrived(name); mute.arrived(name); markStudent(); } });

  unlockOnGestures(window, audio);
  const onHidden = [];
  const onVisible = [];
  const runHooks = (hooks, done) => {
    for (const hook of hooks) {
      try { hook(done); } catch (err) { console.error('A lifecycle step failed', err); }
    }
  };
  if (nativeFs) onHidden.push((done) => { done.then(() => store.base.flushNative()).catch((err) => console.error('The save on the device could not be written', err)); });
  if (native) {
    onHidden.push(() => { audio.stop(); audio.suspend().catch(() => {}); });
    onVisible.push(() => { audio.resume().catch(() => {}); });
  }
  const lifecycle = watchLifecycle({ doc: document, app: native ? nativePlugins()?.App ?? null : null });
  if (native) watchBack(nativePlugins()?.App, document);
  lifecycle.on('hidden', () => {
    const saved = catchUpNow() ? saveHidden().catch((err) => console.error('Progress could not be saved', err)) : Promise.resolve();
    runHooks(onHidden, saved);
  });
  lifecycle.on('visible', () => {
    const checked = windows.check().catch((err) => console.error('The saved progress could not be read', err));
    runHooks(onVisible, checked);
  });
  window.addEventListener('pagehide', () => {
    if (document.visibilityState === 'visible' && catchUpNow()) windows.flush().catch((err) => console.error('Progress could not be saved', err));
  });
  document.fonts?.load('400 28px Andika').catch(() => {});
  document.fonts?.load('700 28px Andika').catch(() => {});
  if (launch.scene) Object.assign(window, { meadowsWorld: game });

  const afterUpdate = () => {
    try { return takeReturn(globalThis.sessionStorage, { student: store.student, registered: store.registered(), now: Date.now() }); } catch { return null; }
  };

  if (playing && windows.playing()) {
    await finishCutOff(game);
    if (!away) await game.router.go(launch.scene ?? afterUpdate() ?? 'start', launch.params);
  } else {
    away = true;
    await game.router.go(ELSEWHERE);
  }
}

boot().catch((err) => {
  console.error("Whisker Academy could not start.", err);
  document.body.append(h('p', { class: 'boot-error' }, BOOT_ERROR[FLAVOUR] ?? BOOT_ERROR.family));
}).finally(() => {
  if (isNative()) hideSplash(nativePlugins());
}).finally(() => { window.dispatchEvent(new Event('game-settled')); });
