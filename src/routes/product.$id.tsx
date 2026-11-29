import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CheckoutDialog } from '@/components/checkout-form';
import { productsQuery } from '@/components/storefront';
import { getPromoPricing, money } from '@/lib/store';

function cleanTitle(title: string) {
  return title.replace(/[⚡🔥‼️❗️✅💥]+/g, '').trim();
}

export const Route = createFileRoute('/product/$id')({
  loader: async ({ context, params }) => {
    const products = await context.queryClient.ensureQueryData(productsQuery);
    const product = products.find(p => p.id === params.id && !p.is_sample);
    if (!product) throw notFound();
    return { product };
  },
  head: ({ loaderData }) => {
    const product = loaderData?.product;
    if (!product) {
      return {
        meta: [
          { title: 'Товар — Skyeagles Shop' },
          { name: 'robots', content: 'index,follow' },
        ],
      };
    }

    const title = cleanTitle(product.title);
    const pricing = getPromoPricing(product.price);
    const firstImage = (product.images ?? []).find(img => Boolean(img && img.trim())) || '';
    const availabilityText =
      product.type === 'stock' ? 'В наявності в Україні' : 'Під замовлення (13–18 днів)';
    const cleanDesc = product.description.replace(/\s+/g, ' ').trim().slice(0, 155);
    const metaDesc = `${title} — ${money(pricing.finalPrice)} (${availabilityText}). ${cleanDesc}`;

    return {
      meta: [
        { title: `${title} — купити за ${money(pricing.finalPrice)} | Skyeagles Shop` },
        { name: 'description', content: metaDesc },
        { name: 'robots', content: 'index,follow' },
        { property: 'og:title', content: `${title} — ${money(pricing.finalPrice)}` },
        { property: 'og:description', content: metaDesc },
        { property: 'og:type', content: 'product' },
        ...(firstImage ? [{ property: 'og:image', content: firstImage }] : []),
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: `${title} — Skyeagles Shop` },
        { name: 'twitter:description', content: metaDesc },
        ...(firstImage ? [{ name: 'twitter:image', content: firstImage }] : []),
      ],
    };
  },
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

      <CheckoutDialog
        items={checkoutOpen ? [{ product, size, quantity: 1 }] : null}
        onClose={() => setCheckoutOpen(false)}
      />
    </div>
  );
}