export interface Sticker { id: string; emoji: string; label: string }

const s = (id: string, emoji: string, label: string): Sticker => ({ id, emoji, label });

/** Sticker book, earned in this order (no randomness). */
export const STICKERS: Sticker[] = [
  s('star', '⭐', 'Star'),
  s('rainbow', '\u{1F308}', 'Rainbow'),
  s('sun', '☀️', 'Sun'),
  s('moon', '\u{1F319}', 'Moon'),
  s('rocket', '\u{1F680}', 'Rocket'),
  s('planet', '\u{1FA90}', 'Planet'),
  s('dolphin', '\u{1F42C}', 'Dolphin'),
  s('whale', '\u{1F433}', 'Whale'),
  s('lion', '\u{1F981}', 'Lion'),
  s('panda', '\u{1F43C}', 'Panda'),
  s('koala', '\u{1F428}', 'Koala'),
  s('frog', '\u{1F438}', 'Frog'),
  s('giraffe', '\u{1F992}', 'Giraffe'),
  s('elephant', '\u{1F418}', 'Elephant'),
  s('penguin', '\u{1F427}', 'Penguin'),
  s('ladybird', '\u{1F41E}', 'Ladybird'),
  s('bee', '\u{1F41D}', 'Bee'),
  s('watermelon', '\u{1F349}', 'Watermelon'),
  s('strawberry', '\u{1F353}', 'Strawberry'),
  s('apple', '\u{1F34E}', 'Apple'),
  s('cupcake', '\u{1F9C1}', 'Cupcake'),
  s('cookie', '\u{1F36A}', 'Cookie'),
  s('balloon', '\u{1F388}', 'Balloon'),
  s('paint', '\u{1F3A8}', 'Paints'),
  s('music', '\u{1F3B5}', 'Music'),
  s('gift', '\u{1F381}', 'Present'),
  s('trophy', '\u{1F3C6}', 'Cup'),
  s('crown', '\u{1F451}', 'Crown'),
  s('gem', '\u{1F48E}', 'Jewel'),
  s('earth', '\u{1F30D}', 'Earth'),
];
