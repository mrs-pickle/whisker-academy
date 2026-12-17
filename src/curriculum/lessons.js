export const LAST_LESSON = 128;

const TABLE = [
  ['1', 'a /ă/', ['the']],
  ['2', 'm /m/', []],
  ['3', 's /s/', ['i']],
  ['4', 't /t/', []],
  ['5', 'VC and CVC words (a, m, s, t review)', ['and']],
  ['6', 'p /p/', []],
  ['7', 'f /f/', ['a']],
  ['8', 'i /ĭ/', []],
  ['9', 'n /n/', ['is']],
  ['10', 'CVC practice (a, i)', []],
  ['11', 'Nasalized a (am, an)', ['as']],
  ['12', 'o /ŏ/', []],
  ['13', 'd /d/', ['said']],
  ['14', 'c /k/', []],
  ['15', 'u /ŭ/', ['to', 'do']],
  ['16', 'g /g/', []],
  ['17', 'b /b/', ['of']],
  ['18', 'e /ĕ/', []],
  ['19', 'Short vowel review (all)', ['see']],
  ['20', '-s /s/', []],
  ['21', '-s /z/', []],
  ['22', 'k /k/', []],
  ['23', 'h /h/', ['he', 'be', 'me']],
  ['24', 'r /r/, part 1', []],
  ['25', 'r /r/, part 2', ['from']],
  ['26', 'l /l/, part 1', ['look', 'book']],
  ['27', 'l /l/, part 2; al', ['are']],
  ['28', 'w /w/', []],
  ['29', 'j /j/', ['was']],
  ['30', 'y /y/', []],
  ['31', 'x /ks/', ['you']],
  ['32', 'qu /kw/', []],
  ['33', 'v /v/', ['what', 'have']],
  ['34', 'z /z/', []],
  ['35a', 'Short a review; nasalized a review (am, an); advanced review', []],
  ['36a', 'Short i review and advanced review', []],
  ['37a', 'Short o review and advanced review', []],
  ['38a', 'Short a, i, o review and advanced review', []],
  ['39a', 'Short u review and advanced review', []],
  ['40a', 'Short e review and advanced review', []],
  ['41a', 'Short vowel review (all) and advanced reviews', []],
  ['42', 'FLSZ spelling rule (FLOSS): ff, ll, ss, zz', ['your', 'want']],
  ['43', '-all, -oll, -ull', ['go', 'no', 'so']],
  ['44', 'ck /k/', ['goes', 'says']],
  ['45', 'sh /sh/', ['she', 'we']],
  ['46', 'Voiced th /th/ (this)', ['they', 'their']],
  ['47', 'Unvoiced th /th/ (thin)', ['were']],
  ['48', 'ch /ch/', ['talk', 'walk']],
  ['49', 'Digraphs review 1', []],
  ['50', 'wh /w/, ph /f/', ['could', 'would', 'should']],
  ['51', 'ng /ŋ/', ['or', 'for']],
  ['52', 'nk /ŋk/', ['there', 'where']],
  ['53', 'Digraphs review 2 (incl. CCCVC)', []],
  ['54', 'a_e /ā/', ['who']],
  ['55', 'i_e /ī/', ['by', 'my']],
  ['56', 'o_e /ō/', []],
  ['57', 'VCe review 1; e_e /ē/', []],
  ['58', 'u_e /ū/, /yū/', ['one', 'once']],
  ['59', 'VCe review 2 (all)', []],
  ['60', '_ce /s/', []],
  ['61', '_ge /j/', []],
  ['62', 'VCe review 3; VCe exceptions', []],
  ['63', '-es', ['two', 'does']],
  ['64', '-ed', ['any', 'many']],
  ['65', '-ing', ['been', 'into']],
  ['66', 'Closed and open syllables', ['friend']],
  ['67a', 'Compound words; closed/closed syllables', ['because']],
  ['68', 'Open/closed syllables', []],
  ['69', 'tch /ch/', ['woman', 'women']],
  ['70', 'dge /j/', ['move']],
  ['71', 'tch, dge review', []],
  ['72', 'Long VCC: -ild, -old, -ind, -olt, -ost', ['both']],
  ['73', 'y /ī/', ['four', 'fourth']],
  ['74', 'y /ē/', ['forty']],
  ['75', '-le (final stable syllable)', ['people']],
  ['76', 'Ending patterns review', []],
  ['77', 'ar /ar/', ['pretty']],
  ['78', 'or, ore /or/', ['nothing']],
  ['79', 'ar, or, ore review', []],
  ['80', 'er /er/', ['other', 'another']],
  ['81', 'ir, ur /er/', ['mother', 'brother']],
  ['82', 'Spelling /er/: er, ir, ur, w + or', []],
  ['83', 'R-controlled vowels review', ['father', 'water']],
  ['84', 'ai, ay /ā/', ['today', 'very']],
  ['85', 'ee, ea, ey /ē/', ['above', 'among']],
  ['86', 'oa, ow, oe /ō/', ['again', 'against']],
  ['87', 'ie, igh /ī/', ['always', 'almost']],
  ['88', 'Vowel teams review 1', []],
  ['89', 'oo, u /oo/ (book, put)', ['poor', 'door', 'floor']],
  ['90', 'oo /ū/ (moon)', ['won', 'son']],
  ['91', 'ew, ui, ue /ū/', ['month']],
  ['92', 'Vowel teams review 2', []],
  ['93', 'au, aw, augh /aw/', ['hour', 'minute']],
  ['94', 'ea /ĕ/, a /ŏ/ (after w)', ['monday', 'wednesday']],
  ['95', 'oi, oy /oi/', ['february']],
  ['96', 'ou, ow /ow/', ['eye', 'heart']],
  ['97', 'Vowel teams and diphthongs review', []],
  ['98', 'Silent letters: kn /n/, wr /r/, mb /m/', ['about']],
  ['99', 'Suffixes -s, -es', ['answer']],
  ['100', 'Suffixes -er, -est', []],
  ['101', 'Suffix -ly', ['honest', 'honor']],
  ['102', 'Suffixes -less, -ful', []],
  ['103', 'Prefix un-', ['truth', 'truly']],
  ['104', 'Prefixes pre-, re-', []],
  ['105', 'Prefix dis-', []],
  ['106', 'Affixes review 1', []],
  ['107', 'Doubling rule: -ed, -ing', ['busy']],
  ['108', 'Doubling rule: -er, -est', ['build', 'built']],
  ['109', 'Drop-e rule', ['sure']],
  ['110', 'y to i rule', ['laugh']],
  ['111', 'ar, or /er/ (unstressed final syllable)', ['whom']],
  ['112', 'air, are, ear /air/', ['whose']],
  ['113', 'ear /ear/', ['toward']],
  ['114', 'Other /ā/ spellings: ei, eigh, ey, ea, aigh', ['through']],
  ['115', 'Other long u spellings: ew, eu, ue /yū/; ou /ū/', ['learn', 'earth', 'early']],
  ['116', 'ough /aw/, /ō/', ['buy', 'guy']],
  ['117', 'Signal vowels: c /s/, g /j/ before e, i, y', ['guess', 'guest', 'guide']],
  ['118', 'ch /sh/, ch /k/; gn /n/, gh /g/; silent t', ['young', 'touch']],
  ['119', 'Suffixes -sion, -tion', ['enough', 'tough', 'rough']],
  ['120', 'Suffix -ture', []],
  ['121', 'Suffixes -er, -or, -ist (a person who)', []],
  ['122', 'Suffix -ish', []],
  ['123', 'Suffix -y', []],
  ['124', 'Suffix -ness', []],
  ['125', 'Suffix -ment', []],
  ['126', 'Suffixes -able, -ible', []],
  ['127', 'Prefixes uni-, bi-, tri-', []],
  ['128', 'Affixes review 2', []],
];

export const LESSONS = Object.freeze(TABLE.map(([id, concept, heartWords]) =>
  Object.freeze({ id, n: Number.parseInt(id, 10), concept, heartWords: Object.freeze([...heartWords]) })));

export const CHOOSABLE_LESSONS = Object.freeze(LESSONS.filter((lesson) => lesson.n <= LAST_LESSON));


const PLAIN_NAMES = Object.freeze({
  1: 'Short a', 5: 'Short a words with m, s, t', 8: 'Short i', 10: 'Short a and short i words', 11: 'a before m and n (am, an)',
  12: 'Short o', 15: 'Short u', 18: 'Short e', 19: 'Short vowels: a first look at all five',
  20: 'Ending -s (cats)', 21: 'Ending -s that sounds like z (dogs)', 27: 'Letter l, part 2, and al', 44: 'ck (duck)', 45: 'sh (ship)', 48: 'ch (chip)', 69: 'tch (match)', 70: 'dge (badge)',
  35: 'Short a review', 36: 'Short i review', 37: 'Short o review', 38: 'Short a, i and o review', 39: 'Short u review',
  40: 'Short e review', 41: 'Short vowels: all five', 42: 'Double letters ff, ll, ss, zz',
  46: 'th as in this', 47: 'th as in thin', 50: 'wh and ph', 51: 'ng (ring)', 52: 'nk (sink)', 53: 'Digraphs review 2',
  54: 'Silent e: a_e (cake)', 55: 'Silent e: i_e (bike)', 56: 'Silent e: o_e (home)', 57: 'Silent e review 1; e_e (these)',
  58: 'Silent e: u_e (cube, rule)', 59: 'Silent e review 2', 60: 'ce that says s (face)', 61: 'ge that says j (cage)',
  62: 'Silent e review 3, and words that break the rule', 67: 'Compound words; two closed syllables', 68: 'Open and closed syllables', 72: 'Long vowels before two consonants: -ild, -old, -ind, -olt, -ost',
  73: 'y that says long i (my)', 74: 'y that says long e (happy)', 77: 'ar (car)', 78: 'or, ore (for, more)', 80: 'er (fern)',
  81: 'ir, ur (bird, fur)', 82: 'Spelling the er sound: er, ir, ur, w + or', 84: 'ai, ay (rain, day)', 85: 'ee, ea, ey (see, eat, key)',
  86: 'oa, ow, oe (boat, snow, toe)', 87: 'ie, igh (pie, high)', 89: 'oo, u (book, put)', 90: 'oo (moon)', 91: 'ew, ui, ue (new, fruit, blue)',
  93: 'au, aw, augh (haul, saw, caught)', 94: 'ea as in head, a as in want', 95: 'oi, oy (coin, boy)', 96: 'ou, ow (out, cow)',
  98: 'Silent letters: kn, wr, mb', 111: 'ar, or at the end of a word (dollar, doctor)', 112: 'air, are, ear (hair, care, bear)',
  113: 'ear (hear)', 114: 'Other spellings of long a: ei, eigh, ey, ea, aigh', 115: 'Other spellings of long u: ew, eu, ue, ou',
  116: 'ough (bought, though)', 117: 'c that says s and g that says j (city, gem)', 118: 'ch as in chef and school; gn, gh; silent t',
});

const VOWEL_MARKS = Object.freeze({ ă: 'short a', ĭ: 'short i', ŏ: 'short o', ŭ: 'short u', ĕ: 'short e', ā: 'long a', ē: 'long e', ī: 'long i', ō: 'long o', ū: 'long u' });

function plainConcept(concept) {
  return concept
    .replace(/\bVCe\b/g, 'silent e')
    .replace(/\bFLSZ\b/g, 'double letters')
    .replace(/\s*\((?:incl\. )?C*V*C+\b[^)]*\)/g, '')
    .replace(/\b(?:VC|CVC|CCCVC)\b( and)?/g, '')
    .replace(/(\S+) \/([^/]+)\//g, (_, spelling, sound) => {
      const said = VOWEL_MARKS[ (sound)] ?? sound;
      const named = /^[a-z]$/.test(spelling) ? `Letter ${spelling}` : spelling;
      return said === spelling.replace(/^-/, '') ? named : `${named} (says ${said})`;
    })
    .replace(/\/([^/]+)\//g, (_, sound) => VOWEL_MARKS[ (sound)] ?? sound)
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const NOT_PLAIN = /[/ăĭŏŭĕāēīōūŋəɪʊʃʒθðæɑɔ]|\bVCe\b|\bFLSZ\b|\bC+V+C*\b/;

export function plainLessonName(n) {
  const lesson = LESSONS.find((l) => l.n === n);
  if (!lesson) return `Lesson ${n}`;
  const name = PLAIN_NAMES[ (lesson.n)] ?? plainConcept(lesson.concept);
  return name === '' || NOT_PLAIN.test(name) ? `Lesson ${lesson.n}` : name;
}

export const CHAPTER_NAMES = Object.freeze([
  [1, 41, 'Letters and short vowels'],
  [42, 53, 'Double letters and digraphs'],
  [54, 62, 'Silent e'],
  [63, 68, 'Endings and syllables'],
  [69, 76, 'More ending patterns'],
  [77, 83, 'Vowels with r'],
  [84, 98, 'Vowel teams'],
  [99, 110, 'Suffixes and prefixes'],
  [111, 128, 'More spellings and word parts'],
].map((entry) => Object.freeze(entry)));
