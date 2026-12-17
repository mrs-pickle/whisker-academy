import { h } from '../core/dom.js';
import { holdForUndo, wait } from '../activities/cards.js';
import { HEART_CHECK_MS, shownHeart } from '../engine/heart-words.js';
import { childName, childWords } from '../ui/child-words.js';
import { copilotBanner, setUndo } from '../ui/components.js';
import { MIX_VOICE } from './assessment-mix.js';


const ADVANCE_MS = 300;

export const HEART_HELP = 'Heart words: words read by sight. One mark per word: ✓ when your child reads it right without help; Try again or Help when not yet. A missed word is taught in the sessions.';

const shown = shownHeart;

export async function askHeartWords(view, words, { open = () => true, clock, onStep }) {
  const answers = [];
  if (!view.live() || words.length === 0) return answers;
  const started = clock.ms();
  const inTime = () => open() && clock.ms() - started < HEART_CHECK_MS;
  let answer = null;
  let current = '';
  const waiting = () => {
    answer = null;
    banner.classList.add('waiting');
    view.choosing(false);
  };
  const mark = (right, helped) => view.lock.run(async () => {
    const give = answer;
    if (!give) return;
    waiting();
    if (helped && current) await view.say([`w.${current}`], 600);
    give({ right });
  });
  const undo = () => view.lock.run(async () => {
    const give = answer;
    if (!give || answers.length === 0) return;
    waiting();
    give({ undo: true });
  });
  const cw = childWords(view.ctx);
  const banner = copilotBanner({ onYes: () => mark(true, false), onAgain: () => mark(false, false), onHelp: () => mark(false, true), onUndo: undo, helpText: cw(HEART_HELP), name: childName(view.ctx?.profile) });
  banner.classList.add('waiting');
  let introduced = false;
  const ask = async (w) => {
    view.show(h('div', { class: ['entrance-line', 'assess-item', 'assess-heart'], lang: 'en', 'data-kind': 'heart' },
      h('span', { class: 'entrance-word current' }, shown(w))));
    if (!banner.isConnected) view.root.append(banner);
    setUndo(banner, answers.length > 0);
    await view.prompt([MIX_VOICE.read], introduced ? { play: [] } : {});
    introduced = true;
    current = w;
    const got = await new Promise((resolve) => { answer = resolve; banner.classList.remove('waiting'); view.choosing(true); });
    await wait(ADVANCE_MS);
    return got;
  };
  let i = 0;
  let redo = false;
  while (view.live()) {
    if (i >= words.length || (!redo && !inTime())) {
      if (answers.length > 0) {
        banner.hidden = true;
        const again = await holdForUndo(view);
        if (again && view.live()) {
          answers.pop();
          i--;
          redo = true;
          banner.hidden = false;
          continue;
        }
      }
      break;
    }
    const w = words[i];
    const got = await ask(w);
    redo = false;
    if ('undo' in got) {
      answers.pop();
      i--;
      redo = true;
      continue;
    }
    answers.push({ w, right: got.right });
    onStep?.(answers.length);
    i++;
  }
  banner.remove();
  return answers;
}
