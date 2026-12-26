import { exportBackup } from './backup.js';
import { CURRENT_KEY, FIRST_STUDENT, PRE_STUDENTS_BACKUP_KEY, SAVE_VERSION_KEY, STUDENTS_KEY, isDeviceKey, splitSettings, studentPrefix } from './students.js';


export { FIRST_STUDENT, PRE_STUDENTS_BACKUP_KEY, SAVE_VERSION_KEY };
export const SAVE_VERSION = 2;
const PREFIXED = /^s:s[1-9][0-9]{0,3}:/;

async function removeMovedBlobs(base) {
  const ids = await base.blobIds();
  const prefix = studentPrefix(FIRST_STUDENT);
  let removed = 0;
  for (const id of ids) {
    if (PREFIXED.test(id) || !ids.includes(prefix + id)) continue;
    await base.delBlob(id);
    removed += 1;
  }
  return removed;
}

export async function migrateToStudents(base, { day = () => null, extra = [] } = {}) {
  if (await base.get(STUDENTS_KEY) !== undefined) {
    await removeMovedBlobs(base);
    return 'already';
  }
  if (await base.get('profile') === undefined) return 'nothing';

  try {
    await base.set(PRE_STUDENTS_BACKUP_KEY, await exportBackup(base));
  } catch (err) {
    console.error('The automatic backup before students could not be made; moving the progress anyway', err);
  }

  const prefix = studentPrefix(FIRST_STUDENT);
  for (const id of await base.blobIds()) {
    if (PREFIXED.test(id)) continue;
    const blob = await base.getBlob(id);
    if (blob !== undefined) await base.putBlob(prefix + id, blob);
  }

  const entries = [];
  for (const key of await base.keys()) {
    if (isDeviceKey(key) || PREFIXED.test(key)) continue;
    const value = await base.get(key);
    if (value === undefined) continue;
    if (key === 'settings') {
      const { device, student } = splitSettings(value);
      entries.push(['settings', device], [prefix + 'settings', student]);
      continue;
    }
    entries.push([prefix + key, value], [key, undefined]);
  }
  entries.push([STUDENTS_KEY, [{ id: FIRST_STUDENT, created: day() ?? null }]], [CURRENT_KEY, FIRST_STUDENT], ...extra);
  await base.setMany(entries);

  await removeMovedBlobs(base);
  return 'moved';
}

export async function runMigrations(base, { day = () => null } = {}) {
  const version = await base.get(SAVE_VERSION_KEY);
  if (typeof version === 'number' && version >= SAVE_VERSION) {
    await removeMovedBlobs(base);
    return 'current';
  }
  const stamp = ([SAVE_VERSION_KEY, SAVE_VERSION]);
  const result = await migrateToStudents(base, { day, extra: [stamp] });
  if (result === 'already') await base.set(SAVE_VERSION_KEY, SAVE_VERSION);
  return result;
}
