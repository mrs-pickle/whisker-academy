const DB_NAME = 'meadows-world';
const DB_VERSION = 1;
const KV = 'kv';
const BLOBS = 'blobs';



const nothingToFlush = () => Promise.resolve();

function makeStore(persistent, kv, blobs, flushNative = nothingToFlush) {
  return {
    persistent,
    get: (k) => kv.get(k),
    set: (k, v) => kv.put(k, v),
    setMany: (entries, { keep = false } = {}) => kv.putMany(entries, keep),
    keep: (entries) => { kv.keep?.(entries); },
    forget: () => { kv.forget?.(); },
    del: (k) => kv.del(k),
    keys: () => kv.keys(),
    getBlob: (id) => blobs.get(id),
    putBlob: async (id, blob) => {
      if (!(blob instanceof Blob)) throw new TypeError('putBlob needs a Blob');
      await blobs.put(id, blob);
    },
    delBlob: (id) => blobs.del(id),
    blobIds: () => blobs.keys(),
    flushNative,
  };
}

function memoryTable(copy) {
  const map = new Map();
  return {
    get: async (k) => (map.has(k) ? copy(map.get(k)) : undefined),
    put: async (k, v) => { map.set(k, copy(v)); },
    putMany: async (entries) => {
      const copies = entries.map(([k, v]) => [k, v === undefined ? undefined : copy(v)]);
      for (const [k, v] of copies) { if (v === undefined) map.delete(k); else map.set(k, v); }
    },
    del: async (k) => { map.delete(k); },
    keys: async () => [...map.keys()].sort(),
  };
}


function createConnection(factory, first) {
  let live = null;
  let opening = null;
  const watch = (db) => {
    live = db;
    db.onclose = () => { if (live === db) live = null; };
    return db;
  };
  const reopen = () => {
    opening ??= openDatabase(factory, { create: false }).then((db) => {
      opening = null;
      if (!db) throw new Error('The saved data could not be opened again');
      return watch(db);
    });
    return opening;
  };
  const lost = (err) => err?.name === 'InvalidStateError' || err?.name === 'AbortError' || (err?.name === 'UnknownError' && /connection/i.test(err.message));
  watch(first);
  return {
    use(work) {
      const db = live;
      if (!db) return reopen().then(work);
      return work(db).catch((err) => {
        if (live === db ? !lost(err) : live !== null) throw err;
        live = null;
        return reopen().then(work);
      });
    },
  };
}

const abortedError = () => new DOMException('IndexedDB transaction aborted', 'AbortError');

function idbTable(connection, storeName) {
  const run = (mode, start) => connection.use((db) => new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(storeName, mode);
      const request = start(tx.objectStore(storeName));
      let result;
      request.onsuccess = () => { result = request.result; };
      request.onerror = () => reject(request.error);
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error ?? request.error);
      tx.onabort = () => reject(tx.error ?? abortedError());
    } catch (err) {
      reject(err);
    }
  }));
  const putMany = (entries) => connection.use((db) => new Promise((resolve, reject) => {
    let tx;
    try {
      tx = db.transaction(storeName, 'readwrite');
    } catch (err) {
      reject(err);
      return;
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? abortedError());
    try {
      const objects = tx.objectStore(storeName);
      for (const [k, v] of entries) {
        if (v === undefined) objects.delete(k);
        else objects.put(v, k);
      }
    } catch (err) {
      try { tx.abort?.(); } catch { }
      reject(err);
      return;
    }
    try { tx.commit?.(); } catch { }
  }));
  return {
    get: (k) => run('readonly', (s) => s.get(k)),
    put: (k, v) => run('readwrite', (s) => s.put(v, k)).then(() => undefined),
    putMany,
    del: (k) => run('readwrite', (s) => s.delete(k)).then(() => undefined),
    keys: () => run('readonly', (s) => s.getAllKeys()).then((ks) => ks.map(String)),
  };
}

function keepingTable(kv) {
  const kept = new Map();
  let clock = 0;
  const landed = (keys, at) => { for (const k of keys) if ((kept.get(k)?.at ?? Infinity) <= at) kept.delete(k); };
  const keep = (entries) => {
    let copies;
    try { copies = structuredClone(entries); } catch { return; }
    clock += 1;
    for (const [k, value] of copies) if (k !== REV_KEY) kept.set(k, { value, at: clock });
  };
  const one = (k, write) => { const at = clock; return write().then(() => landed([k], at)); };
  return {
    get: async (k) => { const own = kept.get(k); return own ? structuredClone(own.value) : kv.get(k); },
    put: (k, v) => one(k, () => kv.put(k, v)),
    del: (k) => one(k, () => kv.del(k)),
    putMany: (entries, asked = false) => {
      const at = clock;
      let all = entries;
      if (kept.size > 0 && entries.some(([k]) => k === REV_KEY)) {
        const own = new Set(entries.map(([k]) => k));
        all = [...[...kept].filter(([k]) => !own.has(k)).map(([k, { value }]) => ([k, value])), ...entries];
      }
      return kv.putMany(all).then(() => landed(all.map(([k]) => k), at), (err) => {
        if (asked) keep(entries);
        throw err;
      });
    },
    keys: async () => {
      const keys = new Set(await kv.keys());
      for (const [k, { value }] of kept) { if (value === undefined) keys.delete(k); else keys.add(k); }
      return [...keys].sort();
    },
    keep,
    forget: () => kept.clear(),
  };
}

async function openConnection() {
  try {
    const factory = globalThis.indexedDB;
    const db = factory ? await openDatabase(factory) : null;
    return db && createConnection(factory, db);
  } catch {
    return null;
  }
}

function openDatabase(factory, { create = true } = {}) {
  return new Promise((resolve) => {
    try {
      const request = factory.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = (event) => {
        if (!create && event.oldVersion === 0) { request.transaction?.abort(); return; }
        const db = request.result;
        for (const name of [KV, BLOBS]) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function requestPersistence() {
  try {
    globalThis.navigator?.storage?.persist?.()?.catch?.(() => {});
  } catch { }
}



export const MIRROR_KV = 'kv.json';
export const MIRROR_KV_TMP = 'kv.tmp.json';
export const MIRROR_BLOBS = 'blobs';
export const MIRROR_COPIES = 'copies';
const MIRROR_FORMAT = 'meadows-world-mirror';
const GAME_KEYS = Object.freeze(['students', 'profile']);
const isCopyKey = (key) => key.startsWith('backup:');
const SAVE_VERSION_KEY = 'saveVersion';
const REV_KEY = 'rev';
const FLUSH_DELAY_MS = 500;
const FLUSH_MAX_WAIT_MS = 2000;
const TMP = '.tmp';
const B64 = '.b64';

export const blobFileName = (id) => [...id].map((c) => (c >= 'A' && c <= 'Z' ? `%${c.charCodeAt(0).toString(16).toUpperCase()}` : encodeURIComponent(c))).join('') + B64;

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function strictJson(key, value) {
  const original = this[key];
  if (original === undefined || original === null || typeof original === 'string' || typeof original === 'boolean') return value;
  if (typeof original === 'number' && Number.isFinite(original)) return value;
  if (Array.isArray(original) || isPlainObject(original)) return value;
  throw new TypeError(`unsupported value of type ${Object.prototype.toString.call(original)}`);
}

function mirrorText(key, value) {
  if (value === undefined) return undefined;
  try {
    return JSON.stringify(value, strictJson);
  } catch (err) {
    console.error(`kv "${key}" cannot go in the save on the device`, err);
    return null;
  }
}

function checksum(bytes) {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 1) { h ^= bytes[i]; h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

const copyFileName = (key, text) => `${blobFileName(key).slice(0, -B64.length)}.${text.length}-${checksum(new TextEncoder().encode(text))}.json`;

const blobStamp = (blob, bytes) => `${blob.type}|${bytes.length}|${checksum(bytes)}`;

function toBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function fromDataUrl(text) {
  const marker = text.indexOf(';base64,');
  if (!text.startsWith('data:') || marker < 0) return null;
  try {
    const binary = atob(text.slice(marker + ';base64,'.length));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const blob = new Blob([bytes], { type: text.slice('data:'.length, marker) });
    return { blob, stamp: blobStamp(blob, bytes) };
  } catch {
    return null;
  }
}

async function writeWhole(fs, tmp, path, data) {
  await fs.writeFile(tmp, data);
  try {
    await fs.rename(tmp, path);
  } catch {
    await fs.deleteFile(path);
    await fs.rename(tmp, path);
  }
}


function parseDoc(text) {
  if (text === undefined) return null;
  try {
    const doc = JSON.parse(text);
    if (!isPlainObject(doc) || doc.format !== MIRROR_FORMAT || !Number.isSafeInteger(doc.gen) || !isPlainObject(doc.entries)) return null;
    const strings = ( record) => (isPlainObject(record) ? Object.fromEntries(Object.entries(record).filter(([, v]) => typeof v === 'string')) : {});
    return { gen: doc.gen, entries: doc.entries, blobs: strings(doc.blobs), copies: strings(doc.copies) };
  } catch {
    return null;
  }
}

async function readDoc(fs) {
  const main = parseDoc(await fs.readFile(MIRROR_KV));
  const tmp = parseDoc(await fs.readFile(MIRROR_KV_TMP));
  if (tmp && (!main || tmp.gen > main.gen)) return { doc: tmp, fromTmp: true };
  return main ? { doc: main, fromTmp: false } : null;
}

async function readCopies(fs, doc) {
  const found = [];
  for (const [key, name] of Object.entries(doc.copies)) {
    try {
      const text = await fs.readFile(`${MIRROR_COPIES}/${name}`);
      if (text === undefined || copyFileName(key, text) !== name) throw new Error('missing or damaged');
      found.push([key, JSON.parse(text)]);
    } catch (err) {
      console.warn(`The device's copy of ${key} does not read; it is left out`, err);
    }
  }
  return found;
}

async function readBlobFiles(fs) {
  const found = new Map();
  for (const name of await fs.readdir(MIRROR_BLOBS)) {
    if (!name.endsWith(B64)) continue;
    let id;
    try { id = decodeURIComponent(name.slice(0, -B64.length)); } catch { continue; }
    const text = await fs.readFile(`${MIRROR_BLOBS}/${name}`);
    const read = text === undefined ? null : fromDataUrl(text);
    if (read) found.set(id, read);
    else console.warn(`The device's copy of ${id} does not read; it is left out`);
  }
  return found;
}

function createMirror(fs, blobTable, { texts, stamps, gen, delay, copyFiles }) {
  let dirty = false;
  let failure = null;
  const copies = new Map();
  const refused = new Set();
  let timer = null;
  let firstDirty = 0;
  let queue = Promise.resolve();
  const enqueue = (task) => {
    queue = queue.then(task).catch((err) => console.error('The save on the device could not be written', err));
    return queue;
  };

  const copyNames = () => {
    const names = {};
    for (const [key, text] of texts) {
      if (!isCopyKey(key)) continue;
      if (copies.get(key)?.text !== text) copies.set(key, { text, name: copyFileName(key, text) });
      names[key] = (copies.get(key)).name;
    }
    for (const key of copies.keys()) if (!Object.hasOwn(names, key)) copies.delete(key);
    return names;
  };
  const writeCopies = async () => {
    const names = copyNames();
    for (const [key, name] of Object.entries(names)) {
      if (copyFiles.has(name)) continue;
      const path = `${MIRROR_COPIES}/${name}`;
      try {
        if (refused.has(name)) throw new Error('refused before');
        await writeWhole(fs, path + TMP, path, (texts.get(key)));
        copyFiles.add(name);
      } catch (err) {
        if (!refused.has(name)) console.error(`The device's copy of ${key} could not be written`, err);
        refused.add(name);
        delete names[key];
      }
    }
    return names;
  };
  const tidyCopies = async (names) => {
    const named = new Set(Object.values(names));
    for (const name of [...copyFiles]) {
      if (named.has(name)) continue;
      try {
        await fs.deleteFile(`${MIRROR_COPIES}/${name}`);
        copyFiles.delete(name);
      } catch (err) { console.warn(`${name} could not be deleted; the next save tries again`, err); }
    }
  };

  const writeKv = async () => {
    if (!dirty) return;
    dirty = false;
    const copied = await writeCopies();
    const keys = [...texts.keys()].filter((k) => !isCopyKey(k)).sort();
    const next = gen + 1;
    const text = `{"format":${JSON.stringify(MIRROR_FORMAT)},"gen":${next},"saveVersion":${texts.get(SAVE_VERSION_KEY) ?? 'null'},`
      + `"entries":{${keys.map((k) => `${JSON.stringify(k)}:${texts.get(k)}`).join(',')}},`
      + `"copies":${JSON.stringify(copied)},`
      + `"blobs":${JSON.stringify(Object.fromEntries([...stamps].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))))}}`;
    try {
      await writeWhole(fs, MIRROR_KV_TMP, MIRROR_KV, text);
      gen = next;
      failure = null;
    } catch (err) {
      dirty = true;
      failure = err ?? new Error('not written');
      throw err;
    }
    await tidyCopies(copied);
  };

  const flush = () => {
    if (timer !== null) { clearTimeout(timer); timer = null; }
    return enqueue(writeKv);
  };

  const markDirty = () => {
    const now = Date.now();
    if (!dirty || timer === null) firstDirty = now;
    dirty = true;
    if (timer !== null) clearTimeout(timer);
    const wait = Math.max(0, Math.min(delay, firstDirty + Math.max(delay, FLUSH_MAX_WAIT_MS) - now));
    timer = setTimeout(() => { timer = null; flush(); }, wait);
    if (typeof timer === 'object') timer?.unref?.();
  };

  const setKv = (changes) => {
    let changed = false;
    for (const [k, text] of changes) {
      if (typeof text === 'string') {
        if (texts.get(k) !== text) { texts.set(k, text); changed = true; }
      } else if (texts.delete(k)) {
        changed = true;
      }
    }
    if (changed) markDirty();
  };

  const keepKv = (changes) => {
    const had = Number(texts.get(REV_KEY) ?? 0);
    setKv(changes.filter(([, text]) => text !== null).map(([k, text]) => (k === REV_KEY && Number(text) < had ? [k, String(had)] : [k, text])));
    flush();
  };

  const written = async () => {
    await flush();
    if (failure !== null) throw failure;
  };

  const syncBlob = (id, fileThere = false) => enqueue(async () => {
    const path = `${MIRROR_BLOBS}/${blobFileName(id)}`;
    const blob = await blobTable.get(id);
    if (blob === undefined) {
      if (!stamps.has(id) && !fileThere) return;
      await fs.deleteFile(path);
      if (stamps.delete(id)) markDirty();
      return;
    }
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const stamp = blobStamp(blob, bytes);
    if (stamps.get(id) === stamp) return;
    await writeWhole(fs, path + TMP, path, `data:${blob.type};base64,${toBase64(bytes)}`);
    stamps.set(id, stamp);
    markDirty();
  });

  return { setKv, keepKv, syncBlob, flush, written, markDirty, enqueue, copyNames, tidyCopies };
}

function mirroredKv(kv, mirror, filesOnly) {
  const textsOf = (entries) => entries.map(([k, v]) => [k, mirrorText(k, v)]);
  let filed = null;
  const filedNow = async (next) => {
    try {
      await mirror.written();
      filed = Promise.resolve(next);
    } catch (err) {
      await kv.putMany([[REV_KEY, await filed]]);
      throw err;
    }
  };
  return {
    get: (k) => kv.get(k),
    keys: () => kv.keys(),
    put: (k, v) => {
      const text = mirrorText(k, v);
      return kv.put(k, v).then(() => mirror.setKv([[k, text]]));
    },
    putMany: (entries, asked = false) => {
      const texts = textsOf(entries);
      if (asked && filesOnly) filed ??= kv.get(REV_KEY);
      return kv.putMany(entries, asked).then(() => {
        mirror.setKv(texts);
        return asked && filesOnly ? filedNow(entries.find(([k]) => k === REV_KEY)?.[1]) : undefined;
      }, (err) => {
        if (asked && err?.name !== 'DataCloneError') mirror.keepKv(texts);
        throw err;
      });
    },
    del: (k) => kv.del(k).then(() => mirror.setKv([[k, undefined]])),
    keep: (entries) => { kv.keep?.(entries); mirror.keepKv(textsOf(entries)); },
    forget: () => { kv.forget?.(); },
  };
}

function mirroredBlobs(blobs, mirror) {
  return {
    get: (id) => blobs.get(id),
    keys: () => blobs.keys(),
    put: (id, blob) => blobs.put(id, blob).then(() => { mirror.syncBlob(id); }),
    putMany: (entries) => blobs.putMany(entries).then(() => { for (const [id] of entries) mirror.syncBlob(id); }),
    del: (id) => blobs.del(id).then(() => { mirror.syncBlob(id); }),
  };
}

async function readAll(table) {
  const all = new Map();
  for (const k of await table.keys()) all.set(k, await table.get(k));
  return all;
}

function putAll(connection, kv, blobs, kvEntries, blobEntries) {
  if (!connection) return kv.putMany(kvEntries).then(() => blobs.putMany(blobEntries));
  return connection.use((db) => new Promise((resolve, reject) => {
    try {
      const tx = db.transaction([KV, BLOBS], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? abortedError());
      const kvStore = tx.objectStore(KV);
      const blobStore = tx.objectStore(BLOBS);
      for (const [k, v] of kvEntries) { if (v === undefined) kvStore.delete(k); else kvStore.put(v, k); }
      for (const [id, blob] of blobEntries) blobStore.put(blob, id);
      try { tx.commit?.(); } catch { }
    } catch (err) {
      reject(err);
    }
  }));
}

async function openMirrored(fs, delay) {
  const connection = await openConnection();
  if (connection) requestPersistence();
  let filesOnly = connection === null;
  let kv = connection ? keepingTable(idbTable(connection, KV)) : memoryTable(structuredClone);
  let blobs = connection ? idbTable(connection, BLOBS) : memoryTable((blob) => blob);
  const plain = () => makeStore(connection !== null, kv, blobs);

  let found;
  let names;
  let copyFiles;
  let saved;
  let files = new Map();
  try {
    await fs.mkdir(MIRROR_BLOBS);
    found = await readDoc(fs);
    names = await fs.readdir(MIRROR_BLOBS);
    await fs.mkdir(MIRROR_COPIES);
    copyFiles = new Set(await fs.readdir(MIRROR_COPIES));
    saved = await readAll(kv);
  } catch (err) {
    console.error('The save on the device could not be read; it is left as it is until the next opening', err);
    return plain();
  }

  const hasGame = ( has) => GAME_KEYS.some(has);
  const doc = found?.doc;
  const docGame = doc !== undefined && hasGame((k) => Object.hasOwn(doc.entries, k));
  const cleared = docGame && !hasGame((k) => saved.has(k));
  const docRev = doc?.entries[REV_KEY];
  const idbRev = saved.get(REV_KEY);
  const behind = docGame && !cleared && typeof docRev === 'number' && typeof idbRev === 'number' && docRev > idbRev;
  if (doc && (cleared || behind)) {
    const entries = [...Object.entries(doc.entries), ...await readCopies(fs, doc)];
    if (behind) for (const k of saved.keys()) if (!Object.hasOwn(doc.entries, k) && !Object.hasOwn(doc.copies, k)) entries.push([k, undefined]);
    try {
      files = await readBlobFiles(fs);
    } catch (err) {
      console.error('The save on the device could not be put back; it is left as it is until the next opening', err);
      return plain();
    }
    const back = [...files].map(([id, { blob }]) => ([id, blob]));
    try {
      await putAll(connection, kv, blobs, entries, back);
    } catch (err) {
      console.error("The save on the device could not be put back in the app's web storage; it is played from the files", err);
      const older = await readAll(blobs).catch(() => new Map());
      filesOnly = true;
      kv = memoryTable(structuredClone);
      blobs = memoryTable((blob) => blob);
      await kv.putMany([...saved, ...entries]);
      await blobs.putMany([...older, ...back]);
    }
    for (const [k, v] of entries) { if (v === undefined) saved.delete(k); else saved.set(k, v); }
    console.info(`Progress put back from the save on the device (${entries.length} entries, ${files.size} files)`);
  }

  const texts = new Map();
  for (const [k, v] of saved) {
    const text = mirrorText(k, v);
    if (typeof text === 'string') texts.set(k, text);
  }
  const fileIds = new Set();
  for (const name of names) {
    if (!name.endsWith(B64)) continue;
    try { fileIds.add(decodeURIComponent(name.slice(0, -B64.length))); } catch { }
  }
  const stamps = new Map(Object.entries(doc?.blobs ?? {}).filter(([id]) => fileIds.has(id)));
  for (const [id, { stamp }] of files) stamps.set(id, stamp);
  const mirror = createMirror(fs, blobs, { texts, stamps, gen: doc?.gen ?? 0, delay, copyFiles });

  const copied = mirror.copyNames();
  const same = doc !== undefined && !found?.fromTmp && texts.size === Object.keys(doc.entries).length + Object.keys(copied).length
    && [...texts].every(([k, text]) => (isCopyKey(k) ? doc.copies[k] === copied[k] && copyFiles.has(copied[k]) : Object.hasOwn(doc.entries, k) && JSON.stringify(doc.entries[k]) === text))
    && Object.keys(doc.copies).length === Object.keys(copied).length
    && stamps.size === Object.keys(doc.blobs).length && [...stamps].every(([id, stamp]) => doc.blobs[id] === stamp);
  if (!same) { mirror.markDirty(); mirror.flush(); }
  else mirror.enqueue(() => mirror.tidyCopies(copied));
  const storeIds = await blobs.keys().catch(() => ([]));
  for (const id of new Set([...storeIds, ...fileIds])) mirror.syncBlob(id, fileIds.has(id));
  for (const name of names) if (name.endsWith(TMP)) mirror.enqueue(() => fs.deleteFile(`${MIRROR_BLOBS}/${name}`));

  return makeStore(true, mirroredKv(kv, mirror, filesOnly), mirroredBlobs(blobs, mirror), () => mirror.flush());
}

export async function openStore({ backend = 'indexeddb', nativeFs = null, flushDelay = FLUSH_DELAY_MS } = {}) {
  if (backend === 'native' && nativeFs) return openMirrored(nativeFs, flushDelay);
  if (backend !== 'memory') {
    const connection = await openConnection();
    if (connection) {
      requestPersistence();
      return makeStore(true, keepingTable(idbTable(connection, KV)), idbTable(connection, BLOBS));
    }
  }
  return makeStore(false, memoryTable(structuredClone), memoryTable((blob) => blob));
}
