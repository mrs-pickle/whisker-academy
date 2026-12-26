import { BRAND } from '../../core/brand.js';
import { redirectOld } from './gate.js';

export const NOTICES = Object.freeze([
  "Created to align with UFLI Foundations' scope and sequence. The game's stories, sentences, art and audio are original and were not created or endorsed by UFLI.",
  'Andika (SIL Open Font License 1.1): the typeface used for all text.',
  'Kokoro-82M (Apache-2.0): the speech model used to make Gus the crow\'s voice clips, on the build computer.',
  'CMUdict (BSD-2-Clause): the pronunciation dictionary used to check word pronunciations.',
]);

export const NARRATION_CREDIT = BRAND.narrationCredit;

export const SOUNDS_CREDIT = 'The letter sounds were recorded by a family member, and the stretched-out words are put together from those recordings.';

export const PRIVACY_PAGE = 'privacy.html';

export function mount(el, ctx, params = {}) {
  return redirectOld('about', ctx, params);
}
