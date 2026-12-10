import { ArabicLetterLesson, LESSON_MAX_LEVEL } from './ArabicLetterLesson';
import { ArabicPlacement, PLACEMENT_SKILL } from './ArabicPlacement';
import { ArabicSounds, SOUNDS_MAX_LEVEL } from './ArabicSounds';
import { FORMS_MAX_LEVEL, LetterFormsMatch } from './LetterFormsMatch';
import { register } from './types';

/** Registers every activity; imported once at app start. */
register({
  id: 'arabic.lesson', area: 'arabic', skillId: 'arabic.letters', maxLevel: LESSON_MAX_LEVEL, icon: 'ب',
  titleClip: { text: 'Arabic letters', lang: 'en' }, reviewPrefix: 'ar:', component: ArabicLetterLesson,
});
register({
  id: 'arabic.forms', area: 'arabic', skillId: 'arabic.forms', maxLevel: FORMS_MAX_LEVEL, icon: '\u{1F9E9}',
  titleClip: { text: 'Letter shapes', lang: 'en' }, component: LetterFormsMatch,
});
register({
  id: 'arabic.sounds', area: 'arabic', skillId: 'arabic.harakat', maxLevel: SOUNDS_MAX_LEVEL, icon: '\u{1F442}',
  titleClip: { text: 'Letter sounds', lang: 'en' }, component: ArabicSounds,
});
register({
  id: 'arabic.placement', area: 'arabic', skillId: PLACEMENT_SKILL, maxLevel: 1, icon: '\u{1F50D}',
  titleClip: { text: 'Which letters do you know?', lang: 'en' }, placement: true, component: ArabicPlacement,
});
