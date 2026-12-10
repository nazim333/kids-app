import { ArabicLetterLesson, LESSON_MAX_LEVEL } from './ArabicLetterLesson';
import { ArabicPlacement, PLACEMENT_SKILL } from './ArabicPlacement';
import { ArabicSounds, SOUNDS_MAX_LEVEL } from './ArabicSounds';
import { FORMS_MAX_LEVEL, LetterFormsMatch } from './LetterFormsMatch';
import { TRACE_MAX_LEVEL, TRACE_PREFIX, TraceArabic, TraceDigits, TraceLatin } from './Tracing';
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
register({
  id: 'write.trace.arabic', area: 'write', skillId: 'write.arabic', maxLevel: TRACE_MAX_LEVEL, icon: 'ب',
  titleClip: { text: 'Trace Arabic letters', lang: 'en' }, reviewPrefix: TRACE_PREFIX.arabic, component: TraceArabic,
});
register({
  id: 'write.trace.latin', area: 'write', skillId: 'write.latin', maxLevel: TRACE_MAX_LEVEL, icon: 'a',
  titleClip: { text: 'Trace English letters', lang: 'en' }, reviewPrefix: TRACE_PREFIX.latin, component: TraceLatin,
});
register({
  id: 'write.trace.digits', area: 'write', skillId: 'write.digits', maxLevel: TRACE_MAX_LEVEL, icon: '3',
  titleClip: { text: 'Trace numbers', lang: 'en' }, reviewPrefix: TRACE_PREFIX.digits, component: TraceDigits,
});
