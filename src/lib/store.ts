import type { Database } from '@/integrations/supabase/types';

export type Product = Database['public']['Tables']['products']['Row'];
export type CartItem = { product: Product; size: string; quantity: number };
export type Payments = {
  stock: 'cod' | 'advance' | 'full';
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

export const PRICE_ANCHOR_PROMO = {
  enabled: true,
  markup: 500,   // +500 грн до базової ціни (перекреслена стара ціна: 1400 -> 1900)
  discount: 500, // −500 грн на бейджі (фінальна ціна залишається 1400)
} as const;

export function getPromoPricing(basePrice: number) {
  if (!PRICE_ANCHOR_PROMO.enabled) {
    return {
      isPromo: false,
      oldPrice: basePrice,
      finalPrice: basePrice,
      badgeDiscount: 0,
    };
  }
  const oldPrice = basePrice + PRICE_ANCHOR_PROMO.markup;
  const finalPrice = Math.max(1, oldPrice - PRICE_ANCHOR_PROMO.discount);
  return {
    isPromo: true,
    oldPrice,
    finalPrice,
    badgeDiscount: PRICE_ANCHOR_PROMO.discount,
  };
}

export function calculateOrder(items: CartItem[], payments: Payments) {
  const stock = items
    .filter(i => i.product.type === 'stock')
    .reduce((sum, i) => sum + getPromoPricing(i.product.price).finalPrice * i.quantity, 0);
  const preorder = items
    .filter(i => i.product.type === 'preorder')
    .reduce((sum, i) => sum + getPromoPricing(i.product.price).finalPrice * i.quantity, 0);

  const discount = preorder > 0 && payments.preorder === 'full' ? Math.min(150, preorder) : 0;
  const total = stock + preorder - discount;

  let stockAdvance = 0;
  if (stock > 0) {
    if (payments.stock === 'advance') {
      stockAdvance = Math.min(150, stock);
    } else if (payments.stock === 'full') {
      stockAdvance = stock;
    } else {
      stockAdvance = 0;
    }
  }

  const preorderAdvance =
    payments.preorder === 'full' ? preorder - discount : Math.round(preorder * 0.5);

  const advance = stockAdvance + preorderAdvance;
  return { stock, preorder, discount, total, advance, balance: Math.max(0, total - advance) };
}

export const paymentLabels = {
  cod: 'Накладний платіж (оплата при отриманні на НП)',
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