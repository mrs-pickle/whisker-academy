export const RETURN_KEY = 'mw.after-update';
export const RETURN_MS = 60 * 1000;

export function takeReturn(storage, { student, registered, now }) {
  let note;
  try {
    const raw = storage?.getItem(RETURN_KEY) ?? null;
    if (raw === null) return null;
    storage?.removeItem(RETURN_KEY);
    note = JSON.parse(raw);
  } catch {
    return null;
  }
  const age = now - Number(note?.at);
  if (note?.scene !== 'hub' || !registered || note.student !== student || !(age >= 0 && age <= RETURN_MS)) return null;
  return 'hub';
}
