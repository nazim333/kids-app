export interface Piece {
  id: string;
  emoji: string;
  tier: number;
  label: { en: string; ar: string };
  /** Drawn as original inline SVG instead of the emoji (the emoji is a fallback). */
  art?: 'maqam';
}

const p = (id: string, emoji: string, tier: number, en: string, ar: string, art?: Piece['art']): Piece =>
  art ? { id, emoji, tier, label: { en, ar }, art } : { id, emoji, tier, label: { en, ar } };

/**
 * Island building pieces, offered lowest tier first in this order.
 * Tier 1 plants, 2 animals, 3 houses and garden things, 4 buildings, 5 boats and landmarks.
 */
export const PIECES: Piece[] = [
  // Tier 1: plants
  p('palm', '\u{1F334}', 1, 'Palm tree', 'نخلة'),
  p('tree', '\u{1F333}', 1, 'Tree', 'شجرة'),
  p('pine', '\u{1F332}', 1, 'Pine tree', 'شجرة صنوبر'),
  p('sunflower', '\u{1F33B}', 1, 'Sunflower', 'عباد الشمس'),
  p('tulip', '\u{1F337}', 1, 'Tulip', 'زهرة التوليب'),
  p('rose', '\u{1F339}', 1, 'Rose', 'وردة'),
  p('blossom', '\u{1F338}', 1, 'Blossom', 'زهرة'),
  p('hibiscus', '\u{1F33A}', 1, 'Hibiscus', 'كركديه'),
  p('daisy', '\u{1F33C}', 1, 'Yellow flower', 'زهرة صفراء'),
  p('cactus', '\u{1F335}', 1, 'Cactus', 'صبار'),
  p('herb', '\u{1F33F}', 1, 'Herbs', 'أعشاب'),
  p('clover', '\u{1F340}', 1, 'Clover', 'نفل'),
  p('mushroom', '\u{1F344}', 1, 'Mushroom', 'فطر'),
  p('seedling', '\u{1F331}', 1, 'Little plant', 'نبتة صغيرة'),
  // Tier 2: animals
  p('fennec', '\u{1F98A}', 2, 'Fennec fox', 'فنك'),
  p('camel', '\u{1F42A}', 2, 'Camel', 'جمل'),
  p('cat', '\u{1F408}', 2, 'Cat', 'قطة'),
  p('dog', '\u{1F415}', 2, 'Dog', 'كلب'),
  p('rabbit', '\u{1F407}', 2, 'Rabbit', 'أرنب'),
  p('sheep', '\u{1F411}', 2, 'Sheep', 'خروف'),
  p('goat', '\u{1F410}', 2, 'Goat', 'ماعز'),
  p('horse', '\u{1F40E}', 2, 'Horse', 'حصان'),
  p('chicken', '\u{1F414}', 2, 'Chicken', 'دجاجة'),
  p('duck', '\u{1F986}', 2, 'Duck', 'بطة'),
  p('turtle', '\u{1F422}', 2, 'Turtle', 'سلحفاة'),
  p('butterfly', '\u{1F98B}', 2, 'Butterfly', 'فراشة'),
  p('hedgehog', '\u{1F994}', 2, 'Hedgehog', 'قنفذ'),
  p('owl', '\u{1F989}', 2, 'Owl', 'بومة'),
  // Tier 3: houses and garden things
  p('house', '\u{1F3E0}', 3, 'House', 'بيت'),
  p('garden-house', '\u{1F3E1}', 3, 'House with a garden', 'بيت بحديقة'),
  p('hut', '\u{1F6D6}', 3, 'Hut', 'كوخ'),
  p('tent', '⛺', 3, 'Tent', 'خيمة'),
  p('fountain', '⛲', 3, 'Fountain', 'نافورة'),
  p('bench', '\u{1FA91}', 3, 'Chair', 'كرسي'),
  p('mailbox', '\u{1F4EB}', 3, 'Letter box', 'صندوق البريد'),
  p('bicycle', '\u{1F6B2}', 3, 'Bicycle', 'دراجة'),
  p('slide', '\u{1F6DD}', 3, 'Slide', 'زحليقة'),
  p('carousel', '\u{1F3A0}', 3, 'Carousel', 'دوامة الخيل'),
  p('kite', '\u{1FA81}', 3, 'Kite', 'طائرة ورقية'),
  p('basket', '\u{1F9FA}', 3, 'Picnic basket', 'سلة'),
  // Tier 4: buildings
  p('mosque', '\u{1F54C}', 4, 'Mosque', 'مسجد'),
  p('school', '\u{1F3EB}', 4, 'School', 'مدرسة'),
  p('hospital', '\u{1F3E5}', 4, 'Hospital', 'مستشفى'),
  p('shop', '\u{1F3EA}', 4, 'Shop', 'دكان'),
  p('market', '\u{1F3EC}', 4, 'Market', 'سوق'),
  p('post-office', '\u{1F3E4}', 4, 'Post office', 'مكتب البريد'),
  p('castle', '\u{1F3F0}', 4, 'Castle', 'قلعة'),
  p('stadium', '\u{1F3DF}️', 4, 'Stadium', 'ملعب'),
  p('museum', '\u{1F3DB}️', 4, 'Museum', 'متحف'),
  p('fire-engine', '\u{1F692}', 4, 'Fire engine', 'سيارة إطفاء'),
  p('bus', '\u{1F68C}', 4, 'Bus', 'حافلة'),
  p('ferris-wheel', '\u{1F3A1}', 4, 'Big wheel', 'عجلة دوارة'),
  // Tier 5: boats and landmarks
  p('sailboat', '⛵', 5, 'Sailing boat', 'قارب شراعي'),
  p('canoe', '\u{1F6F6}', 5, 'Canoe', 'زورق'),
  p('speedboat', '\u{1F6A4}', 5, 'Speedboat', 'قارب سريع'),
  p('ship', '\u{1F6A2}', 5, 'Ship', 'سفينة'),
  p('anchor', '⚓', 5, 'Anchor', 'مرساة'),
  p('balloon', '\u{1F388}', 5, 'Balloon', 'بالون'),
  p('maqam-echahid', '\u{1F3DB}️', 5, 'Maqam Echahid', 'مقام الشهيد', 'maqam'),
  p('sidi-mcid-bridge', '\u{1F309}', 5, "Sidi M'Cid bridge", 'جسر سيدي مسيد'),
  p('sahara', '\u{1F3DC}️', 5, 'Sahara dunes', 'كثبان الصحراء'),
  p('djurdjura', '⛰️', 5, 'Djurdjura mountains', 'جبال جرجرة'),
  p('rainbow', '\u{1F308}', 5, 'Rainbow', 'قوس قزح'),
  p('helicopter', '\u{1F681}', 5, 'Helicopter', 'مروحية'),
];

export const pieceById = (id: string): Piece | undefined => PIECES.find((x) => x.id === id);
