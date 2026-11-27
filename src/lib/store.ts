import type { Database } from '@/integrations/supabase/types';

export type Product = Database['public']['Tables']['products']['Row'];
export type CartItem = { product: Product; size: string; quantity: number };
export type Payments = { stock: 'cod' | 'advance'; preorder: 'half' | 'full' };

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
export const BLACK_FRIDAY_PROMO = {
  enabled: true, // через 3 дні постав false, щоб повернути старі ціни
  markup: 350,   // +350 грн до базової ціни (перечеркнута)
  discount: 500, // -500 грн на бейджі (по факту -150 грн від твоєї бази)
} as const;

export function getPromoPricing(basePrice: number) {
  if (!BLACK_FRIDAY_PROMO.enabled) {
    return {
      isPromo: false,
      oldPrice: basePrice,
      finalPrice: basePrice,
      badgeDiscount: 0,
    };
  }
  const oldPrice = basePrice + BLACK_FRIDAY_PROMO.markup;
  const finalPrice = Math.max(1, oldPrice - BLACK_FRIDAY_PROMO.discount);
  return {
    isPromo: true,
    oldPrice,
    finalPrice,
    badgeDiscount: BLACK_FRIDAY_PROMO.discount,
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
  const advance =
    (stock > 0 && payments.stock === 'advance' ? Math.min(150, stock) : 0) +
    (payments.preorder === 'full' ? preorder - discount : Math.round(preorder * 0.5));
  return { stock, preorder, discount, total, advance, balance: total - advance };
}

export const paymentLabels = {
  cod: 'Накладений платіж',
  advance: 'Мінімальна передоплата 150 грн на реквізити',
  half: 'Передоплата 50% + оплата доставки по прибуттю на склад',
  full: 'Повна передоплата 100% + оплата доставки по прибуттю зі знижкою 150 грн',
};