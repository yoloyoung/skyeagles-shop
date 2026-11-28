import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Package,
  Ruler,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { productsQuery } from '@/components/storefront';
import { submitOrder } from '@/lib/store.functions';
import {
  calculateOrder,
  getPromoPricing,
  money,
  paymentLabels,
  type CartItem,
  type Payments,
} from '@/lib/store';

function cleanTitle(title: string) {
  return title.replace(/[⚡🔥‼️❗️✅💥]+/g, '').trim();
}

export const Route = createFileRoute('/product/$id')({
  loader: async ({ context, params }) => {
    const products = await context.queryClient.ensureQueryData(productsQuery);
    const exists = products.some(p => p.id === params.id && !p.is_sample);
    if (!exists) throw notFound();
  },
  head: ({ params, loaderData }) => ({
    meta: [
      { title: `Товар — Skyeagles Shop` },
      { name: 'robots', content: 'index,follow' },
    ],
  }),
  component: ProductDetailPage,
});

function ProductDetailPage() {
  const { id } = Route.useParams();
  const { data: products } = useSuspenseQuery(productsQuery);
  const product = products.find(p => p.id === id && !p.is_sample);

  const [photo, setPhoto] = useState(0);
  const [size, setSize] = useState('');
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  useEffect(() => {
    if (product) {
      setSize(product.sizes[0] ?? '');
      setPhoto(0);
      document.title = `${cleanTitle(product.title)} — Skyeagles Shop`;
    }
  }, [product]);

  if (!product) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-black">Товар не знайдено</h1>
        <Link to="/" className="mt-4 underline font-bold">
          Повернутися в каталог
        </Link>
      </div>
    );
  }

  const images = (product.images ?? []).filter(Boolean);
  const activeImage = images[photo] || images[0] || '';
  const pricing = getPromoPricing(product.price);
  const cleanedTitle = cleanTitle(product.title);

  // JSON-LD мікророзмітка Product для Google Merchant Center (автоматичне оновлення цін)
  const jsonLd = {
    '@context': 'https://schema.org/',
    '@type': 'Product',
    name: cleanedTitle,
    image: images,
    description: product.description,
    sku: product.id,
    brand: {
      '@type': 'Brand',
      name: 'Skyeagles',
    },
    offers: {
      '@type': 'Offer',
      url: typeof window !== 'undefined' ? window.location.href : '',
      priceCurrency: 'UAH',
      price: String(pricing.finalPrice),
      availability:
        product.type === 'stock'
          ? 'https://schema.org/InStock'
          : 'https://schema.org/PreOrder',
      itemCondition: 'https://schema.org/NewCondition',
    },
  };

  return (
    <div className="min-h-screen bg-white text-zinc-950 flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="store-shell flex-1 flex flex-col">
        <header className="header">
          <Link to="/" className="wordmark" aria-label="Skyeagles Shop">
            <div className="flex items-center gap-2 sm:gap-3.5 min-w-0">
              <img
                src="/1.png"
                alt="Skyeagles Shop"
                className="h-11 w-11 sm:h-16 sm:w-16 object-contain shrink-0"
              />
              <div className="flex flex-col leading-none min-w-0">
                <span
                  className="text-lg sm:text-2xl font-black tracking-tight text-zinc-950 truncate"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Skyeagles
                </span>
                <span className="text-[9px] sm:text-[11px] font-extrabold uppercase tracking-[0.18em] text-zinc-500 mt-1">
                  SHOP · UA / WW
                </span>
              </div>
            </div>
          </Link>

          <Link
            to="/"
            className="social-link interactive-btn text-sm font-bold bg-zinc-950 text-white hover:bg-zinc-800 px-4 py-2.5 rounded-xl inline-flex items-center gap-2"
          >
            <ArrowLeft size={16} />
            <span>Весь каталог</span>
          </Link>
        </header>

        <main className="py-6 sm:py-10 flex-1">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
            {/* Фото */}
            <div className="space-y-3">
              <div className="w-full aspect-[4/5] max-h-[560px] bg-zinc-100 rounded-2xl overflow-hidden border border-zinc-200/80 flex items-center justify-center p-3">
                {activeImage && (
                  <img
                    src={activeImage}
                    alt={cleanedTitle}
                    className="w-full h-full object-contain"
                  />
                )}
              </div>

              {images.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {images.map((img, idx) => (
                    <button
                      key={`${img}-${idx}`}
                      type="button"
                      onClick={() => setPhoto(idx)}
                      className={`w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border-2 bg-zinc-100 transition ${
                        photo === idx
                          ? 'border-zinc-950 opacity-100'
                          : 'border-transparent opacity-60 hover:opacity-100'
                      }`}
                    >
                      <img src={img} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Інформація та покупка */}
            <div className="space-y-6">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                  <span className="status-dot" />
                  {product.category} ·{' '}
                  {product.type === 'stock'
                    ? 'В наявності в Україні (відправка 1–2 дні)'
                    : 'Під замовлення (13–18 днів)'}
                </div>
                <h1 className="text-2xl sm:text-3xl font-black uppercase text-zinc-950 mt-2 leading-tight">
                  {cleanedTitle}
                </h1>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-100 rounded-2xl px-5 py-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-600">
                    {pricing.isPromo ? 'Акційна ціна' : 'Ціна'}
                  </span>
                  {pricing.isPromo && (
                    <span className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-black text-white">
                      −{pricing.badgeDiscount} грн
                    </span>
                  )}
                </div>
                <div className="flex items-baseline gap-3 ml-auto">
                  {pricing.isPromo && (
                    <span className="text-base font-bold text-zinc-400 line-through">
                      {money(pricing.oldPrice)}
                    </span>
                  )}
                  <span className="text-3xl font-black text-red-600 tracking-tight">
                    {money(pricing.finalPrice)}
                  </span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-zinc-800">
                    Обери розмір
                  </span>
                  <span className="text-xs font-semibold text-emerald-700">
                    Менеджер уточнить заміри
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {product.sizes.map(s => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSize(s)}
                      className={`min-w-[52px] h-12 px-4 rounded-xl border-2 text-sm font-black transition ${
                        size === s
                          ? 'bg-zinc-950 text-white border-zinc-950'
                          : 'bg-white text-zinc-950 border-zinc-300 hover:border-zinc-900'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <Button
                size="lg"
                disabled={!size}
                onClick={() => setCheckoutOpen(true)}
                className="w-full h-14 text-base font-extrabold rounded-xl shadow-md"
              >
                Оформити замовлення
                <ArrowRight />
              </Button>

              <div className="bg-zinc-50 border border-zinc-200/80 rounded-2xl p-4 sm:p-5">
                <h2 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-zinc-900 mb-2">
                  Опис та характеристики
                </h2>
                <p className="text-sm sm:text-base font-medium text-zinc-800 leading-relaxed whitespace-pre-line">
                  {product.description}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-zinc-700">
                <div className="rounded-xl border border-zinc-200 p-3.5 flex items-start gap-2.5">
                  <Truck className="shrink-0 text-zinc-950 mt-0.5" size={18} />
                  <div>
                    <strong className="text-zinc-950 block font-extrabold">
                      Доставка Новою Поштою
                    </strong>
                    1–2 дні по Україні.{' '}
                    <Link to="/delivery" className="underline font-semibold">
                      Детальніше
                    </Link>
                  </div>
                </div>
                <div className="rounded-xl border border-zinc-200 p-3.5 flex items-start gap-2.5">
                  <ShieldCheck className="shrink-0 text-zinc-950 mt-0.5" size={18} />
                  <div>
                    <strong className="text-zinc-950 block font-extrabold">
                      Обмін та повернення 14 днів
                    </strong>
                    Післяплата з передоплатою 150 грн.{' '}
                    <Link to="/returns" className="underline font-semibold">
                      Умови
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>

        <footer className="footer text-sm font-medium mt-12">
          <div>
            <strong className="text-zinc-950 font-extrabold">© 2026 Skyeagles Shop</strong>
            <br />
            <span className="inline-block mt-1 text-zinc-600">Твій стиль. Твої правила.</span>
          </div>
          <div className="footer-links font-semibold flex flex-wrap gap-x-5 gap-y-2">
            <Link to="/delivery">Оплата і доставка</Link>
            <Link to="/returns">Обмін та повернення</Link>
            <Link to="/contacts">Контакти</Link>
            <Link to="/privacy">Оферта та конфіденційність</Link>
            <a href="https://t.me/EaglesSalesUA" target="_blank" rel="noreferrer">
              Telegram <ArrowUpRight size={12} className="inline" />
            </a>
            <a href="https://www.instagram.com/skyeagles.shop/" target="_blank" rel="noreferrer">
              Instagram <ArrowUpRight size={12} className="inline" />
            </a>
          </div>
        </footer>
      </div>

      <DirectCheckoutModal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        items={[{ product, size, quantity: 1 }]}
      />
    </div>
  );
}

function DirectCheckoutModal({
  open,
  onClose,
  items,
}: {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
}) {
  const sendOrder = useServerFn(submitOrder);
  const [payments, setPayments] = useState<Payments>({ stock: 'cod', preorder: 'half' });
  const [customer, setCustomer] = useState({
    name: '',
    phone: '+380',
    city: '',
    branch: '',
    social: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [orderId, setOrderId] = useState('');
  const [requestId, setRequestId] = useState('');

  useEffect(() => {
    if (open) {
      setRequestId(crypto.randomUUID());
      setOrderId('');
      setError('');
    }
  }, [open]);

  const totals = calculateOrder(items, payments);

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="checkout-modal relative [&>button:last-child]:hidden">
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрити"
          className="fixed sm:absolute top-3.5 right-3.5 z-50 h-11 w-11 rounded-full bg-zinc-950/85 text-white flex items-center justify-center"
        >
          <X className="w-6 h-6" />
        </button>

        {orderId ? (
          <div className="success-state">
            <div className="success-icon">
              <Check size={32} />
            </div>
            <DialogTitle className="text-2xl font-black uppercase">Замовлення прийнято!</DialogTitle>
            <DialogDescription className="text-base font-medium text-zinc-700 max-w-md">
              Менеджер скоро зв’яжеться з тобою, уточнить заміри та підтвердить відправку.
            </DialogDescription>
            <p className="text-sm font-bold text-zinc-500">Номер заявки: #{orderId.slice(0, 8)}</p>
            <Button className="h-12 px-6 text-base font-extrabold rounded-xl" onClick={onClose}>
              Готово <ArrowRight />
            </Button>
          </div>
        ) : (
          <div>
            <DialogTitle className="text-xl sm:text-2xl font-black uppercase text-zinc-950 pr-10">
              Оформлення замовлення
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm font-medium text-zinc-600 mt-0.5">
              Відправка Новою Поштою · Оплата після підтвердження менеджером
            </DialogDescription>

            <form
              className="mt-4 space-y-4"
              onSubmit={async e => {
                e.preventDefault();
                if (busy) return;
                setBusy(true);
                setError('');
                try {
                  const res = await sendOrder({
                    data: {
                      requestId,
                      items: items.map(i => ({
                        id: i.product.id,
                        size: i.size,
                        quantity: i.quantity,
                      })),
                      payments,
                      customer,
                    },
                  });
                  setOrderId(res.id);
                  if (typeof window !== 'undefined' && typeof (window as any).gtag === 'function') {
                    (window as any).gtag('event', 'purchase', {
                      transaction_id: res.id,
                      value: totals.total,
                      currency: 'UAH',
                    });
                  }
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Помилка оформлення');
                } finally {
                  setBusy(false);
                }
              }}
            >
              {totals.stock > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(['cod', 'advance'] as const).map(p => (
                    <label
                      className="payment-choice !mt-0 !p-3 text-xs sm:text-sm font-semibold"
                      key={p}
                    >
                      <input
                        type="radio"
                        name="stockPayment"
                        checked={payments.stock === p}
                        onChange={() => setPayments(prev => ({ ...prev, stock: p }))}
                      />
                      <span>{paymentLabels[p]}</span>
                    </label>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(
                  [
                    { key: 'name', label: 'Прізвище та Ім’я', placeholder: 'Іваненко Іван' },
                    { key: 'phone', label: 'Телефон', placeholder: '+380 XX XXX XX XX' },
                    { key: 'city', label: 'Місто / Селище', placeholder: 'Львів' },
                    { key: 'branch', label: 'Відділення / Поштомат НП', placeholder: '№ відділення' },
                    { key: 'social', label: 'Telegram або Instagram', placeholder: '@username' },
                  ] as const
                ).map(f => (
                  <label
                    key={f.key}
                    className={`field text-xs font-bold text-zinc-700 ${
                      f.key === 'social' ? 'sm:col-span-2' : ''
                    }`}
                  >
                    {f.label}
                    <input
                      required
                      className="text-sm sm:text-base !py-2.5 !px-3"
                      type={f.key === 'phone' ? 'tel' : 'text'}
                      placeholder={f.placeholder}
                      pattern={f.key === 'phone' ? '\\+380[0-9]{9}' : undefined}
                      maxLength={f.key === 'phone' ? 13 : 120}
                      value={customer[f.key]}
                      onChange={e => {
                        let val = e.target.value;
                        if (f.key === 'phone') {
                          const digits = val.replace(/\D/g, '');
                          val =
                            '+380' +
                            (digits.startsWith('380') ? digits.slice(3) : digits).slice(0, 9);
                        }
                        setCustomer(prev => ({ ...prev, [f.key]: val }));
                      }}
                    />
                  </label>
                ))}
              </div>

              <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-950">
                <Ruler className="shrink-0 mt-0.5 text-emerald-700" size={16} />
                <span>
                  Менеджер зв’яжеться з вами, уточнить заміри та надішле реквізити для підтвердження
                  замовлення.
                </span>
              </div>

              {error && <p className="error-text text-sm font-bold">{error}</p>}

              <div className="pt-2 border-t border-zinc-200">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-sm font-extrabold uppercase text-zinc-800">Разом</span>
                  <span className="text-2xl font-black text-red-600">{money(totals.total)}</span>
                </div>
                <Button
                  type="submit"
                  size="lg"
                  disabled={busy}
                  className="w-full h-12 text-base font-extrabold rounded-xl"
                >
                  {busy ? 'Оформлюємо…' : 'Підтвердити замовлення'} <ArrowRight />
                </Button>
              </div>
            </form>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}