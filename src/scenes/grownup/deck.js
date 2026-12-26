import { h } from '../../core/dom.js';
import { createLock } from '../../core/lock.js';
import { childWords } from '../../ui/child-words.js';
import { cornerFrame, hasSoundCheck } from './gate.js';
import { markingSection, skillLayout } from './skill.js';
import { deviceWords } from '../../core/wording.js';
const DX = deviceWords();


const KEYWORD_MAX = 20;
const STATUSES = Object.freeze([['learning', 'Learning'], ['mastered', 'Knows it']]);

export const cleanKeyword = (text) => String(text ?? '').toLowerCase().replace(/[^a-z'-]/g, '').slice(0, KEYWORD_MAX);

export function setCard(deck, g, patch) {
  return deck.map((card) => {
    if (card.g !== g) return { ...card };
    const status = patch.status === 'learning' || patch.status === 'mastered' ? patch.status : card.status;
    const keyword = patch.keyword === undefined ? card.keyword : cleanKeyword(patch.keyword);
    return { ...card, status, keyword };
  });
}

export const keywordNote = (keyword, audio, soundCheck = true) => (keyword && !audio.has(`w.${keyword}`)
  ? (soundCheck ? 'No narrator clip yet. Record it in Narrator clips.' : "No narrator clip for this word yet, so the routine can't say it. Try another key word.")
  : '');

export function mount(el, ctx, params = {}) {
  const body = cornerFrame(el, ctx, params, 'deck');
  if (!body) return () => {};
  const cw = childWords(ctx);

  const status = h('p', { class: 'gu-saved', role: 'status', 'aria-live': 'polite' });
  const lock = createLock();
  const record = (keyword) => {
    lock.run(() => ctx.router.go('grownup/soundcheck', { unlocked: true, slot: `w.${keyword}` }))
      .catch((err) => console.warn('Sound check could not open', err));
  };
  const change = async (g, patch) => {
    ctx.profile = { ...ctx.profile, deck: setCard(ctx.profile.deck, g, patch) };
    try {
      await ctx.save();
      status.textContent = `Saved ${g}.`;
    } catch (err) {
      console.error('The deck could not be saved', err);
      status.textContent = DX("Saving didn't work in this browser window.");
    }
    drawCounts();
  };

  const row = (card) => {
    const g = card.g;
    const statusGroup = h('div', { class: 'gu-segmented', role: 'group', 'aria-label': `${g} card` });
    const drawStatus = () => {
      const current = ctx.profile.deck.find(( c) => c.g === g)?.status;
      statusGroup.replaceChildren(...STATUSES.map(([value, label]) => h('button', {
        type: 'button', class: 'gu-choice', 'aria-pressed': String(current === value),
        onClick: () => { change(g, { status: value }).then(drawStatus); },
      }, label)));
    };
    drawStatus();
    return h('div', { class: 'gu-card-row', 'data-card': g, 'data-status': card.status }, h('span', { class: 'gu-grapheme' }, g), statusGroup);
  };
  const keywordRow = (card) => {
    const g = card.g;
    const text = h('span', { class: 'gu-hint' });
    const recordIt = h('button', { type: 'button', class: 'gu-link gu-small', onClick: () => record(cleanKeyword(input.value)) }, 'Record it');
    const note = h('span', { class: 'gu-keyword-note' }, text, recordIt);
    const drawNote = ( keyword) => {
      text.textContent = keywordNote(keyword, ctx.audio, hasSoundCheck(ctx));
      recordIt.hidden = text.textContent === '' || !hasSoundCheck(ctx);
    };
    const input = (h('input', {
      class: 'gu-input gu-keyword', value: card.keyword, maxlength: String(KEYWORD_MAX), autocomplete: 'off',
      'aria-label': `Key word for ${g}`, placeholder: 'key word',
      onChange: () => {
        const keyword = cleanKeyword(input.value);
        input.value = keyword;
        drawNote(keyword);
        change(g, { keyword });
      },
    }));
    drawNote(card.keyword);
    return h('div', { class: 'gu-card-row gu-keyword-row' }, h('span', { class: 'gu-grapheme' }, g), input, note);
  };

  const deck = h('div', { class: 'gu-deck' });
  const learning = ctx.profile.deck.filter(( c) => c.status !== 'mastered');
  const showAll = h('button', { type: 'button', class: 'gu-link gu-show-all', onClick: () => {
    deck.replaceChildren(...ctx.profile.deck.map(row));
    showAll.remove();
  } }, `Show all ${ctx.profile.deck.length}`);
  deck.replaceChildren(...learning.map(row));
  const marked = ctx.profile.deck.filter(( c) => c.status === 'mastered').length;
  const stillLearning = h('p', { class: 'gu-hint gu-still-learning' }, `Still learning: ${learning.length}`);
  let layout = skillLayout(ctx, 'sounds');
  const drawCounts = () => {
    const deckNow = (ctx.profile.deck);
    const markedNow = deckNow.filter((c) => c.status === 'mastered').length;
    const markedLine = section.querySelector('.gu-marked');
    if (markedLine) markedLine.textContent = `Marked by hand: ${markedNow}`;
    stillLearning.textContent = `Still learning: ${deckNow.length - markedNow}`;
    const fresh = skillLayout(ctx, 'sounds');
    if (layout[0]?.parentNode) {
      layout[0].before(...fresh);
      for (const node of layout) node.remove();
      layout = fresh;
    }
  };
  const section = markingSection(cw('Mark the sounds your child knows'), marked,
    status,
    stillLearning,
    deck,
    learning.length === ctx.profile.deck.length ? null : showAll,
    h('details', { class: 'gu-fold gu-keywords' },
      h('summary', {}, 'Change key words'),
      h('p', { class: 'gu-help' }, 'Optional. Used only when sound cards are said with letter name, key word, sound.'),
      h('div', { class: 'gu-deck' }, ctx.profile.deck.map(keywordRow))));
  body.append(...layout, section);
  return () => {};
}
