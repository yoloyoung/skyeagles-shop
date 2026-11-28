import { useEffect, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { queryOptions, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCheck,
  ExternalLink,
  Flame,
  Instagram,
  Package,
  Plus,
  Minus,
  Ruler,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Truck,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { supabase } from '@/integrations/supabase/client';
import { listProducts, submitOrder } from '@/lib/store.functions';
import {
  BLACK_FRIDAY_PROMO,
  calculateOrder,
  categoryGroups,
  getPromoPricing,
  groupNames,
  money,
  paymentLabels,
  type CartItem,
  type Payments,
  type Product,
} from '@/lib/store';

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=80';

function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function getProductImages(images?: string[] | null): string[] {
  const valid = (images ?? []).filter(img => Boolean(img && img.trim()));
  return valid.length > 0 ? valid : [FALLBACK_IMAGE];
}

function cleanProductTitle(title: string): string {
  return title.replace(/[⚡🔥‼️❗️✅💥]+/g, '').trim();
}

function SkyeaglesLogo() {
  return (
    <div className="flex items-center gap-2 sm:gap-3.5 group min-w-0">
      <img
        src="/1.png"
        alt="Skyeagles Shop"
        className="h-11 w-11 sm:h-20 sm:w-20 md:h-24 md:w-24 object-contain shrink-0"
      />
      <div className="flex flex-col leading-none min-w-0">
        <span
          className="text-lg sm:text-2xl font-black tracking-tight text-zinc-950 truncate"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Skyeagles
        </span>
        <span className="text-[9px] sm:text-[11px] font-extrabold uppercase tracking-[0.18em] sm:tracking-[0.22em] text-zinc-500 mt-1">
          SHOP · UA / WW
        </span>
      </div>
    </div>
  );
}

export const productsQuery = queryOptions({
  queryKey: ['products'],
  queryFn: () => listProducts(),
  staleTime: 5 * 60_000,
});

function RevealCard({
  children,
}: {
  children: React.ReactNode;
  delay?: number;
  immediate?: boolean;
}) {
  return <div className="product-card-reveal is-visible">{children}</div>;
}

export function Storefront() {
  const { data: products } = useSuspenseQuery(productsQuery);
  const queryClient = useQueryClient();
  const [type, setType] = useState('stock');
  const [group, setGroup] = useState<string>('Всі товари');
  const [subCategory, setSubCategory] = useState<string>('Усі');
  const [searchQuery, setSearchQuery] = useState('');
  const [selected, setSelected] = useState<Product | null>(null);
  const [size, setSize] = useState('');
  const [photo, setPhoto] = useState(0);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkout, setCheckout] = useState<CartItem[] | null>(null);
  const [toast, setToast] = useState('');
  const galleryRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const channel = supabase
      .channel('public-catalog')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'products' }, () =>
        queryClient.invalidateQueries({ queryKey: ['products'] }),
      )
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'products' }, () =>
        queryClient.invalidateQueries({ queryKey: ['products'] }),
      )
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'products' }, () =>
        queryClient.invalidateQueries({ queryKey: ['products'] }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const catalog = products.filter(p => !p.is_sample);
  const byType = catalog.filter(p => p.type === type);

  const activeGroupSubs = group === 'Всі товари' ? [] : (categoryGroups[group] ?? []);
  const availableSubs = activeGroupSubs.filter(sub => byType.some(p => p.category === sub));

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const searchTokens = normalizedSearch ? normalizedSearch.split(/\s+/).filter(Boolean) : [];

  const visible = byType.filter(p => {
    if (searchTokens.length > 0) {
      const haystack = `${cleanProductTitle(p.title)} ${p.category} ${p.description}`.toLowerCase();
      return searchTokens.every(token => haystack.includes(token));
    }

    if (group === 'Всі товари') return true;
    if (subCategory !== 'Усі') return p.category === subCategory;
    return activeGroupSubs.includes(p.category);
  });

  const count = cart.reduce((sum, i) => sum + i.quantity, 0);

  const openProduct = (p: Product) => {
    setSelected(p);
    setSize(p.sizes[0] ?? '');
    setPhoto(0);
    requestAnimationFrame(() => {
      if (galleryRef.current) {
        galleryRef.current.scrollTo({ left: 0, behavior: 'instant' as ScrollBehavior });
      }
    });
  };

  const scrollToSlide = (index: number) => {
    setPhoto(index);
    const el = galleryRef.current;
    if (!el) return;
    el.scrollTo({
      left: index * el.clientWidth,
      behavior: 'smooth',
    });
  };

  const add = () => {
    if (!selected || !size || selected.is_sample) return;
    setCart(prev => {
      const match = prev.find(i => i.product.id === selected.id && i.size === size);
      return match
        ? prev.map(i => (i === match ? { ...i, quantity: i.quantity + 1 } : i))
        : [...prev, { product: selected, size, quantity: 1 }];
    });
    setSelected(null);
    setToast('Закинули в кошик 🔥');
  };

  const selectedImages = selected ? getProductImages(selected.images) : [];
  const filterKey = `${type}-${group}-${subCategory}-${normalizedSearch}`;

  return (
    <div className="animate-page-enter">
      <div className="announcement">
        <Flame size={15} className="text-red-500 shrink-0" />
        {BLACK_FRIDAY_PROMO.enabled ? (
          <span>
            BLACK FRIDAY: знижка <strong>−{BLACK_FRIDAY_PROMO.discount} грн</strong> на весь асортимент 3 дні!
          </span>
        ) : (
          <span>Відправка Новою Поштою по всій Україні</span>
        )}
        <span>·</span>
        <a
          href="https://t.me/EaglesManager"
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-4 hover:opacity-80 inline-flex items-center gap-1"
        >
          Швидкий зв’язок у Telegram <ArrowUpRight size={13} />
        </a>
      </div>

      <div className="store-shell">
        <header className="header">
          <Link to="/" className="wordmark" aria-label="Skyeagles Shop">
            <SkyeaglesLogo />
          </Link>

          <div className="header-links">
            <a
              className="social-link interactive-btn text-sm font-semibold"
              href="https://www.instagram.com/skyeagles.shop/"
              target="_blank"
              rel="noreferrer"
              aria-label="Instagram магазину"
            >
              <Instagram size={18} />
              <span>@skyeagles.shop</span>
              <ArrowUpRight size={13} />
            </a>
            <a
              className="social-link interactive-btn text-sm font-semibold"
              href="https://t.me/EaglesSalesUA"
              target="_blank"
              rel="noreferrer"
              aria-label="Telegram магазину"
            >
              <Send size={18} />
              <span>Telegram</span>
              <ArrowUpRight size={13} />
            </a>
            <div className="cart-button">
              <Button
                variant="ghost"
                className="interactive-btn text-sm font-bold h-11 px-4"
                onClick={() => setCartOpen(true)}
                aria-label={`Кошик, ${count} товарів`}
              >
                <ShoppingBag size={20} />
                <span className="cart-label">Кошик</span>
                <span className="cart-count text-xs font-extrabold">{count}</span>
              </Button>
            </div>
          </div>
        </header>

        <main>
          <div className="collection-head animate-hero-enter">
            <div>
              <div className="eyebrow text-xs font-extrabold tracking-widest text-zinc-500">
                {BLACK_FRIDAY_PROMO.enabled
                  ? `BLACK FRIDAY DROP · −${BLACK_FRIDAY_PROMO.discount} ГРН НА ВСЕ`
                  : 'STREETWEAR · АРХІВ ТА НОВІ ДРОПИ'}
              </div>
              <h1 className="mt-2 text-zinc-950">Збери свій лук.</h1>
              <p className="text-base sm:text-lg text-zinc-600 mt-3 max-w-xl font-medium">
                Тільки перевірений шмот: у наявності в Україні або під замовлення напряму.
              </p>
            </div>
            <div className="season-label text-sm font-bold text-zinc-800">
              <span className="status-dot" />
              Твій перевірений Баєр
            </div>
          </div>

          {/* Перемикач В наявності / Під замовлення + Пошук */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <nav className="stock-tabs w-full lg:w-auto lg:flex-1" aria-label="Тип товарів">
              {['stock', 'preorder'].map(t => (
                <Button
                  key={t}
                  variant="ghost"
                  className={`interactive-btn ${type === t ? 'active' : ''}`}
                  aria-pressed={type === t}
                  onClick={() => {
                    setType(t);
                    setGroup('Всі товари');
                    setSubCategory('Усі');
                  }}
                >
                  {t === 'stock' ? <Package size={18} /> : <Truck size={18} />}
                  {t === 'stock' ? 'В наявності (Україна)' : 'Під замовлення (13–18 днів)'}
                  <span className="tab-count text-xs font-extrabold">
                    {catalog.filter(p => p.type === t).length}
                  </span>
                </Button>
              ))}
            </nav>

            {/* Пошук по словах у межах активної вкладки */}
            <div className="relative w-full lg:w-[340px] shrink-0">
              <Search
                size={18}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={e => {
                  const val = e.target.value;
                  setSearchQuery(val);
                  if (val.trim()) {
                    setGroup('Всі товари');
                    setSubCategory('Усі');
                  }
                }}
                placeholder={
                  type === 'stock'
                    ? 'Пошук в наявності (пуховик, джинси...)'
                    : 'Пошук під замовлення (худі, кросівки...)'
                }
                aria-label="Пошук товарів"
                className="w-full h-12 sm:h-[56px] pl-10 pr-10 rounded-xl border-2 border-zinc-200 bg-white text-sm sm:text-base font-semibold text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 outline-none transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Очистити пошук"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 h-7 w-7 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-700 flex items-center justify-center transition"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          {/* 1-й рівень: 6 компактних груп */}
          <div className="filter-bar">
            <nav className="category-list" aria-label="Розділи">
              {groupNames.map(g => (
                <Button
                  key={g}
                  variant={!normalizedSearch && group === g ? 'selected' : 'category'}
                  className="interactive-btn h-10 px-4 text-sm font-bold"
                  onClick={() => {
                    setSearchQuery('');
                    setGroup(g);
                    setSubCategory('Усі');
                  }}
                  aria-pressed={!normalizedSearch && group === g}
                >
                  {g}
                </Button>
              ))}
            </nav>
          </div>

          {/* 2-й рівень: підкатегорії обраної групи */}
          {!normalizedSearch && group !== 'Всі товари' && availableSubs.length > 0 && (
            <div className="filter-bar mt-2 pt-2 border-t border-border/60 animate-catalog-switch">
              <nav className="category-list" aria-label="Підкатегорії">
                <Button
                  variant={subCategory === 'Усі' ? 'selected' : 'category'}
                  className="interactive-btn h-9 px-3.5 text-xs sm:text-sm font-bold"
                  onClick={() => setSubCategory('Усі')}
                  aria-pressed={subCategory === 'Усі'}
                >
                  Усе в розділі
                </Button>
                {availableSubs.map(sub => (
                  <Button
                    key={sub}
                    variant={subCategory === sub ? 'selected' : 'category'}
                    className="interactive-btn h-9 px-3.5 text-xs sm:text-sm font-bold"
                    onClick={() => setSubCategory(sub)}
                    aria-pressed={subCategory === sub}
                  >
                    {sub}
                  </Button>
                ))}
              </nav>
            </div>
          )}

          <div className="catalog-meta">
            <span className="text-zinc-700">
              {normalizedSearch ? (
                <>
                  За запитом <strong className="text-zinc-950">«{searchQuery.trim()}»</strong>{' '}
                  знайдено: <strong className="text-zinc-950">{visible.length}</strong>
                </>
              ) : (
                <>
                  Знайдено: <strong className="text-zinc-950">{visible.length}</strong> позицій
                </>
              )}
            </span>
            <span className="flex items-center gap-2 text-zinc-700">
              {type === 'stock' ? 'Відправка 1–2 дні по Україні' : 'Пряма доставка з-за кордону'}
              <ArrowDown size={14} />
            </span>
          </div>

          <section
            key={filterKey}
            className="catalog-grid animate-catalog-switch"
            aria-label="Каталог товарів"
          >
            {visible.map((p, idx) => {
              const cover = getProductImages(p.images)[0];
              const displaySizes = p.sizes.slice(0, 5);
              const extraSizesCount = Math.max(0, p.sizes.length - 5);
              const isAboveFold = idx < 24;
              const pricing = getPromoPricing(p.price);

              return (
                <RevealCard
                  key={p.id}
                  delay={isAboveFold ? (idx % 4) * 45 : (idx % 4) * 65}
                  immediate={isAboveFold}
                >
                  <Button
                    variant="product"
                    className="product-card product-card-live w-full h-auto flex flex-col items-stretch text-left p-0"
                    onClick={() => openProduct(p)}
                    aria-label={`Переглянути ${p.title}`}
                  >
                    <div className="product-photo relative w-full aspect-[4/5] overflow-hidden bg-zinc-100 rounded-2xl">
                      <img
                        src={cover}
                        alt={p.title}
                        className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                        loading={idx < 4 ? 'eager' : 'lazy'}
                        decoding="async"
                      />
                      <span className="product-badge text-xs font-bold">
                        <span className="status-dot" />
                        {p.type === 'stock' ? 'В наявності' : 'Під замовлення'}
                      </span>
                      {pricing.isPromo && (
                        <span className="absolute right-2.5 top-2.5 rounded-md bg-red-600 px-2 py-0.5 text-[10px] sm:text-xs font-black text-white shadow-sm whitespace-nowrap">
                          −{pricing.badgeDiscount} грн
                        </span>
                      )}
                      <span className="card-arrow">
                        <ArrowUpRight size={16} />
                      </span>
                    </div>

                    <div className="product-category mt-3 text-xs font-bold uppercase tracking-wider text-zinc-500">
                      <span>{p.category}</span>
                      {p.is_sample && <span>Зразок</span>}
                    </div>

                    <h3 className="mt-1 text-[15px] sm:text-[16px] font-black uppercase tracking-tight text-zinc-950 leading-snug line-clamp-2">
                      {cleanProductTitle(p.title)}
                    </h3>

                    {pricing.isPromo ? (
                      <div className="mt-2 flex flex-wrap items-baseline gap-2">
                        <span className="text-lg sm:text-xl font-black text-red-600 tracking-tight whitespace-nowrap">
                          {money(pricing.finalPrice)}
                        </span>
                        <span className="text-xs sm:text-sm font-semibold text-zinc-400 line-through whitespace-nowrap">
                          {money(pricing.oldPrice)}
                        </span>
                      </div>
                    ) : (
                      <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-lg sm:text-xl font-black text-red-600 tracking-tight whitespace-nowrap">
                          {money(p.price)}
                        </span>
                      </div>
                    )}

                    {displaySizes.length > 0 && (
                      <div className="size-chips-grid" aria-label="Доступні розміри">
                        {displaySizes.map(s => (
                          <span key={s} className="size-chip-badge">
                            {s}
                          </span>
                        ))}
                        {extraSizesCount > 0 && (
                          <span className="size-chip-badge">+{extraSizesCount}</span>
                        )}
                      </div>
                    )}
                  </Button>
                </RevealCard>
              );
            })}
          </section>

          {visible.length === 0 && (
            <div className="empty-state">
              <Search className="mx-auto mb-4 text-zinc-400" size={32} />
              <p className="text-base font-bold text-zinc-800">
                {normalizedSearch
                  ? `За запитом «${searchQuery.trim()}» у розділі «${
                      type === 'stock' ? 'В наявності' : 'Під замовлення'
                    }» нічого не знайдено`
                  : 'У цьому розділі поки порожньо — скоро заллємо свіжий дроп'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 mt-3">
                {normalizedSearch && (
                  <Button
                    variant="outline"
                    className="text-sm font-bold rounded-xl"
                    onClick={() => setSearchQuery('')}
                  >
                    Скинути пошук
                  </Button>
                )}
                <Button
                  variant="link"
                  className="text-base font-bold"
                  onClick={() => {
                    setSearchQuery('');
                    setGroup('Всі товари');
                    setSubCategory('Усі');
                  }}
                >
                  Показати всі товари <ArrowRight />
                </Button>
              </div>
            </div>
          )}

          <div className="service-band mt-14">
            <div className="service">
              <Truck size={22} />
              <div>
                <strong className="text-base font-extrabold text-zinc-950">
                  Швидка доставка НП
                </strong>
                <p className="text-sm text-zinc-600 mt-0.5">
                  У відділення або поштомат по всій Україні
                </p>
              </div>
            </div>
            <div className="service">
              <ShieldCheck size={22} />
              <div>
                <strong className="text-base font-extrabold text-zinc-950">
                  Оплата без напрягу
                </strong>
                <p className="text-sm text-zinc-600 mt-0.5">
                  Накладений платіж з мінімальною передоплатою або повна оплата
                </p>
              </div>
            </div>
            <div className="service">
              <Send size={22} />
              <div>
                <strong className="text-base font-extrabold text-zinc-950">
                  Підбір розміру в Telegram
                </strong>
                <p className="text-sm text-zinc-600 mt-0.5">
                  Скинемо живі заміри та фото перед відправкою
                </p>
              </div>
            </div>
          </div>
        </main>

        <footer className="footer text-sm font-medium">
          <div>
            <strong className="text-zinc-950 font-extrabold">© 2026 Skyeagles Shop</strong>
            <br />
            <span className="inline-block mt-1 text-zinc-600">
              Твій стиль. Твої правила.
            </span>
          </div>
          <div className="footer-links font-semibold flex flex-wrap gap-x-5 gap-y-2">
            <Link to="/delivery">Оплата і доставка</Link>
            <Link to="/returns">Обмін та повернення</Link>
            <Link to="/contacts">Контакти</Link>
            <Link to="/privacy">Оферта та конфіденційність</Link>
            <a href="https://t.me/EaglesSalesUA" target="_blank" rel="noreferrer">
              @EaglesSalesUA <ArrowUpRight size={12} className="inline" />
            </a>
            <a href="https://www.instagram.com/skyeagles.shop/" target="_blank" rel="noreferrer">
              Instagram <ArrowUpRight size={12} className="inline" />
            </a>
            <Link to="/admin">Адмінка</Link>
          </div>
        </footer>
      </div>

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-zinc-950 px-6 py-3.5 text-sm font-bold text-white shadow-xl flex gap-2.5 items-center animate-catalog-switch"
        >
          <CheckCheck size={18} className="text-emerald-400" />
          {toast}
        </div>
      )}

      {/* ============ ОНОВЛЕНА МОДАЛКА ТОВАРУ ============ */}
      <Dialog
        open={selected !== null}
        onOpenChange={open => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent className="product-modal relative [&>button:last-child]:hidden">
          <button
            type="button"
            onClick={() => setSelected(null)}
            aria-label="Закрити вікно товару"
            className="fixed sm:absolute top-3.5 right-3.5 z-50 h-11 w-11 rounded-full bg-zinc-950/85 hover:bg-zinc-950 text-white shadow-lg backdrop-blur-md flex items-center justify-center transition active:scale-90 border border-white/15"
          >
            <X className="w-6 h-6 stroke-[2.5]" />
          </button>

          {selected && (() => {
            const pricing = getPromoPricing(selected.price);
            return (
              <div className="detail-grid animate-catalog-switch">
                {/* Ліва колонка: фіксована свайп-галерея */}
                <div className="min-w-0">
                  <div className="relative w-full h-[330px] sm:h-[430px] bg-zinc-100 rounded-2xl overflow-hidden border border-zinc-200/70">
                    <div
                      ref={galleryRef}
                      onScroll={e => {
                        const el = e.currentTarget;
                        if (el.clientWidth > 0) {
                          const idx = Math.round(el.scrollLeft / el.clientWidth);
                          if (idx !== photo && idx >= 0 && idx < selectedImages.length) {
                            setPhoto(idx);
                          }
                        }
                      }}
                      className="flex w-full h-full overflow-x-auto snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden touch-pan-x"
                    >
                      {selectedImages.map((img, idx) => (
                        <div
                          key={`${img}-${idx}`}
                          className="w-full h-full shrink-0 snap-center flex items-center justify-center p-2 sm:p-3"
                        >
                          <img
                            src={img}
                            alt={`${selected.title} — фото ${idx + 1}`}
                            className="w-full h-full object-contain select-none pointer-events-none"
                            draggable={false}
                          />
                        </div>
                      ))}
                    </div>

                    {selectedImages.length > 1 && (
                      <>
                        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-zinc-950/65 px-3 py-1.5 rounded-full backdrop-blur-sm">
                          {selectedImages.map((_, i) => (
                            <button
                              key={i}
                              type="button"
                              aria-label={`Слайд ${i + 1}`}
                              onClick={() => scrollToSlide(i)}
                              className={`h-2 rounded-full transition-all ${
                                photo === i ? 'w-5 bg-white' : 'w-2 bg-white/45 hover:bg-white/75'
                              }`}
                            />
                          ))}
                        </div>

                        <span className="absolute top-3 left-3 rounded-full bg-zinc-950/75 px-2.5 py-1 text-xs font-extrabold text-white backdrop-blur-sm">
                          {photo + 1} / {selectedImages.length}
                        </span>
                      </>
                    )}
                  </div>

                  {selectedImages.length > 1 && (
                    <div className="thumb-row mt-2.5">
                      {selectedImages.map((image, index) => (
                        <button
                          key={`thumb-${image}-${index}`}
                          type="button"
                          aria-label={`Фото ${index + 1}`}
                          onClick={() => scrollToSlide(index)}
                          className={`w-14 h-14 sm:w-16 sm:h-16 shrink-0 rounded-xl overflow-hidden border-2 transition-all bg-zinc-100 ${
                            index === photo
                              ? 'border-zinc-950 opacity-100 scale-[1.02]'
                              : 'border-transparent opacity-60 hover:opacity-95'
                          }`}
                        >
                          <img
                            src={image}
                            alt=""
                            className="w-full h-full object-cover"
                            onError={e => {
                              const btn = e.currentTarget.closest('button');
                              if (btn) btn.style.display = 'none';
                            }}
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Права колонка */}
                <div className="detail-copy">
                  <div className="pr-10">
                    <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                      <span className="status-dot" />
                      {selected.category} ·{' '}
                      {selected.type === 'stock'
                        ? 'В наявності (Україна)'
                        : 'Під замовлення (13–18 днів)'}
                    </div>
                    <DialogTitle className="text-xl sm:text-2xl font-black uppercase text-zinc-950 mt-1.5 leading-tight">
                      {cleanProductTitle(selected.title)}
                    </DialogTitle>
                    <Link
                      to="/product/$id"
                      params={{ id: selected.id }}
                      onClick={() => setSelected(null)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-zinc-500 hover:text-zinc-950 mt-1.5 transition"
                    >
                      Відкрити окрему сторінку товару <ExternalLink size={12} />
                    </Link>
                  </div>

                  {/* Виправлений блок ціни та Black Friday без переносів і налізлих плашок */}
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-100/90 rounded-2xl px-4 py-3">
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-600 whitespace-nowrap">
                        {pricing.isPromo ? 'Black Friday' : 'Ціна'}
                      </span>
                      {pricing.isPromo && (
                        <span className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-black text-white whitespace-nowrap shrink-0">
                          −{pricing.badgeDiscount} грн
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline gap-2.5 ml-auto shrink-0">
                      {pricing.isPromo && (
                        <span className="text-sm sm:text-base font-bold text-zinc-400 line-through whitespace-nowrap">
                          {money(pricing.oldPrice)}
                        </span>
                      )}
                      <span className="text-2xl sm:text-3xl font-black text-red-600 tracking-tight whitespace-nowrap">
                        {money(pricing.finalPrice)}
                      </span>
                    </div>
                  </div>

                  {/* Вибір розміру */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-zinc-800">
                        Обери розмір
                      </h3>
                      <span className="text-xs font-semibold text-emerald-700">
                        Менеджер уточнить заміри
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selected.sizes.map(s => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSize(s)}
                          aria-pressed={size === s}
                          className={`interactive-btn min-w-[48px] h-11 px-4 rounded-xl border-2 text-sm font-black transition-all ${
                            size === s
                              ? 'bg-zinc-950 text-white border-zinc-950 shadow-sm'
                              : 'bg-white text-zinc-950 border-zinc-300 hover:border-zinc-900'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Деталі та опис */}
                  <div className="bg-zinc-50 border border-zinc-200/80 rounded-2xl p-3.5 sm:p-4">
                    <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-zinc-900 mb-2">
                      Деталі та заміри
                    </h3>
                    <DialogDescription className="text-sm sm:text-[15px] font-medium text-zinc-800 leading-relaxed whitespace-pre-line">
                      {selected.description}
                    </DialogDescription>
                  </div>

                  {/* Кнопки дії */}
                  <div className="detail-actions">
                    <Button
                      className="interactive-btn h-12 text-base font-extrabold rounded-xl shadow-md"
                      disabled={!size || selected.is_sample}
                      onClick={() => {
                        const itemToCheckout = [{ product: selected, size, quantity: 1 }];
                        setSelected(null);
                        setTimeout(() => setCheckout(itemToCheckout), 50);
                      }}
                    >
                      Замовити зараз
                      <ArrowRight />
                    </Button>
                    <Button
                      variant="outline"
                      className="interactive-btn h-11 text-sm sm:text-base font-bold rounded-xl border-zinc-300"
                      disabled={!size || selected.is_sample}
                      onClick={add}
                    >
                      <ShoppingBag />
                      Додати в кошик
                    </Button>
                  </div>
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Кошик */}
      <Sheet open={cartOpen} onOpenChange={setCartOpen}>
        <SheetContent className="cart-drawer">
          <div>
            <SheetTitle className="text-xl font-black uppercase">
              Кошик <span className="text-zinc-500">({count})</span>
            </SheetTitle>
            <SheetDescription className="text-sm font-medium">
              Перевір розміри перед оформленням
            </SheetDescription>
          </div>
          <div className="cart-lines">
            {cart.length ? (
              cart.map((i, index) => (
                <div className="cart-line" key={`${i.product.id}-${i.size}`}>
                  <img src={getProductImages(i.product.images)[0]} alt={i.product.title} />
                  <div className="cart-line-copy">
                    <strong className="uppercase font-extrabold text-zinc-950 text-sm">
                      {cleanProductTitle(i.product.title)}
                    </strong>
                    <p className="text-xs sm:text-sm font-semibold text-zinc-600 mt-0.5">
                      Розмір: <span className="text-zinc-950 font-bold">{i.size}</span> ·{' '}
                      {i.product.type === 'stock' ? 'В наявності' : 'Під замовлення'}
                    </p>
                    <div className="cart-line-controls">
                      <Button
                        variant="outline"
                        size="icon"
                        className="interactive-btn"
                        aria-label="Зменшити кількість"
                        disabled={i.quantity === 1}
                        onClick={() =>
                          setCart(prev =>
                            prev.map((v, n) =>
                              n === index ? { ...v, quantity: v.quantity - 1 } : v,
                            ),
                          )
                        }
                      >
                        <Minus />
                      </Button>
                      <span className="font-bold text-sm">{i.quantity}</span>
                      <Button
                        variant="outline"
                        size="icon"
                        className="interactive-btn"
                        aria-label="Збільшити кількість"
                        onClick={() =>
                          setCart(prev =>
                            prev.map((v, n) =>
                              n === index ? { ...v, quantity: v.quantity + 1 } : v,
                            ),
                          )
                        }
                      >
                        <Plus />
                      </Button>
                      <strong className="ml-auto text-base font-black text-red-600">
                        {money(getPromoPricing(i.product.price).finalPrice * i.quantity)}
                      </strong>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="interactive-btn"
                    aria-label="Видалити товар"
                    onClick={() => setCart(prev => prev.filter((_, n) => n !== index))}
                  >
                    <X />
                  </Button>
                </div>
              ))
            ) : (
              <div className="empty-state">
                <ShoppingBag className="mx-auto mb-4" size={32} />
                <p className="text-base font-bold">У кошику поки порожньо</p>
                <Button
                  variant="link"
                  className="text-base font-bold"
                  onClick={() => setCartOpen(false)}
                >
                  Повернутись до каталогу <ArrowRight />
                </Button>
              </div>
            )}
          </div>
          {cart.length > 0 && (
            <div>
              <div className="cart-total text-lg font-black">
                <span>Разом</span>
                <span className="text-red-600">
                  {money(
                    cart.reduce(
                      (sum, i) => sum + getPromoPricing(i.product.price).finalPrice * i.quantity,
                      0,
                    ),
                  )}
                </span>
              </div>
              <Button
                className="w-full interactive-btn h-12 text-base font-extrabold"
                size="lg"
                onClick={() => {
                  const itemsToCheckout = [...cart];
                  setCartOpen(false);
                  setTimeout(() => setCheckout(itemsToCheckout), 50);
                }}
              >
                Оформити замовлення <ArrowRight />
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <Checkout items={checkout} onClose={() => setCheckout(null)} onSuccess={() => setCart([])} />
    </div>
  );
}

/* ============ ОНОВЛЕНИЙ КОМПАКТНИЙ CHECKOUT ============ */
function Checkout({
  items,
  onClose,
  onSuccess,
}: {
  items: CartItem[] | null;
  onClose: () => void;
  onSuccess: () => void;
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
    if (items) {
      setRequestId(generateUUID());
      setOrderId('');
      setError('');
    }
  }, [items]);

  const totals = calculateOrder(items ?? [], payments);

  return (
    <Dialog
      open={items !== null}
      onOpenChange={open => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="checkout-modal relative [&>button:last-child]:hidden">
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрити оформлення"
          className="fixed sm:absolute top-3.5 right-3.5 z-50 h-11 w-11 rounded-full bg-zinc-950/85 hover:bg-zinc-950 text-white shadow-lg backdrop-blur-md flex items-center justify-center transition active:scale-90 border border-white/15"
        >
          <X className="w-6 h-6 stroke-[2.5]" />
        </button>

        {orderId ? (
          <div className="success-state animate-catalog-switch">
            <div className="success-icon">
              <Check size={32} />
            </div>
            <DialogTitle className="text-2xl font-black uppercase">
              Замовлення прийнято!
            </DialogTitle>
            <DialogDescription className="text-base font-medium text-zinc-700 max-w-md">
              Менеджер скоро зв’яжеться з тобою, уточнить твої заміри та допоможе остаточно
              підібрати ідеальний розмір перед відправкою.
            </DialogDescription>
            <p className="text-sm font-bold text-zinc-500">Номер заявки: #{orderId.slice(0, 8)}</p>
            <Button className="interactive-btn h-12 px-6 text-base font-extrabold rounded-xl" onClick={onClose}>
              Назад у каталог <ArrowRight />
            </Button>
          </div>
        ) : (
          <div className="flex flex-col">
            <div className="pr-11">
              <DialogTitle className="text-xl sm:text-2xl font-black uppercase text-zinc-950">
                Оформлення замовлення
              </DialogTitle>
              <DialogDescription className="text-xs sm:text-sm font-medium text-zinc-600 mt-0.5">
                Швидке оформлення за 30 секунд · Відправка Новою Поштою
              </DialogDescription>
            </div>

            <form
              className="mt-3 space-y-4"
              onSubmit={async e => {
                e.preventDefault();
                if (!items || busy) return;
                setBusy(true);
                setError('');
                try {
                  const result = await sendOrder({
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
                  setOrderId(result.id);
                  if (typeof window !== 'undefined' && typeof (window as any).gtag === 'function') {
                    (window as any).gtag('event', 'purchase', {
                      transaction_id: result.id,
                      value: totals.total,
                      currency: 'UAH',
                    });
                  }
                  onSuccess();
                } catch (err) {
                  setError(
                    err instanceof Error ? err.message : 'Не вдалося оформити замовлення',
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <div className="bg-zinc-50 rounded-2xl px-3.5 py-2 border border-zinc-200/80 divide-y divide-zinc-200/70">
                {items?.map(i => (
                  <div className="flex items-center gap-3 py-2" key={`${i.product.id}-${i.size}`}>
                    <img
                      src={getProductImages(i.product.images)[0]}
                      alt={i.product.title}
                      className="w-12 h-14 rounded-lg object-contain bg-white border border-zinc-200/70 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="uppercase font-extrabold text-zinc-950 text-xs sm:text-sm truncate">
                        {cleanProductTitle(i.product.title)}
                      </div>
                      <div className="text-xs font-semibold text-zinc-600 mt-0.5">
                        Розмір: <span className="text-zinc-950 font-bold">{i.size}</span> ·{' '}
                        {i.quantity} шт.
                      </div>
                    </div>
                    <strong className="text-sm sm:text-base font-black text-red-600 shrink-0">
                      {money(getPromoPricing(i.product.price).finalPrice * i.quantity)}
                    </strong>
                  </div>
                ))}
              </div>

              {totals.stock > 0 && (
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-zinc-700 mb-2">
                    Оплата товарів з України
                  </h3>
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
                </div>
              )}

              {totals.preorder > 0 && (
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-zinc-700 mb-2">
                    Оплата товарів під замовлення
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(['half', 'full'] as const).map(p => (
                      <label
                        className="payment-choice !mt-0 !p-3 text-xs sm:text-sm font-semibold"
                        key={p}
                      >
                        <input
                          type="radio"
                          name="preorderPayment"
                          checked={payments.preorder === p}
                          onChange={() => setPayments(prev => ({ ...prev, preorder: p }))}
                        />
                        <span>{paymentLabels[p]}</span>
                      </label>
                    ))}
                  </div>

                  <div className="mt-2 flex items-start gap-2.5 rounded-xl bg-zinc-100 px-3 py-2.5 text-xs text-zinc-700 leading-snug">
                    <Package className="shrink-0 mt-0.5 text-zinc-600" size={16} />
                    <span>
                      <strong className="text-zinc-950">Доставка з-за кордону:</strong> 17$/кг по
                      фактичній вазі після прибуття в Україну (наприклад, джинси ~600 г ≈ 10$).
                    </span>
                  </div>
                </div>
              )}

              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-zinc-700 mb-2">
                  Дані для Нової Пошти
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(
                    [
                      {
                        key: 'name',
                        label: 'Прізвище та Ім’я',
                        placeholder: 'Іваненко Іван',
                        autocomplete: 'name',
                      },
                      {
                        key: 'phone',
                        label: 'Телефон',
                        placeholder: '+380 XX XXX XX XX',
                        autocomplete: 'tel',
                      },
                      {
                        key: 'city',
                        label: 'Місто / Селище',
                        placeholder: 'Львів',
                        autocomplete: 'address-level2',
                      },
                      {
                        key: 'branch',
                        label: 'Відділення / Поштомат НП',
                        placeholder: '№ відділення або адреса',
                        autocomplete: 'off',
                      },
                      {
                        key: 'social',
                        label: 'Нік у Telegram або Instagram (для зв’язку)',
                        placeholder: '@username',
                        autocomplete: 'off',
                      },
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
                        autoComplete={f.autocomplete}
                        type={f.key === 'phone' ? 'tel' : 'text'}
                        placeholder={f.placeholder}
                        pattern={f.key === 'phone' ? '\\+380[0-9]{9}' : undefined}
                        maxLength={f.key === 'phone' ? 13 : 120}
                        value={customer[f.key]}
                        onChange={e => {
                          let value = e.target.value;
                          if (f.key === 'phone') {
                            const digits = value.replace(/\D/g, '');
                            value =
                              '+380' +
                              (digits.startsWith('380') ? digits.slice(3) : digits).slice(0, 9);
                          }
                          setCustomer(prev => ({ ...prev, [f.key]: value }));
                        }}
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50 border border-emerald-200/90 px-3.5 py-2.5 text-xs sm:text-sm text-emerald-950 leading-snug">
                <Ruler className="shrink-0 mt-0.5 text-emerald-700" size={18} />
                <div>
                  <strong className="font-extrabold">Не переживай щодо розміру:</strong> після
                  оформлення замовлення менеджер зв’яжеться з тобою в Telegram/Instagram, уточнить
                  параметри та допоможе підібрати точний розмір перед відправкою.
                </div>
              </div>

              {error && (
                <p role="alert" className="error-text text-sm font-bold">
                  {error}
                </p>
              )}

              <div className="sticky bottom-[-20px] sm:bottom-[-28px] bg-white pt-3 pb-2 border-t border-zinc-200 z-20">
                <div className="flex items-center justify-between text-xs font-bold text-zinc-600 mb-1">
                  <span>
                    Передоплата: <strong className="text-zinc-950">{money(totals.advance)}</strong>
                    {totals.balance > 0 && (
                      <>
                        {' '}
                        · При отриманні:{' '}
                        <strong className="text-zinc-950">{money(totals.balance)}</strong>
                      </>
                    )}
                  </span>
                  {totals.discount > 0 && (
                    <span className="text-emerald-600 font-extrabold">
                      Знижка −{money(totals.discount)}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-sm font-extrabold uppercase text-zinc-800">Разом до сплати</span>
                  <span className="text-xl sm:text-2xl font-black text-red-600">
                    {money(totals.total)}
                  </span>
                </div>

                <Button
                  type="submit"
                  size="lg"
                  className="w-full interactive-btn h-12 text-base font-extrabold rounded-xl shadow-md"
                  disabled={busy}
                >
                  {busy ? 'Оформлюємо…' : 'Підтвердити замовлення'}
                  <ArrowRight />
                </Button>
              </div>
            </form>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}