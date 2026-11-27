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
  ChevronLeft,
  ChevronRight,
  Flame,
  Instagram,
  Package,
  Plus,
  Minus,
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
  delay = 0,
  immediate = false,
}: {
  children: React.ReactNode;
  delay?: number;
  immediate?: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(immediate);

  useEffect(() => {
    if (immediate) return;
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.05, rootMargin: '600px 0px 600px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [immediate]);

  return (
    <div
      ref={ref}
      style={{ animationDelay: `${delay}ms` }}
      className={`product-card-reveal ${visible ? 'is-visible' : ''}`}
    >
      {children}
    </div>
  );
}

export function Storefront() {
  const { data: products } = useSuspenseQuery(productsQuery);
  const queryClient = useQueryClient();
  const [type, setType] = useState('stock');
  const [group, setGroup] = useState<string>('Всі товари');
  const [subCategory, setSubCategory] = useState<string>('Усі');
  const [selected, setSelected] = useState<Product | null>(null);
  const [size, setSize] = useState('');
  const [photo, setPhoto] = useState(0);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkout, setCheckout] = useState<CartItem[] | null>(null);
  const [toast, setToast] = useState('');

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

  const visible = byType.filter(p => {
    if (group === 'Всі товари') return true;
    if (subCategory !== 'Усі') return p.category === subCategory;
    return activeGroupSubs.includes(p.category);
  });

  const count = cart.reduce((sum, i) => sum + i.quantity, 0);

  const openProduct = (p: Product) => {
    setSelected(p);
    setSize(p.sizes[0] ?? '');
    setPhoto(0);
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
  const filterKey = `${type}-${group}-${subCategory}`;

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

          <nav className="stock-tabs" aria-label="Тип товарів">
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

          {/* 1-й рівень: 6 компактних груп */}
          <div className="filter-bar">
            <nav className="category-list" aria-label="Розділи">
              {groupNames.map(g => (
                <Button
                  key={g}
                  variant={group === g ? 'selected' : 'category'}
                  className="interactive-btn h-10 px-4 text-sm font-bold"
                  onClick={() => {
                    setGroup(g);
                    setSubCategory('Усі');
                  }}
                  aria-pressed={group === g}
                >
                  {g}
                </Button>
              ))}
            </nav>
          </div>

          {/* 2-й рівень: підкатегорії обраної групи */}
          {group !== 'Всі товари' && availableSubs.length > 0 && (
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
              Знайдено: <strong className="text-zinc-950">{visible.length}</strong> позицій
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
                        <span className="absolute right-2.5 top-2.5 rounded-md bg-red-600 px-2 py-0.5 text-[10px] sm:text-xs font-black text-white shadow-sm">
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
                        <span className="text-lg sm:text-xl font-black text-red-600 tracking-tight">
                          {money(pricing.finalPrice)}
                        </span>
                        <span className="text-xs sm:text-sm font-semibold text-zinc-400 line-through">
                          {money(pricing.oldPrice)}
                        </span>
                      </div>
                    ) : (
                      <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-lg sm:text-xl font-black text-red-600 tracking-tight">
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
              <ShoppingBag className="mx-auto mb-4" size={32} />
              <p className="text-base font-bold text-zinc-800">
                У цьому розділі поки порожньо — скоро заллємо свіжий дроп
              </p>
              <Button
                variant="link"
                className="text-base font-bold mt-2"
                onClick={() => {
                  setGroup('Всі товари');
                  setSubCategory('Усі');
                }}
              >
                Показати всі товари <ArrowRight />
              </Button>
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
          <div className="footer-links font-semibold">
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

      {/* Модальне вікно товару */}
      <Dialog
        open={selected !== null}
        onOpenChange={open => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent className="product-modal">
          {selected && (() => {
            const pricing = getPromoPricing(selected.price);
            return (
              <div className="detail-grid animate-catalog-switch">
                <div>
                  <div className="relative">
                    <img
                      key={selectedImages[photo] ?? selectedImages[0]}
                      className="detail-main-photo modal-photo-smooth"
                      src={selectedImages[photo] ?? selectedImages[0]}
                      alt={selected.title}
                      onWheel={e => {
                        if (selectedImages.length <= 1) return;
                        if (Math.abs(e.deltaY) < 12 && Math.abs(e.deltaX) < 12) return;
                        const dir = (e.deltaY || e.deltaX) > 0 ? 1 : -1;
                        setPhoto(n => (n + dir + selectedImages.length) % selectedImages.length);
                      }}
                      onTouchStart={e => {
                        e.currentTarget.dataset['touchX'] = String(e.touches[0]?.clientX ?? 0);
                      }}
                      onTouchEnd={e => {
                        const start = Number(e.currentTarget.dataset['touchX']);
                        const end = e.changedTouches[0]?.clientX ?? start;
                        if (Math.abs(start - end) > 40) {
                          setPhoto(
                            n =>
                              (n + (start > end ? 1 : selectedImages.length - 1)) %
                              selectedImages.length,
                          );
                        }
                      }}
                    />

                    {selectedImages.length > 1 && (
                      <>
                        <button
                          type="button"
                          aria-label="Попереднє фото"
                          onClick={() =>
                            setPhoto(n => (n + selectedImages.length - 1) % selectedImages.length)
                          }
                          className="absolute left-2.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-white/90 text-zinc-900 shadow-md flex items-center justify-center hover:bg-white active:scale-95 transition"
                        >
                          <ChevronLeft size={18} />
                        </button>
                        <button
                          type="button"
                          aria-label="Наступне фото"
                          onClick={() => setPhoto(n => (n + 1) % selectedImages.length)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-white/90 text-zinc-900 shadow-md flex items-center justify-center hover:bg-white active:scale-95 transition"
                        >
                          <ChevronRight size={18} />
                        </button>
                        <span className="absolute bottom-2.5 right-2.5 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-bold text-white">
                          {photo + 1} / {selectedImages.length}
                        </span>
                      </>
                    )}
                  </div>

                  {selectedImages.length > 1 && (
                    <div className="thumb-row">
                      {selectedImages.map((image, index) => (
                        <Button
                          key={`${image}-${index}`}
                          variant={index === photo ? 'outline' : 'ghost'}
                          className={`interactive-btn ${index === photo ? 'ring-2 ring-zinc-950' : 'opacity-70'}`}
                          aria-label={`Фото ${index + 1}`}
                          onClick={() => setPhoto(index)}
                        >
                          <img
                            src={image}
                            alt=""
                            onError={e => {
                              const btn = e.currentTarget.closest('button');
                              if (btn) btn.style.display = 'none';
                            }}
                          />
                        </Button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="detail-copy">
                  <div className="pr-6">
                    <div className="eyebrow text-[11px] font-extrabold uppercase tracking-wider text-zinc-500">
                      {selected.category} ·{' '}
                      {selected.type === 'stock'
                        ? 'В наявності в Україні'
                        : 'Під замовлення (13–18 днів)'}
                    </div>
                    <DialogTitle className="text-lg sm:text-2xl font-black uppercase text-zinc-950 mt-1 leading-snug">
                      {cleanProductTitle(selected.title)}
                    </DialogTitle>
                  </div>

                  <div className="flex items-center justify-between border-y border-zinc-200 py-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                        {pricing.isPromo ? 'Black Friday' : 'Ціна'}
                      </span>
                      {pricing.isPromo && (
                        <span className="rounded-md bg-red-600 px-2 py-0.5 text-[11px] font-extrabold text-white">
                          −{pricing.badgeDiscount} грн
                        </span>
                      )}
                    </div>
                    <div className="flex items-baseline gap-2.5">
                      {pricing.isPromo && (
                        <span className="text-sm sm:text-base font-semibold text-zinc-400 line-through">
                          {money(pricing.oldPrice)}
                        </span>
                      )}
                      <span className="text-2xl sm:text-3xl font-black text-red-600 tracking-tight">
                        {money(pricing.finalPrice)}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 className="form-label text-xs font-extrabold uppercase tracking-wider text-zinc-500 mb-2">
                      Обери розмір
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {selected.sizes.map(s => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSize(s)}
                          aria-pressed={size === s}
                          className={`interactive-btn min-w-[46px] h-10 px-3.5 rounded-xl border-2 text-xs sm:text-sm font-extrabold transition-all ${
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

                  <div>
                    <h3 className="form-label text-xs font-extrabold uppercase tracking-wider text-zinc-500 mb-1.5">
                      Деталі та заміри
                    </h3>
                    <DialogDescription className="description text-xs sm:text-sm text-zinc-700 leading-relaxed whitespace-pre-line">
                      {selected.description}
                    </DialogDescription>
                  </div>

                  <div className="detail-actions">
                    <Button
                      className="interactive-btn h-12 text-sm sm:text-base font-extrabold rounded-xl"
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
                      className="interactive-btn h-11 text-sm sm:text-base font-bold rounded-xl"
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
      <DialogContent className="checkout-modal">
        {orderId ? (
          <div className="success-state animate-catalog-switch">
            <div className="success-icon">
              <Check size={32} />
            </div>
            <DialogTitle className="text-2xl font-black uppercase">
              Замовлення прийнято!
            </DialogTitle>
            <DialogDescription className="text-base font-medium">
              Менеджер скоро напише тобі для підтвердження
            </DialogDescription>
            <p className="text-sm font-bold text-zinc-500">Номер заявки: #{orderId.slice(0, 8)}</p>
            <Button className="interactive-btn h-12 text-base font-bold" onClick={onClose}>
              Назад у каталог <ArrowRight />
            </Button>
          </div>
        ) : (
          <>
            <DialogTitle className="text-xl font-black uppercase">
              Оформлення замовлення
            </DialogTitle>
            <DialogDescription className="text-sm font-medium">
              Заповни дані для відправки Новою Поштою
            </DialogDescription>
            <form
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
              <div>
                {items?.map(i => (
                  <div className="cart-line" key={`${i.product.id}-${i.size}`}>
                    <img src={getProductImages(i.product.images)[0]} alt={i.product.title} />
                    <div className="cart-line-copy">
                      <strong className="uppercase font-extrabold text-zinc-950 text-sm">
                        {cleanProductTitle(i.product.title)}
                      </strong>
                      <p className="text-xs sm:text-sm font-semibold text-zinc-600">
                        Розмір: {i.size} · Кількість: {i.quantity}
                      </p>
                      <strong className="inline-block mt-2 text-base font-black text-red-600">
                        {money(getPromoPricing(i.product.price).finalPrice * i.quantity)}
                      </strong>
                    </div>
                  </div>
                ))}
              </div>
              {totals.stock > 0 && (
                <div className="checkout-block">
                  <h3 className="text-sm font-extrabold uppercase">Оплата товарів з України</h3>
                  {(['cod', 'advance'] as const).map(p => (
                    <label className="payment-choice text-sm font-medium" key={p}>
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
              {totals.preorder > 0 && (
                <div className="checkout-block">
                  <h3 className="text-sm font-extrabold uppercase">Оплата товарів під замовлення</h3>
                  {(['half', 'full'] as const).map(p => (
                    <label className="payment-choice text-sm font-medium" key={p}>
                      <input
                        type="radio"
                        name="preorderPayment"
                        checked={payments.preorder === p}
                        onChange={() => setPayments(prev => ({ ...prev, preorder: p }))}
                      />
                      <span>{paymentLabels[p]}</span>
                    </label>
                  ))}
                  <div className="shipping-info text-sm">
                    <Package className="shrink-0 mt-1" size={20} />
                    <div>
                      <strong>Як рахується доставка з-за кордону</strong>
                      <p>
                        Вартість міжнародної доставки залежить від фактичної ваги — 17$ за 1 кг
                        (оплачується після прибуття на склад в Україні).
                      </p>
                      <p className="mt-1.5">
                        Приклад: джинси важать ~600 г → доставка вийде ~10$ (~460 грн).
                      </p>
                    </div>
                  </div>
                </div>
              )}
              <div className="checkout-block">
                <h3 className="text-sm font-extrabold uppercase">Дані для Нової Пошти</h3>
                <div className="form-grid">
                  {(
                    [
                      {
                        key: 'name',
                        label: 'Прізвище та Ім’я',
                        placeholder: 'Твоє прізвище та ім’я',
                        autocomplete: 'name',
                      },
                      {
                        key: 'phone',
                        label: 'Номер телефону',
                        placeholder: '+380 XX XXX XX XX',
                        autocomplete: 'tel',
                      },
                      {
                        key: 'city',
                        label: 'Місто / Селище',
                        placeholder: 'Наприклад, Львів',
                        autocomplete: 'address-level2',
                      },
                      {
                        key: 'branch',
                        label: 'Відділення або поштомат НП',
                        placeholder: 'Номер відділення чи поштомату',
                        autocomplete: 'off',
                      },
                      {
                        key: 'social',
                        label: 'Нік у Telegram або Instagram',
                        placeholder: '@username',
                        autocomplete: 'off',
                      },
                    ] as const
                  ).map(f => (
                    <label
                      key={f.key}
                      className={`field text-sm font-bold ${f.key === 'social' ? 'wide-field' : ''}`}
                    >
                      {f.label}
                      <input
                        required
                        className="text-base"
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
              <div className="order-totals text-sm font-bold">
                {totals.discount > 0 && (
                  <div className="text-emerald-600">
                    <span>Знижка за 100% передоплату</span>
                    <strong>−{money(totals.discount)}</strong>
                  </div>
                )}
                <div>
                  <span>Передоплата</span>
                  <span>{money(totals.advance)}</span>
                </div>
                <div>
                  <span>Решта при отриманні</span>
                  <span>{money(totals.balance)}</span>
                </div>
                <div className="grand-total text-lg font-black">
                  <span>Разом</span>
                  <span className="text-red-600">{money(totals.total)}</span>
                </div>
                <p className="text-zinc-500 text-xs font-medium">
                  Доставка Новою Поштою оплачується окремо за тарифами перевізника.
                </p>
              </div>
              {error && (
                <p role="alert" className="error-text mb-3 text-sm font-bold">
                  {error}
                </p>
              )}
              <Button
                type="submit"
                size="lg"
                className="w-full interactive-btn h-12 text-base font-extrabold"
                disabled={busy}
              >
                {busy ? 'Оформлюємо…' : 'Підтвердити замовлення'}
                <ArrowRight />
              </Button>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}