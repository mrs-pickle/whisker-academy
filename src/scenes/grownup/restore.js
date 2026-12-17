import { h } from '../../core/dom.js';
import { createLock } from '../../core/lock.js';
import { checkBackup, exportBackup, importBackup, previewBackup } from '../../profile/backup.js';
import { childWords } from '../../ui/child-words.js';
import { readSaved } from '../../profile/saved.js';
import { MAX_STUDENTS, SAFETY_COPY_KEY } from '../../profile/students.js';
import { switchStudent } from '../../profile/switch-student.js';
import { askGrownUp } from './gate.js';

const MS_PER_DAY = 86400000;

export { SAFETY_COPY_KEY };

export const isoDay = (day) => new Date(day * MS_PER_DAY).toISOString().slice(0, 10);

const dateWords = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export function previewLines({ saved, students }) {
  const lines = students.map((x) => `${x.name || 'A student with no name yet'}: ${x.lesson === null ? 'no lesson set' : `Lesson ${x.lesson}`}, ${
    x.lastPlayed === null ? 'no sessions yet' : `last played ${dateWords(x.lastPlayed * MS_PER_DAY)}`}.`);
  lines.push(saved ? `Backup saved ${dateWords(Date.parse(`${saved}T00:00:00Z`))}.` : "Saved by an older version of the game, which didn't record the day.");
  return lines;
}

export const EMPTY_BACKUP = "This backup has no progress in it; restoring it removes your child's progress here.";

export const restoreQuestion = (name, { hasProgress = true } = {}, cw = ( text) => text) => (hasProgress
  ? `Restore "${name}"? ${cw("It replaces your child's progress, the settings (including the grown-up PIN) and the recordings here with the ones in the file.")}`
  : `Restore "${name}"? ${cw(EMPTY_BACKUP)} It also replaces the settings (including the grown-up PIN) and the recordings here with the ones in the file.`);

export const RESTORED_MESSAGE = "Backup restored. Your child's progress, the settings and the recordings are back. The grown-up PIN is now the one from the backup, so use that PIN from now on.";

export const NO_PIN_MESSAGE = "That backup was made before setup was finished, so it can't be used to start here. Answer the setup questions instead.";

export const DEVICE_RESTORED = 'Backup restored. Every student on this device, the settings and the recordings are the ones from the file. The grown-up PIN is now the one from the backup, so use that PIN from now on.';

export const RESTORED_KEPT_PIN = "Backup restored. Your child's progress and the recordings from the file are back. The grown-up PIN stays the one you use now.";

export const deviceQuestion = (name, students) => `Restore "${name}"? It holds everything from a device (${students === 1 ? 'one student' : `${students} students`}). It replaces every student on this device, the settings (including the grown-up PIN) and the recordings with the ones in the file.`;


export async function restoreTargets(ctx, { kind, hasProgress }) {
  if (kind === 'device') return [{ how: 'device', id: null, label: 'Restore everything on this device', keepPin: false }];
  const store = ctx.store;
  if (typeof store?.students !== 'function') return [{ how: 'replace', id: null, label: 'Restore this backup', keepPin: false }];
  const list = store.students();
  if (!store.registered()) return [{ how: 'replace', id: null, label: 'Restore this backup', keepPin: list.length > 0 }];
  const targets = [];
  if (list.length < MAX_STUDENTS && hasProgress) targets.push({ how: 'add', id: null, label: 'Add it as a new student', keepPin: true });
  for (const { id } of list) {
    const name = (await readSaved(store.base, id)).profile.princessName.trim();
    targets.push({ how: 'replace', id, name, label: name ? `Replace ${name}'s progress with it` : 'Replace this student\'s progress with it', keepPin: list.length > 1 });
  }
  return targets;
}

export async function restoreInto(ctx, target, text) {
  if (target.how === 'device') return importBackup(ctx.store.base ?? ctx.store, text);
  if (target.how === 'add') {
    const back = ctx.store.student;
    await switchStudent(ctx, () => { ctx.store.startNew(); });
    const result = await importBackup(ctx.store, text, { keepPin: true });
    if (result.ok && ctx.store.registered()) return result;
    await switchStudent(ctx, () => ctx.store.use(back));
    return result.ok ? { ok: false, reason: 'That backup has no progress in it, so no student was added.' } : result;
  }
  if (target.id !== null && target.id !== ctx.store.student) await switchStudent(ctx, () => ctx.store.use(target.id));
  return importBackup(ctx.store, text, { keepPin: target.keepPin });
}

export async function keepSafetyCopy(ctx) {
  const where = ctx.store.base ?? ctx.store;
  const saved = isoDay(Number.isFinite(ctx.day) ? ctx.day : Math.floor(Date.now() / MS_PER_DAY));
  const text = await exportBackup(where, { saved });
  const checked = checkBackup(text);
  if (!checked.ok || !checked.hasProgress) {
    await where.del(SAFETY_COPY_KEY);
    return false;
  }
  await where.set(SAFETY_COPY_KEY, { saved, text });
  return true;
}

export async function readSafetyCopy(ctx) {
  const value = await (ctx.store.base ?? ctx.store).get(SAFETY_COPY_KEY);
  const text = value !== null && typeof value === 'object' ? value.text : undefined;
  const checked = checkBackup(text);
  const preview = previewBackup(text);
  if (!checked.ok || !preview) return null;
  const target = checked.kind === 'device'
    ? { how: 'device', id: null, label: 'Put it back', keepPin: false }
    : { how: 'replace', id: null, label: 'Put it back', keepPin: false };
  return { text: (text), lines: previewLines(preview), target };
}

export async function applyRestore(ctx, target, text, { safety = true } = {}) {
  let kept = false;
  if (safety) {
    try {
      kept = await keepSafetyCopy(ctx);
    } catch (err) {
      console.error('The safety copy could not be made', err);
      return { ok: false, reason: "A safety copy of the progress here couldn't be made, so nothing was changed." };
    }
  }
  const result = await restoreInto(ctx, target, text);
  if (!result.ok) return result;
  if (target.how === 'device') await ctx.store.reload?.();
  const saved = await readSaved(ctx.store);
  ctx.settings = saved.settings;
  ctx.profile = saved.profile;
  ctx.states = saved.states;
  ctx.today = saved.today;
  ctx.pages = null;
  await ctx.audio.reloadOverrides();
  await ctx.save();
  return { ok: true, kept };
}

export const SAFETY_FIRST = "We keep a copy of what's here now first, so you can undo this.";

export function fileLine(student, saved, { hasProgress = true } = {}) {
  const who = student.name || 'a student with no name yet';
  const where = student.lesson === null ? '' : ` at Lesson ${student.lesson}`;
  const when = saved ? ` (saved ${dateWords(Date.parse(`${saved}T00:00:00Z`))})` : '';
  return `This backup has ${who}${where}${when}.${hasProgress ? '' : ' It has no progress yet.'}`;
}

export function sameStudentFirst(targets, name) {
  const want = name.trim().toLowerCase();
  const i = want === '' ? -1 : targets.findIndex((t) => t.how === 'replace' && (t.name ?? '').toLowerCase() === want);
  return i <= 0 ? targets : [targets[i], ...targets.slice(0, i), ...targets.slice(i + 1)];
}

export const SAFETY_KEPT = 'The progress from before the restore is kept on this device: "Put back the progress from before the last restore" on Backup brings it back.';

export function restoreControls(ctx, { needsPin = false, onRestored, onOpen, label = 'Choose a backup file' } = {}) {
  const cw = childWords(ctx, { always: true });
  const lock = createLock();
  const message = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const confirmBox = h('div', { class: 'gu-confirm', hidden: true });
  let picked = null;

  const input = (h('input', { type: 'file', class: 'gu-file', hidden: true,
    onChange: () => { pick(input.files?.[0] ?? null).catch((err) => console.error('The backup file could not be checked', err)); } }));

  const pick = (file) => lock.run(async () => {
    input.value = '';
    picked = null;
    close();
    message.textContent = '';
    if (!file) return;
    let text;
    try {
      text = await file.text();
    } catch (err) {
      console.error('The backup file could not be read', err);
      message.textContent = "That file couldn't be read, so nothing was changed.";
      return;
    }
    const checked = checkBackup(text);
    if (!checked.ok) { message.textContent = checked.reason; return; }
    if (needsPin && !checked.hasPin) { message.textContent = NO_PIN_MESSAGE; return; }
    picked = { name: file.name, text };
    const preview = previewBackup(text);
    const one = checked.kind !== 'device' && preview?.students.length === 1 ? preview.students[0] : null;
    const targets = sameStudentFirst(await restoreTargets(ctx, checked), one?.name ?? '');
    const choosing = checked.kind !== 'device' && (targets.length > 1 || targets[0].keepPin);
    const question = checked.kind === 'device' ? deviceQuestion(file.name, checked.students)
      : choosing ? null : restoreQuestion(file.name, checked, cw);
    confirmBox.replaceChildren(...[
      h('div', { class: 'gu-restore-preview' }, one && preview
        ? h('p', {}, fileLine(one, preview.saved, checked))
        : [h('p', { class: 'gu-label' }, 'In this backup:'),
          h('ul', {}, (preview ? previewLines(preview) : []).map((line) => h('li', {}, line)))]),
      question ? h('p', {}, question) : null,
      needsPin ? null : h('p', { class: 'gu-hint' }, SAFETY_FIRST),
      h('div', { class: 'gu-row gu-wrap' },
        targets.map((target, i) => h('button', { type: 'button', class: ['gu-button', i === 0 && 'gu-primary'], 'data-restore': target.how,
          onClick: () => { restore(target); } }, target.label)),
        h('button', { type: 'button', class: 'gu-button', onClick: () => { picked = null; close(); } }, 'Cancel')),
    ].filter((node) => node !== null));
    confirmBox.hidden = false;
    onOpen?.(true);
    confirmBox.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  });

  const restore = (target) => lock.run(async () => {
    const file = picked;
    if (!file) return;
    if (!(await askGrownUp(ctx))) { message.textContent = 'Nothing was restored.'; return; }
    picked = null;
    close();
    const result = await applyRestore(ctx, target, file.text, { safety: !needsPin });
    if (!result.ok) { message.textContent = result.reason; return; }
    const done = target.how === 'device' ? DEVICE_RESTORED : target.keepPin ? cw(RESTORED_KEPT_PIN) : cw(RESTORED_MESSAGE);
    message.textContent = result.kept ? `${done} ${SAFETY_KEPT}` : done;
    onRestored?.();
  }).catch((err) => {
    console.error('The backup could not be restored', err);
    message.textContent = "The backup couldn't be restored here.";
  });

  function close() {
    const was = !confirmBox.hidden;
    confirmBox.hidden = true;
    if (was) onOpen?.(false);
  }
  const choose = h('button', { type: 'button', class: 'gu-button gu-restore-choose', onClick: () => input.click() }, label);
  return { nodes: [choose, input, confirmBox, message], message };
}
