import { h } from '../../core/dom.js';
import { createArrivalGuard, createLock } from '../../core/lock.js';
import { readSaved } from '../../profile/saved.js';
import { MAX_STUDENTS, removeStudent } from '../../profile/students.js';
import { saveOrKeep, switchStudent } from '../../profile/switch-student.js';
import { deviceWords } from '../../core/wording.js';

const DX = deviceWords();
import { askGrownUp } from './gate.js';

export const removeWarning = (name) => `This erases ${name}'s progress, place in the story, gifts, coloring pages, the settings made for this student and the recordings of this student's names from this device. It cannot be undone. Save this student's backup file first: it can be restored later as a new student.`;

export function nextAfter(list, id) {
  const at = list.findIndex((s) => s.id === id);
  if (at < 0) return list[0];
  return list[at + 1] ?? list[at - 1];
}

export function removeStudentSection(ctx, { backup, onRemoved }) {
  const lock = createLock();
  let arrival = createArrivalGuard();
  const message = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const choices = h('div', { class: 'gu-row gu-remove-choices' });
  const box = h('div', { class: 'gu-confirm gu-remove-student', hidden: true });
  const section = h('section', { class: 'gu-setting', 'data-setting': 'remove-student' },
    h('h2', { class: 'gu-setting-label' }, 'Remove a student'),
    h('p', { class: 'gu-help' }, `Up to ${MAX_STUDENTS} students fit on one device. Remove a student who no longer plays here, or to make room for a new one. Nothing is removed until you say yes twice.`),
    choices, box, message);

  const open = (focus, ...nodes) => {
    box.replaceChildren(...nodes);
    box.hidden = false;
    choices.hidden = true;
    arrival = createArrivalGuard();
    focus.focus();
    box.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  };
  const close = () => { box.hidden = true; choices.hidden = false; };

  const warn = (id, name) => {
    const keep = h('button', { type: 'button', class: 'gu-button', 'data-back': 'close', onClick: close }, `Keep ${name}`);
    open(keep,
      h('p', {}, h('strong', {}, removeWarning(name))),
      h('div', { class: 'gu-row' },
        h('button', { type: 'button', class: 'gu-button gu-primary', onClick: () => {
          lock.run(async () => { message.textContent = await backup(id); })
            .catch((err) => { console.error('The backup could not be made', err); message.textContent = "The backup couldn't be made."; });
        } }, `Save ${name}'s backup file first`),
        keep),
      h('div', { class: 'gu-start-over-yes' },
        h('button', { type: 'button', class: 'gu-button', onClick: ( event) => { if (arrival.allows(event)) ask(id, name); } }, `Remove ${name}…`)));
  };

  const ask = (id, name) => {
    const keep = h('button', { type: 'button', class: 'gu-button', 'data-back': 'close', onClick: close }, `Keep ${name}`);
    open(keep,
      h('p', {}, h('strong', {}, `Are you sure? ${name} will be gone from this device.`)),
      h('div', { class: 'gu-row' }, keep),
      h('div', { class: 'gu-start-over-yes' },
        h('button', { type: 'button', class: 'gu-button gu-danger', onClick: ( event) => {
          if (arrival.allows(event)) remove(id, name);
        } }, `Yes, remove ${name}`)));
  };

  const remove = (id, name) => lock.run(async () => {
    if (!(await askGrownUp(ctx))) { message.textContent = `${name} was not removed.`; return; }
    close();
    const other = nextAfter(ctx.store.students(), id);
    if (!other || other.id === id) return;
    if (ctx.store.student === id) {
      await switchStudent(ctx, () => ctx.store.use(other.id));
      if (typeof ctx.save === 'function') await saveOrKeep(ctx);
    }
    try { await removeStudent(ctx.store.base, id); } finally { await ctx.store.reload(); }
    await drawChoices();
    message.textContent = `${name} was removed from this device.`;
    onRemoved?.();
  }).catch((err) => {
    console.error('The student could not be removed', err);
    message.textContent = DX("Removing didn't work in this browser window.");
  });

  async function drawChoices() {
    const list = ctx.store.students();
    const buttons = list.length < 2 ? [] : await Promise.all(list.map(async ( { id }) => {
      const name = (await readSaved(ctx.store.base, id)).profile.princessName.trim() || 'this student';
      return h('button', { type: 'button', class: 'gu-button', 'data-student': id, onClick: () => { if (!lock.locked()) warn(id, name); } }, `Remove ${name}…`);
    }));
    choices.replaceChildren(...buttons);
  }
  drawChoices().catch((err) => console.error('The students could not be read', err));
  return section;
}
