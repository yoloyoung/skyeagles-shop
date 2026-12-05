import type { Database } from '@/integrations/supabase/types';

export type Product = Database['public']['Tables']['products']['Row'];
export type CartItem = { product: Product; size: string; quantity: number };
export type Payments = {
  stock: 'advance' | 'full';
  preorder: 'half' | 'full';
};

export const categoryGroups: Record<string, string[]> = {
  'Верхній одяг': ['Пуховик', 'Бомбер', 'Жилетка', 'Вітровка', 'Куртка'],
  'Кофти та светри': [
    'Худі / Зіп-худі',
    'Світшот',
    'Светр',
    'Лонгслів',
    'Полузамок',
    'Кардиган',
    'Термобілизна',
    'Футболка',
  ],
  Низ: ['Джинси', 'Спортивні штани', 'Шорти', 'Штани', 'Нейлонові штани'],
  Взуття: ['Кросівки', 'Ботинки', 'Тапки'],
  Аксесуари: [
    'Рюкзак',
    'Сумка',
    'Годинник',
    'Ремінь',
    'Окуляри',
    'Рукавиці',
    'Шапка',
    'Кепка',
    'Баф',
  ],
};

export const groupNames = ['Всі товари', ...Object.keys(categoryGroups)] as const;

export const categories = [
  'Всі товари',
  ...Object.values(categoryGroups).flat(),
];

export const money = (value: number) => `${new Intl.NumberFormat('uk-UA').format(value)} грн`;
export const typeLabel = (type: string) =>
  type === 'stock' ? 'Наявність в Україні' : 'Під замовлення';

/**
 * Нормалізація тексту для пошуку: зводить кириличні двійники (а, с, е, і, о, р, х, у, к, м, т, н, в)
 * до латиниці, щоб товари з антибан-літерами з Instagram (наприклад "Vеsсаrtеs") завжди знаходились.
 */
const HOMOGLYPHS_MAP: Record<string, string> = {
  а: 'a',
  в: 'b',
  с: 'c',
  е: 'e',
  є: 'e',
  і: 'i',
  ї: 'i',
  к: 'k',
  м: 'm',
  н: 'h',
  о: 'o',
  р: 'p',
  т: 't',
  у: 'y',
  х: 'x',
  ё: 'e',
  ы: 'i',
  э: 'e',
};

export function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[авсенкімортхухёыэєії]/g, ch => HOMOGLYPHS_MAP[ch] ?? ch)
    .replace(/\s+/g, ' ')
    .trim();
}

export const PRICE_ANCHOR_PROMO = {
  enabled: true,
  minPercent: 20,
  maxPercent: 35,
} as const;

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Повертає реалістичну знижку від 20% до 35%, прив'язану до ID товару (або ціни).
 * Фінальна ціна залишається реальною ціною товару, а перекреслена стара ціна
 * розраховується так, щоб знижка становила рівно N% і була красиво округлена.
 */
export function getPromoPricing(basePrice: number, seed?: string) {
  if (!PRICE_ANCHOR_PROMO.enabled || basePrice <= 0) {
    return {
      isPromo: false,
      oldPrice: basePrice,
      finalPrice: basePrice,
      discountPercent: 0,
      badgeDiscount: 0,
    };
  }

  const hash = hashSeed(seed || String(basePrice));
  const span = PRICE_ANCHOR_PROMO.maxPercent - PRICE_ANCHOR_PROMO.minPercent + 1;
  const discountPercent = PRICE_ANCHOR_PROMO.minPercent + (hash % span);

  const rawOld = basePrice / (1 - discountPercent / 100);
  const roundedOld = Math.max(basePrice + 100, Math.round(rawOld / 50) * 50);
  const actualPercent = Math.min(
    35,
    Math.max(20, Math.round(((roundedOld - basePrice) / roundedOld) * 100)),
  );

  return {
    isPromo: true,
    oldPrice: roundedOld,
    finalPrice: basePrice,
    discountPercent: actualPercent,
    badgeDiscount: roundedOld - basePrice,
  };
}

export function calculateOrder(items: CartItem[], payments: Payments) {
  const stock = items
    .filter(i => i.product.type === 'stock')
    .reduce(
      (sum, i) => sum + getPromoPricing(i.product.price, i.product.id).finalPrice * i.quantity,
      0,
    );
  const preorder = items
    .filter(i => i.product.type === 'preorder')
    .reduce(
      (sum, i) => sum + getPromoPricing(i.product.price, i.product.id).finalPrice * i.quantity,
      0,
    );

  const discount = preorder > 0 && payments.preorder === 'full' ? Math.min(150, preorder) : 0;
  const total = stock + preorder - discount;

  let stockAdvance = 0;
  if (stock > 0) {
    stockAdvance = payments.stock === 'full' ? stock : Math.min(150, stock);
  }

  const preorderAdvance =
    payments.preorder === 'full' ? preorder - discount : Math.round(preorder * 0.5);

  const advance = stockAdvance + preorderAdvance;
  return { stock, preorder, discount, total, advance, balance: Math.max(0, total - advance) };
}

export const paymentLabels = {
  advance: 'Накладний платіж по передоплаті (150 грн зараз, решта на НП)',
  half: 'Передоплата 50% зараз + решта по прибуттю',
  full: 'Повна оплата 100%',
};

export const PHONE_COUNTRIES = [
  { code: 'UA', flag: '🇺🇦', name: 'Україна', dial: '+380', digits: 9, placeholder: '67 123 45 67' },
  { code: 'PL', flag: '🇵🇱', name: 'Польща', dial: '+48', digits: 9, placeholder: '512 345 678' },
  { code: 'DE', flag: '🇩🇪', name: 'Німеччина', dial: '+49', digits: 10, placeholder: '151 2345678' },
  { code: 'CZ', flag: '🇨🇿', name: 'Чехія', dial: '+420', digits: 9, placeholder: '601 123 456' },
  { code: 'GB', flag: '🇬🇧', name: 'Велика Британія', dial: '+44', digits: 10, placeholder: '7400 123456' },
  { code: 'US', flag: '🇺🇸', name: 'США / Канада', dial: '+1', digits: 10, placeholder: '202 555 0143' },
  { code: 'SK', flag: '🇸🇰', name: 'Словаччина', dial: '+421', digits: 9, placeholder: '912 123 456' },
  { code: 'RO', flag: '🇷🇴', name: 'Румунія', dial: '+40', digits: 9, placeholder: '712 034 567' },
  { code: 'MD', flag: '🇲🇩', name: 'Молдова', dial: '+373', digits: 8, placeholder: '621 12 345' },
  { code: 'IT', flag: '🇮🇹', name: 'Італія', dial: '+39', digits: 10, placeholder: '312 345 6789' },
  { code: 'ES', flag: '🇪🇸', name: 'Іспанія', dial: '+34', digits: 9, placeholder: '612 34 56 78' },
] as const;

export function validateFullName(raw: string): string | null {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'Вкажіть прізвище та ім’я отримувача';

  const parts = cleaned.split(' ');
  if (parts.length < 2) {
    return 'Введіть і прізвище, і ім’я через пробіл (наприклад: Шевченко Тарас)';
  }

  for (const part of parts) {
    if (part.length < 2) {
      return 'Кожне слово у ПІБ має містити щонайменше 2 літери (наприклад: Шевченко Тарас)';
    }
    if (!/^[А-Яа-яІіЇїЄєҐґA-Za-z'’-]+$/.test(part)) {
      return 'ПІБ може містити лише літери, дефіс або апостроф (без цифр і символів)';
    }
    if (/(.)\1{2,}/i.test(part)) {
      return 'Перевірте правильність написання прізвища та імені (наприклад: Шевченко Тарас)';
    }
    if (part.length >= 4 && !/[аеєиіїоуюяaeiouy]/i.test(part)) {
      return 'Схоже на випадковий набір літер. Введіть реальні прізвище та ім’я (наприклад: Коваленко Максим)';
    }
  }

  return null;
}