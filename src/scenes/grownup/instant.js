import { h } from '../../core/dom.js';
import { dayNumber } from '../../core/dates.js';
import { heartIndexes } from '../../curriculum/decodable.js';
import { heartAtTesting, heartRow, shownHeart, withHeartStatus } from '../../engine/heart-words.js';
import { storyNeeds } from '../../engine/story-place.js';
import { childWords } from '../../ui/child-words.js';
import { CUSTOM_WORD, CUSTOM_WORD_MAX } from '../../profile/profile.js';
import { cornerFrame } from './gate.js';
import { deviceWords } from '../../core/wording.js';

const DX = deviceWords();
import { markingSection, skillLayout } from './skill.js';

const shortDate = (day) => new Date(day * 86400000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });


export const STATUS_LABELS = Object.freeze({ none: "Not on your child's list", learning: 'Learning', known: 'Known', tutor: 'Known by tutor' });
export const HOW_LABELS = Object.freeze({ tested: 'read right in the Assessment', sampled: 'not asked; nearly all the Assessment\'s heart words were read right', play: 'read right on two days in play', tutor: 'marked by the tutor', before: 'known before this update (marked by hand, not tested)' });
const RESULT_LABELS = Object.freeze({ right: 'right', helped: 'with help', missed: 'not yet' });
const SHOW = ([['list', "On your child's list"], ['all', 'All words'], ['known', 'Known'], ['learning', 'Learning'], ['none', "Not on your child's list"]]);

export function filterInstantLibrary(lib, query) {
  const q = String(query ?? '').trim().toLowerCase();
  return q ? lib.filter((iw) => iw.w.toLowerCase().includes(q)) : [...lib];
}

export function setInstantStatus(instant, word, status) {
  const next = { ...instant };
  if (status === 'learning' || status === 'known') next[word] = status;
  else delete next[word];
  return next;
}

const typedWord = (text) => String(text ?? '').trim().toLowerCase();

export function customWordProblem(text, lib, custom, cw = (text) => text) {
  const word = typedWord(text);
  if (word === '' || /\s/.test(word)) return 'Type one word.';
  if (!CUSTOM_WORD.test(word)) return "A word has letters only (an apostrophe is fine, as in can't).";
  if (word.length > CUSTOM_WORD_MAX) return `Keep it to ${CUSTOM_WORD_MAX} letters or fewer.`;
  if (lib.some((iw) => iw.w.toLowerCase() === word)) return `"${word}" is already in the library: search for it above.`;
  if (custom.includes(word)) return `"${word}" ${cw("is already on your child's list.")}`;
  return null;
}

export function addCustomInstant(profile, text, status, day = 0) {
  const word = typedWord(text);
  const custom = profile.customInstant ?? [];
  return { ...withHeartStatus(profile, word, status, day), customInstant: custom.includes(word) ? [...custom] : [...custom, word] };
}

export function removeCustomInstant(profile, word) {
  const { customInstant, ...rest } = (withHeartStatus( (profile), word, 'none', 0));
  const kept = (customInstant ?? []).filter(( w) => w !== word);
  return ({ ...rest, ...(kept.length > 0 ? { customInstant: kept } : {}) });
}

export function heartFacts(row, dateOf = shortDate) {
  const parts = [];
  if (row.status !== 'none') {
    parts.push(row.tries === 0 ? 'Not practised yet' : `Practised ${row.more ? `${row.tries}+` : row.tries} ${row.tries === 1 ? 'time' : 'times'}`);
    if (row.lastResult) parts.push(`last: ${RESULT_LABELS[row.lastResult]}${row.lastDay === null ? '' : `, ${dateOf(row.lastDay)}`}`);
  }
  if (row.how) parts.push(`Known: ${HOW_LABELS[row.how]}${row.knownDay === null ? '' : `, ${dateOf(row.knownDay)}`}`);
  return parts.join(' · ');
}

export function heartParts(iw, taughtUpTo) {
  const hearts = new Set(heartIndexes(iw.segs, taughtUpTo));
  return iw.segs.map(([g], i) => ({ g, heart: hearts.has(i) }));
}

const COMMONNESS = Object.freeze({ 1: 'very common', 2: 'common', 3: 'less common' });

const shown = shownHeart;

export const MANY_WAITING = 4;
export const FASTER = "That can take a few weeks. To start the story sooner, retake the Assessment (on the Lesson tab): its heart-word check makes the words your child already reads Known. Or, if your child's tutor is sure of a word, use More options > Tutor says known.";

export function storyNote(needs, cw = (text) => text, instant = {}) {
  if (needs.length === 0) return null;
  const learning = needs.filter((w) => instant[w] === 'learning');
  const off = needs.filter((w) => instant[w] !== 'learning');
  const parts = [];
  if (learning.length > 0) parts.push(`${cw("Your child's story waits for words still being learned:")} ${learning.map(shown).join(', ')}. ${cw('The game is teaching them; each becomes Known once your child reads it right on two different days.')}${learning.length >= MANY_WAITING ? ` ${cw(FASTER)}` : ''}`);
  if (off.length > 0) parts.push(`${cw(learning.length > 0 ? "It also needs words not on your child's list:" : "Your child's story waits for words not on the list:")} ${off.map(shown).join(', ')}. ${cw("Add them to your child's list so the game teaches them.")}`);
  return parts.join(' ');
}

export function storyNoteBox(ctx) {
  const el = h('p', { class: 'gu-warning gu-story-needs', role: 'status' });
  const draw = () => {
    const note = storyNote(storyNeeds(ctx.content, ctx.profile, ctx.settings), childWords(ctx), ctx.profile?.instant ?? {});
    el.textContent = note ?? '';
    el.hidden = note === null;
  };
  draw();
  return { el, draw };
}

export function mount(el, ctx, params = {}) {
  const body = cornerFrame(el, ctx, params, 'instant');
  if (!body) return () => {};
  const cw = childWords(ctx);

  const lib = ctx.content.instant ?? [];
  const day = () => (Number.isFinite(ctx.day) ? ctx.day : dayNumber(new Date()));
  let show = 'list';
  const shows = (w) => show === 'all' || (show === 'list' ? statusOf(w) !== 'none' : statusOf(w) === show);
  const status = h('p', { class: 'gu-saved', role: 'status', 'aria-live': 'polite' });
  const counts = h('p', { class: 'gu-counts' });
  const list = h('div', { class: 'gu-instant-list' });
  const needs = storyNoteBox(ctx);
  const statusOf = (w) => ctx.profile.instant[w] ?? 'none';
  const drawCounts = () => {
    const values = Object.values(ctx.profile.instant);
    const byTutor = Object.keys(ctx.profile.instant).filter((w) => ctx.profile.instant[w] === 'known' && ctx.profile.heartNotes?.[w]?.how === 'tutor').length;
    const tested = heartAtTesting(ctx.profile);
    counts.textContent = `${cw("On your child's list:")} ${values.filter((v) => v === 'known').length} known${byTutor > 0 ? ` (${byTutor} by the tutor)` : ''}, ${values.filter((v) => v === 'learning').length} learning.${
      tested ? ` ${cw(`In the Assessment (${shortDate(tested.day)}): ${tested.right} of ${tested.of} read right.`)}` : ''}`;
  };

  const save = async (done) => {
    try {
      await ctx.save();
      status.textContent = done;
    } catch (err) {
      console.error('The instant word list could not be saved', err);
      status.textContent = DX("Saving didn't work in this browser window.");
    }
  };

  const row = (iw) => {
    const facts = h('span', { class: 'gu-heart-facts' });
    const badge = h('span', { class: 'gu-status' });
    const actions = h('div', { class: 'gu-instant-actions' });
    const set = (value, done) => {
      ctx.profile = withHeartStatus(ctx.profile, iw.w, value, day());
      draw();
      drawCounts();
      needs.draw();
      return save(`Saved: ${shown(iw.w)} ${cw(done)}`);
    };
    const draw = () => {
      const r = heartRow(iw.w, ctx.profile, ctx.states ?? new Map());
      badge.textContent = cw(STATUS_LABELS[r.status]);
      badge.setAttribute('data-status', r.status);
      facts.textContent = heartFacts(r);
      const kids = [];
      if (r.status === 'none') {
        kids.push(h('button', { type: 'button', class: 'gu-button', onClick: () => set('learning', "is on your child's list as learning.") }, cw("Add to your child's list")));
      } else {
        const known = r.status === 'known' || r.status === 'tutor';
        kids.push(h('details', { class: 'gu-more' }, h('summary', {}, 'More options'),
          'ufli' in iw && iw.ufli !== null ? h('p', { class: 'gu-hint' }, `Taught as a heart word in UFLI lesson ${iw.ufli}.`) : null,
          h('div', { class: 'gu-row gu-wrap' },
            known
              ? h('button', { type: 'button', class: 'gu-button', onClick: () => set('learning', 'is learning again.') }, 'Back to learning')
              : h('button', { type: 'button', class: 'gu-button', onClick: () => set('known', 'is known (by the tutor).') }, 'Tutor says known'),
            h('button', { type: 'button', class: 'gu-button', onClick: () => set('none', "is off your child's list.") }, cw("Take off your child's list")))));
      }
      if ('custom' in iw) {
        kids.push(h('button', { type: 'button', class: 'gu-button gu-remove', onClick: () => {
          ctx.profile = removeCustomInstant(ctx.profile, iw.w);
          drawList();
          drawCounts();
          return save(`Saved: ${iw.w} ${cw("is off your child's list.")}`);
        } }, 'Remove'));
      }
      actions.replaceChildren(...kids);
    };
    draw();
    const word = 'custom' in iw ? h('span', { class: 'gu-word' }, iw.w) : h('span', { class: 'gu-word' }, heartParts(iw, ctx.settings.taughtUpTo).map(({ g, heart }) =>
      h('span', { class: heart ? 'gu-heart' : null }, iw.w === 'i' ? 'I' : g)));
    const about = 'custom' in iw ? 'added by you' : COMMONNESS[iw.band] ?? '';
    return h('div', { class: ['gu-instant-row', 'custom' in iw && 'gu-custom'] }, word, h('span', { class: 'gu-facts' }, about), badge, facts, actions);
  };

  const addOffer = () => {
    const word = typedWord(search.value);
    if (word === '') return [];
    const problem = customWordProblem(word, lib, ctx.profile.customInstant ?? [], cw);
    if (problem !== null) return [h('p', { class: 'gu-hint' }, problem)];
    return [
      h('button', { type: 'button', class: 'gu-button gu-add-word', onClick: () => {
        ctx.profile = addCustomInstant(ctx.profile, word, 'learning', day());
        drawList();
        drawCounts();
        return save(`Saved: ${word} is learning.`);
      } }, `Add "${word}"`),
      h('p', { class: 'gu-hint' }, `"${word}" ${cw("is not in the library. Added, it shows without heart marks and counts with the rest. It can't be practiced in the word charm yet.")}`),
    ];
  };

  const search = (h('input', { class: 'gu-input', type: 'search', placeholder: 'Find a word', 'aria-label': 'Find a word', autocomplete: 'off', onInput: () => draw() }));
  const filter = h('select', { class: 'gu-select', 'aria-label': 'Show', onChange: ( e) => { show = (e.target).value; draw(); } },
    SHOW.map(([value, label]) => h('option', { value }, cw(label))));
  const drawList = () => {
    const query = typedWord(search.value);
    const found = filterInstantLibrary(lib, search.value).filter((iw) => shows(iw.w));
    const own = (ctx.profile.customInstant ?? []).filter((w) => w.includes(query) && shows(w)).map((w) => ({ w, custom: (true) }));
    const rows = [...found, ...own];
    const offer = rows.length === 0 && (show === 'all' || show === 'list') ? addOffer() : [];
    const adding = offer.some((node) => node.tagName === 'BUTTON');
    list.replaceChildren(...(rows.length ? rows.map(row) : [...(adding ? [] : [h('p', { class: 'gu-empty' }, 'No words match.')]), ...offer]));
  };
  const draw = drawList;

  const showAll = h('button', { type: 'button', class: 'gu-link gu-show-all', onClick: () => {
    show = 'all';
    (filter).value = 'all';
    draw();
  } }, `Show all ${lib.length} common words`);
  const marked = Object.keys(ctx.profile.instant).filter((w) => ctx.profile.instant[w] === 'known' && ctx.profile.heartNotes?.[w]?.how === 'tutor').length;
  body.append(
    ...skillLayout(ctx, 'heart'),
    markingSection(cw("Your child's heart words"), marked,
      h('p', { class: 'gu-hint' }, 'Heart words are common words with a part to learn by heart.'),
      h('details', { class: 'gu-more-about' }, h('summary', {}, 'More about this'),
        h('p', { class: 'gu-help' }, cw('A word becomes Known when your child reads it right on two different days, or in the Assessment. Only known words appear in the reading.')),
        h('p', { class: 'gu-help' }, 'The heart parts, learned by heart at the current lesson, are underlined. If the tutor is sure a word is known, open More options.')),
      h('div', { class: 'gu-row gu-wrap' }, search, filter),
      counts,
      needs.el,
      status,
      list,
      showAll));
  drawCounts();
  draw();
  return () => {};
}
