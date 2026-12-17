import { h } from '../../core/dom.js';
import { FLAVOUR } from '../../core/flavour.js';
import { createLock } from '../../core/lock.js';
import { exportBackup } from '../../profile/backup.js';
import { childWords } from '../../ui/child-words.js';
import { PRE_STUDENTS_BACKUP_KEY } from '../../profile/migrate.js';
import { createStudentStore } from '../../profile/students.js';
import { dayNumber } from '../../core/dates.js';
import { askGrownUp, cornerFrame, refreshHeader as refreshCornerHeader } from './gate.js';
import { noteBackup } from './summary.js';
import { removeStudentSection } from './remove-student.js';
import { applyRestore, isoDay, readSafetyCopy, restoreControls } from './restore.js';
import { closeAdultGate } from '../../ui/adult-gate.js';

const MS_PER_DAY = 86400000;

const isoDate = (day) => new Date(day * MS_PER_DAY).toISOString().slice(0, 10);

export const backupFileName = (day) => `whisker-academy-backup-${isoDate(day)}.json`;

export const deviceBackupFileName = (day) => `whisker-academy-device-backup-${isoDate(day)}.json`;

export const PRE_STUDENTS_FILE_NAME = 'whisker-academy-backup-before-students.json';

export function backupIntro(flavour = FLAVOUR) {
  return flavour === 'app'
    ? [
      "Your child's progress is kept on this phone or tablet. Save a backup file now and then, and before moving to a new device: restore it there from this screen.",
      "The device's own backup (iCloud or Google) may keep a copy of the game too, but it comes back only when a whole device is restored or the app is reinstalled, and not on demand. The backup file you save here is the copy to trust.",
    ]
    : ["Your child's progress is kept on this device. Save a backup file now and then, and before moving to another computer or device: restore it there from this screen."];
}

export const RESTORE_HELP = "Pick a backup file from this game. It is checked first, and a bad file changes nothing. You see the names, lessons and date before anything is replaced. A copy of what is here is kept, so you can put it back. The file's PIN comes back too, unless another student stays on this device.";

export const RESTORE_WHERE = "A whole-device file replaces every student on this device. One student's file can replace a student, or be added as a new one.";

export const SAVED_LINE = 'Saved to your Downloads. Keep it somewhere safe.';

export const PUT_BACK = 'The progress from before the last restore is back. What was here a moment ago is kept in its place, so you can switch back the same way.';

export function downloadText(el, urls, text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  urls.push(url);
  const link = h('a', { href: url, download: name, hidden: true });
  el.append(link);
  link.click();
  link.remove();
}

export function mount(el, ctx, params = {}) {
  const body = cornerFrame(el, ctx, params, 'backup');
  if (!body) return () => {};
  const cw = childWords(ctx);
  const lock = createLock();
  const urls = [];
  const base = ctx.store.base ?? null;
  const students = typeof ctx.store.students === 'function' ? ctx.store.students() : [];
  const name = typeof ctx.profile?.princessName === 'string' ? ctx.profile.princessName.trim() : '';

  const exportMessage = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const deviceMessage = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });

  const saveFile = (make, file, message, done) => lock.run(async () => {
    let text;
    try {
      await ctx.save();
      text = await make();
    } catch (err) {
      console.error('The backup could not be made', err);
      message.textContent = `The backup couldn't be made: ${err instanceof Error ? err.message : err}`;
      return;
    }
    downloadText(el, urls, text, file);
    message.textContent = done;
    await noteBackup(ctx, Number.isFinite(ctx.day) ? ctx.day : dayNumber(new Date()));
  });
  const saved = isoDay(ctx.day);
  const save = () => saveFile(() => exportBackup(ctx.store, { saved }), backupFileName(ctx.day), exportMessage, SAVED_LINE);
  const saveDevice = () => saveFile(() => exportBackup( (base), { saved }), deviceBackupFileName(ctx.day), deviceMessage, SAVED_LINE);

  const saveButton = h('button', { type: 'button', class: 'gu-button gu-primary gu-big gu-save-backup', onClick: () => onSave() }, 'Save a backup');
  const restoring = restoreControls(ctx, { label: 'Restore from a backup', onRestored: () => { refreshHeader(); drawUndo(); },
    onOpen: (open) => { saveButton.classList.toggle('gu-primary', !open); } });
  const refreshHeader = () => refreshCornerHeader(el, ctx);
  const removing = base && students.length > 1 ? removeStudentSection(ctx, {
    backup: async ( id) => {
      await ctx.save();
      const file = backupFileName(ctx.day);
      downloadText(el, urls, await exportBackup(studentView(ctx, id), { saved }), file);
      return file;
    },
  }) : null;

  const older = h('section', { class: 'gu-setting', 'data-setting': 'pre-students', hidden: true });
  if (base) {
    base.get(PRE_STUDENTS_BACKUP_KEY).then(( text) => {
      if (typeof text !== 'string') return;
      const message = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
      older.append(
        h('h2', { class: 'gu-setting-label' }, 'The backup made before students'),
        h('p', { class: 'gu-help' }, "When this version first opened, it kept a copy of the progress as it was, before a second student could be added. Nothing was lost; this copy is only in case. Save it as a file to keep it."),
        h('button', { type: 'button', class: 'gu-button', onClick: () => {
          lock.run(async () => {
            downloadText(el, urls, text, PRE_STUDENTS_FILE_NAME);
            message.textContent = `Backup file made: ${PRE_STUDENTS_FILE_NAME}.`;
          }).catch((err) => console.error(err));
        } }, 'Save the backup made before students'),
        message);
      older.hidden = false;
    }).catch(( err) => console.error('The backup made before students could not be read', err));
  }

  const undo = h('section', { class: 'gu-setting', 'data-setting': 'undo-restore', hidden: true });
  const message = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  function drawUndo() {
    readSafetyCopy(ctx).then((copy) => {
    if (!copy) { undo.hidden = true; return; }
    const ask = h('div', { class: 'gu-confirm gu-undo-confirm', hidden: true },
      h('p', {}, childWords(ctx, { always: true })("Put back the progress from before the last restore? It replaces your child's progress, the settings (including the grown-up PIN) and the recordings here with the ones in the copy. What is here now is kept in its place.")),
      h('div', { class: 'gu-row gu-wrap' },
        h('button', { type: 'button', class: 'gu-button gu-primary', onClick: () => {
          lock.run(async () => {
            if (!(await askGrownUp(ctx))) { message.textContent = 'Nothing was changed.'; return; }
            ask.hidden = true;
            const fresh = await readSafetyCopy(ctx);
            if (!fresh) { message.textContent = 'The copy is no longer here, so nothing was changed.'; return; }
            const result = await applyRestore(ctx, fresh.target, fresh.text);
            message.textContent = result.ok ? cw(PUT_BACK) : result.reason;
            if (result.ok) { refreshHeader(); drawUndo(); }
          }).catch((err) => {
            console.error('The safety copy could not be put back', err);
            message.textContent = "The copy couldn't be put back here.";
          });
        } }, 'Yes, put it back'),
        h('button', { type: 'button', class: 'gu-button', onClick: () => { ask.hidden = true; } }, 'Cancel')));
    undo.replaceChildren(
      h('h2', { class: 'gu-setting-label' }, 'Put back the progress from before the last restore'),
      h('p', { class: 'gu-help' }, 'Before the last restore, a copy of what was here was kept on this device. It holds:'),
      h('ul', { class: 'gu-help' }, copy.lines.map((line) => h('li', {}, line))),
      h('button', { type: 'button', class: 'gu-button', onClick: () => { ask.hidden = false; } }, 'Put back the progress from before the last restore'),
      ask);
    undo.hidden = false;
    }).catch(( err) => console.error('The safety copy could not be read', err));
  }
  drawUndo();

  const saveMain = base ? saveDevice : save;
  const mainMessage = base ? deviceMessage : exportMessage;
  const who = name || cw('your child');
  function onSave() { saveMain().catch((err) => console.error(err)); }
  body.append(...[
    h('section', { class: 'gu-setting gu-backup-main', 'data-setting': 'save' },
      saveButton,
      h('p', { class: 'gu-help' }, 'Keep the file somewhere safe, like email or a cloud drive.'),
      mainMessage),
    h('section', { class: 'gu-setting', 'data-setting': 'restore' },
      restoring.nodes[0],
      h('p', { class: 'gu-help' }, "Replaces progress on this device with the file's. We keep a copy first."),
      ...restoring.nodes.slice(1)),
    undo,
    message,
    h('details', { class: 'gu-fold', 'data-fold': 'more-backup' },
      h('summary', {}, 'More backup choices'),
      base ? h('section', { class: 'gu-setting', 'data-setting': 'student-backup' },
        h('button', { type: 'button', class: 'gu-button gu-save-one', onClick: () => { save().catch((err) => console.error(err)); } }, `Save just ${who}`),
        h('p', { class: 'gu-help' }, cw('For moving your child to another device.')),
        exportMessage) : null,
      older,
      removing),
    h('details', { class: 'gu-fold', 'data-fold': 'restore-help' },
      h('summary', {}, 'What happens when I restore?'),
      h('p', { class: 'gu-help' }, RESTORE_HELP),
      h('p', { class: 'gu-help' }, RESTORE_WHERE),
      ...backupIntro(ctx.flavour ?? FLAVOUR).slice(1).map((line) => h('p', { class: 'gu-help' }, cw(line)))),
  ].filter((node) => node !== null));
  return () => { for (const url of urls) URL.revokeObjectURL(url); closeAdultGate(); };
}

function studentView(ctx, id) {
  return ctx.store.student === id ? ctx.store : createStudentStore(ctx.store.base, { students: ctx.store.students(), current: id });
}
