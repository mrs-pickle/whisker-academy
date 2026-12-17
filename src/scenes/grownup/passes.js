import { shownWord } from '../../activities/charm.js';
import { heroLine } from '../../profile/hero.js';
import { redirectOld } from './gate.js';
import { shortDate } from './progress.js';


const HOW_WORDS = Object.freeze({ right: 'right', helped: 'with help', missed: 'not yet', self: 'self-checked', passed: 'passed again' });

const scenesOf = (content) => (content?.story ?? []).flatMap(( ch) => [...ch.scenes, ...ch.side]);

export function passLabel({ id, mode }, content, hero = 'princess') {
  const at = id.indexOf(':');
  const kind = id.slice(0, at);
  const name = id.slice(at + 1);
  switch (kind) {
    case 'pa': {
      const item = content?.warmup?.find(( pa) => pa.id === name);
      return item ? `Warm-up: ${item.word}` : id;
    }
    case 'g': return `Sound card: ${name} (${mode === 'hear' ? 'hearing' : 'saying'} its sound)`;
    case 'pr': return `Listening pair: ${name.slice(name.indexOf(':') + 1).replace('/', ' / ')}`;
    case 'w': return `${mode === 'spell' ? 'Spelling' : 'Reading'}: ${name}`;
    case 'n': return `Made-up word: ${name}`;
    case 'ch': {
      const chain = content?.chains?.find(( ch) => ch.id === name);
      return chain ? `Word chain: ${chain.steps.join(', ')}` : id;
    }
    case 'iw': return `Word charm: ${shownWord(name)}`;
    case 's': {
      const line = scenesOf(content).flatMap((scene) => scene.sentences).find((s) => s.id === name);
      return line ? `Story line: ${heroLine(line, hero)}` : id;
    }
    case 'q': {
      const question = scenesOf(content).find((scene) => scene.id === name)?.question;
      const text = question && heroLine(content.voice?.[question.line], hero);
      return text ? `Story question: ${text}` : id;
    }
    default: return id;
  }
}

const howWords = (how) => (how === null ? '' : `: ${HOW_WORDS[how]}`);

export function passStatus({ back, how, closed, untilRight }) {
  if (closed !== null) return how === 'right' ? `Got it right ${shortDate(closed)}` : `Done ${shortDate(closed)}${howWords(how)}`;
  if (untilRight === true) return 'Comes back until right';
  if (back !== null && how !== null) return `Tried again ${shortDate(back)}${howWords(how)}`;
  return 'Waiting to come back';
}

export function inOrder(passes) {
  const latest = [...passes].reverse();
  return [
    ...latest.filter((r) => r.closed === null).sort((a, b) => b.day - a.day),
    ...latest.filter((r) => r.closed !== null).sort((a, b) => (b.closed) - (a.closed)),
  ];
}

export function mount(el, ctx, params = {}) {
  return redirectOld('passes', ctx, params);
}
