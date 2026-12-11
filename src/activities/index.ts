import { ArabicLetterLesson, LESSON_MAX_LEVEL } from './ArabicLetterLesson';
import { ArabicPlacement, PLACEMENT_SKILL } from './ArabicPlacement';
import { ArabicSounds, SOUNDS_MAX_LEVEL } from './ArabicSounds';
import { FORMS_MAX_LEVEL, LetterFormsMatch } from './LetterFormsMatch';
import { TRACE_MAX_LEVEL, TRACE_PREFIX, TraceArabic, TraceDigits, TraceLatin } from './Tracing';
import { MAX_GAME_LEVEL } from './levels';
import { ListenDo } from './ListenDo';
import { Pairs } from './Pairs';
import { Sequence } from './Sequence';
import { StopGo } from './StopGo';
import { WhatsMissing } from './WhatsMissing';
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
  titleClip: { text: 'Trace Arabic letters', lang: 'en' }, reviewPrefix: TRACE_PREFIX.arabic, teaches: 'ar', component: TraceArabic,
});
register({
  id: 'write.trace.latin', area: 'write', skillId: 'write.latin', maxLevel: TRACE_MAX_LEVEL, icon: 'a',
  titleClip: { text: 'Trace English letters', lang: 'en' }, reviewPrefix: TRACE_PREFIX.latin, teaches: 'en', component: TraceLatin,
});
register({
  id: 'write.trace.digits', area: 'write', skillId: 'write.digits', maxLevel: TRACE_MAX_LEVEL, icon: '3',
  titleClip: { text: 'Trace numbers', lang: 'en' }, reviewPrefix: TRACE_PREFIX.digits, component: TraceDigits,
});
// Memory and focus: skill id = activity id (the parent page reads `memory.sequence`: longest sequence = level + 1).
register({
  id: 'memory.sequence', area: 'memory', skillId: 'memory.sequence', maxLevel: MAX_GAME_LEVEL, icon: '\u{1F4A1}',
  titleClip: { text: 'Remember the order', lang: 'en' }, component: Sequence,
});
register({
  id: 'memory.pairs', area: 'memory', skillId: 'memory.pairs', maxLevel: MAX_GAME_LEVEL, icon: '\u{1F0CF}',
  titleClip: { text: 'Memory pairs', lang: 'en' }, component: Pairs,
});
register({
  id: 'memory.missing', area: 'memory', skillId: 'memory.missing', maxLevel: MAX_GAME_LEVEL, icon: '\u{1F648}',
  titleClip: { text: "What's missing?", lang: 'en' }, component: WhatsMissing,
});
register({
  id: 'focus.stopgo', area: 'memory', skillId: 'focus.stopgo', maxLevel: MAX_GAME_LEVEL, icon: '\u{1F63A}',
  titleClip: { text: 'Stop and go', lang: 'en' }, component: StopGo,
});
register({
  id: 'memory.listendo', area: 'memory', skillId: 'multistep.listen', maxLevel: MAX_GAME_LEVEL, icon: '\u{1F442}',
  titleClip: { text: 'Listen and do', lang: 'en' }, followsFirstLang: true, component: ListenDo,
});
