import { morphParts } from './affixes.js';
import { phonemeCodes, soundKind } from './phonemes.js';


const ENDINGS = new Set(['es', 'ed', 'ing']);
const LONG = new Set(['A', 'E', 'I', 'O', 'U', 'oo']);
const SHORT = new Set(['a', 'e', 'i', 'o', 'u', 'uu']);
const ONSETS = new Set(['b l', 'b r', 'k l', 'k r', 'd r', 'f l', 'f r', 'g l', 'g r', 'p l', 'p r', 's k', 's l', 's m',
  's n', 's p', 's t', 's w', 't r', 't w', 'k w', 'th r', 'sh r', 's p l', 's p r', 's t r', 's k r', 's k w']);

const isVowel = (seg) => seg !== undefined && soundKind(seg[1]) === 'vowel';

const vowelBoxes = (segs) => segs.flatMap((seg, i) => (isVowel(seg) ? [i] : []));

export const SYLLABLE_TYPE_LESSON = Object.freeze({ closed: 0, vce: 54, open: 66, le: 75, r: 77, team: 84 });


const R_CONTROLLED = new Set(['ar', 'or', 'er', 'air', 'ear']);

const isSilentE = (seg) => seg !== undefined && String(seg[0]).toLowerCase() === 'e' && soundKind(seg[1]) === 'silent';

export const isDoubled = (seg) => seg !== undefined && seg[0].length === 2 && seg[0][0].toLowerCase() === seg[0][1].toLowerCase()
  && soundKind(seg[1]) === 'consonant' && !'aeiou'.includes(seg[0][0].toLowerCase());

export function syllableTypes(segs) {
  return vowelBoxes(segs).map((i) => {
    const g = String(segs[i][0]).toLowerCase();
    const codes = phonemeCodes(segs[i][1]);
    if (g === 'le') return 'le';
    if (codes.some(c => R_CONTROLLED.has(c))) return 'r';
    if (g.length >= 2) return ENDINGS.has(g) ? 'closed' : 'team';
    const next = segs[i + 1];
    if (soundKind(next?.[1]) === 'consonant' && isSilentE(segs[i + 2])) return 'vce';
    if (next === undefined || isVowel(next)) return 'open';
    const after = segs[i + 2];
    const ending = i + 2 === segs.length - 1 && ENDINGS.has(String(after?.[0]).toLowerCase());
    if (soundKind(next[1]) === 'consonant' && isVowel(after) && !ending && codes.some(c => LONG.has(c))) return 'open';
    return 'closed';
  });
}

export const syllableCount = (segs) => vowelBoxes(segs).length;

export function syllableSplit(segs, isWord = () => false, { morph, base } = {}) {
  const vowels = vowelBoxes(segs);
  if (vowels.length !== 2) return null;
  const [a, b] = vowels;
  const suffix = ( at) => (base?.rule === 'double' && at - 1 > a && isDoubled(segs[at - 1]) ? at - 1 : at);
  if (b === segs.length - 1 && ENDINGS.has(String(segs[b][0]).toLowerCase())) return suffix(b);
  for (const { affix, from, to } of morphParts(segs, morph)?.affixes ?? []) {
    const at = affix.kind === 'prefix' ? to : suffix(from);
    if (a < at && at <= b) return at;
  }
  if (b === segs.length - 1 && String(segs[b][0]).toLowerCase() === 'le' && b - 1 > a) return segs[b - 1][0].toLowerCase() === 'ck' ? b : b - 1;
  if (b === a + 1) return b;
  const spell = (from, to) => segs.slice(from, to).map(([g]) => g).join('').toLowerCase();
  for (let at = a + 1; at < b; at++) if (isWord(spell(0, at)) && isWord(spell(at, segs.length))) return at;
  if (b === a + 2 && isDoubled(segs[a + 1])) return a + 1;
  let at = b;
  while (at - 1 > a && canStart(segs.slice(at - 1, b))) at--;
  const short = phonemeCodes(segs[a][1]).every(c => SHORT.has(c) || soundKind(c) === 'consonant');
  return short && at === a + 1 ? a + 2 : at;
}

const canStart = (boxes) => {
  if (boxes.some((seg) => isSilentE(seg) || /^(ck|ng|x|tch|dge)$/i.test(seg[0]))) return false;
  const codes = boxes.flatMap(([, p]) => phonemeCodes(p));
  return codes.length <= 1 || ONSETS.has(codes.join(' '));
};

export function splitWord(segs, isWord, shape) {
  const at = syllableSplit(segs, isWord, shape);
  if (at === null) return null;
  const spell = ( part) => part.map(([g]) => g).join('');
  const [first, second] = [spell(segs.slice(0, at)), spell(segs.slice(at))];
  return isDoubled(segs[at]) ? [first + second[0], second.slice(1)] : [first, second];
}
