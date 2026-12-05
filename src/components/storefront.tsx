import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { queryOptions, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  CheckCheck,
  ExternalLink,
  Instagram,
  Minus,
  Package,
  Plus,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { CheckoutDialog } from '@/components/checkout-form';
import { supabase } from '@/integrations/supabase/client';
import { listProducts } from '@/lib/store.functions';
import {
  categoryGroups,
  getPromoPricing,
  groupNames,
  money,
  normalizeSearchText,
  PRICE_ANCHOR_PROMO,
  type CartItem,
  type Product,
} from '@/lib/store';

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=80';

const INITIAL_BATCH_SIZE = 24;
const BATCH_STEP = 24;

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

const ProductCard = memo(function ProductCard({
  product,
  eager,
  onSelect,
}: {
  product: Product;
  eager: boolean;
  onSelect: (p: Product) => void;
}) {
  const cover = getProductImages(product.images)[0];
  const displaySizes = product.sizes.slice(0, 5);
  const extraSizesCount = Math.max(0, product.sizes.length - 5);
  const pricing = getPromoPricing(product.price, product.id);
  const cleanName = cleanProductTitle(product.title);

  return (
    <div className="product-card-reveal is-visible">
      <button
        type="button"
        onClick={() => onSelect(product)}
        aria-label={`Переглянути ${cleanName}`}
        className="product-card product-card-live group w-full h-auto flex flex-col items-stretch text-left p-0 bg-transparent border-0 cursor-pointer"
      >
        <div className="product-photo relative w-full aspect-[4/5] overflow-hidden bg-zinc-100 rounded-2xl">
          <img
            src={cover}
            alt={cleanName}
            className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
          />
          <span className="product-badge text-xs font-bold">
            <span className="status-dot" />
            {product.type === 'stock' ? 'В наявності' : 'Під замовлення'}
          </span>
          {pricing.isPromo && (
            <span className="absolute right-2.5 top-2.5 rounded-md bg-red-600 px-2 py-0.5 text-[10px] sm:text-xs font-black text-white shadow-sm whitespace-nowrap">
              −{pricing.discountPercent}%
            </span>
          )}
          <span className="card-arrow">
            <ArrowUpRight size={16} />
          </span>
        </div>

        <div className="product-category mt-3 text-xs font-bold uppercase tracking-wider text-zinc-500">
          <span>{product.category}</span>
          {product.is_sample && <span>Зразок</span>}
        </div>

        <h3 className="mt-1 text-[15px] sm:text-[16px] font-black uppercase tracking-tight text-zinc-950 leading-snug line-clamp-2">
          {cleanName}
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
              {money(product.price)}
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
            {extraSizesCount > 0 && <span className="size-chip-badge">+{extraSizesCount}</span>}
          </div>
        )}
      </button>
    </div>
  );
});

function ProductPreviewModal({
  product,
  onClose,
  onAddToCart,
  onOrderNow,
}: {
  product: Product | null;
  onClose: () => void;
  onAddToCart: (product: Product, size: string) => void;
  onOrderNow: (product: Product, size: string) => void;
}) {
  const [size, setSize] = useState('');
  const [photo, setPhoto] = useState(0);
  const galleryRef = useRef<HTMLDivElement | null>(null);
  const isProgrammaticScroll = useRef(false);

  useEffect(() => {
    if (!product) return;
    setSize(product.sizes[0] ?? '');
    setPhoto(0);
    if (galleryRef.current) {
      galleryRef.current.scrollLeft = 0;
    }
  }, [product]);

  if (!product) return null;

  const images = getProductImages(product.images);
  const pricing = getPromoPricing(product.price, product.id);
  const cleanName = cleanProductTitle(product.title);

  const scrollToSlide = (index: number) => {
    setPhoto(index);
    const el = galleryRef.current;
    if (!el) return;
    isProgrammaticScroll.current = true;
    el.scrollTo({
      left: index * el.clientWidth,
      behavior: 'auto',
    });
    requestAnimationFrame(() => {
      isProgrammaticScroll.current = false;
    });
  };

  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="product-modal relative [&>button:last-child]:hidden">
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрити вікно товару"
          className="fixed sm:absolute top-3.5 right-3.5 z-50 h-11 w-11 rounded-full bg-zinc-950/90 hover:bg-zinc-950 text-white shadow-lg flex items-center justify-center transition active:scale-90 border border-white/15"
        >
          <X className="w-6 h-6 stroke-[2.5]" />
        </button>

        <div className="detail-grid">
          <div className="min-w-0">
            <div className="relative w-full h-[330px] sm:h-[430px] bg-zinc-100 rounded-2xl overflow-hidden border border-zinc-200/70">
              <div
                ref={galleryRef}
                onScroll={e => {
                  if (isProgrammaticScroll.current) return;
                  const el = e.currentTarget;
                  if (el.clientWidth > 0) {
                    const idx = Math.round(el.scrollLeft / el.clientWidth);
                    if (idx !== photo && idx >= 0 && idx < images.length) {
                      setPhoto(idx);
                    }
                  }
                }}
                className="flex w-full h-full overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden touch-pan-x"
              >
                {images.map((img, idx) => (
                  <div
                    key={`${img}-${idx}`}
                    className="w-full h-full shrink-0 snap-center flex items-center justify-center p-2 sm:p-3"
                  >
                    <img
                      src={img}
                      alt={`${cleanName} — фото ${idx + 1}`}
                      className="w-full h-full object-contain select-none pointer-events-none"
                      draggable={false}
                      decoding="async"
                    />
                  </div>
                ))}
              </div>

              {images.length > 1 && (
                <>
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-zinc-950/75 px-3 py-1.5 rounded-full">
                    {images.map((_, i) => (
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

                  <span className="absolute top-3 left-3 rounded-full bg-zinc-950/80 px-2.5 py-1 text-xs font-extrabold text-white">
                    {photo + 1} / {images.length}
                  </span>
                </>
              )}
            </div>

            {images.length > 1 && (
              <div className="thumb-row mt-2.5">
                {images.map((image, index) => (
                  <button
                    key={`thumb-${image}-${index}`}
                    type="button"
                    aria-label={`Фото ${index + 1}`}
                    onClick={() => scrollToSlide(index)}
                    className={`w-14 h-14 sm:w-16 sm:h-16 shrink-0 rounded-xl overflow-hidden border-2 transition-colors bg-zinc-100 ${
                      index === photo
                        ? 'border-zinc-950 opacity-100'
                        : 'border-transparent opacity-65 hover:opacity-95'
                    }`}
                  >
                    <img
                      src={image}
                      alt=""
                      className="w-full h-full object-cover"
                      decoding="async"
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

          <div className="detail-copy">
            <div className="pr-10">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                <span className="status-dot" />
                {product.category} ·{' '}
                {product.type === 'stock'
                  ? 'В наявності (Україна)'
                  : 'Під замовлення (13–18 днів)'}
              </div>
              <DialogTitle className="text-xl sm:text-2xl font-black uppercase text-zinc-950 mt-1.5 leading-tight">
                {cleanName}
              </DialogTitle>
              <Link
                to="/product/$id"
                params={{ id: product.id }}
                onClick={onClose}
                className="inline-flex items-center gap-1 text-xs font-bold text-zinc-500 hover:text-zinc-950 mt-1.5 transition"
              >
                Відкрити окрему сторінку товару <ExternalLink size={12} />
              </Link>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-100/90 rounded-2xl px-4 py-3">
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-600 whitespace-nowrap">
                  {pricing.isPromo ? 'Акційна ціна' : 'Ціна'}
                </span>
                {pricing.isPromo && (
                  <span className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-black text-white whitespace-nowrap shrink-0">
                    −{pricing.discountPercent}%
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
                {product.sizes.map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSize(s)}
                    aria-pressed={size === s}
                    className={`min-w-[48px] h-11 px-4 rounded-xl border-2 text-sm font-black transition-colors ${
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

            <div className="bg-zinc-50 border border-zinc-200/80 rounded-2xl p-3.5 sm:p-4">
              <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-zinc-900 mb-2">
                Деталі та заміри
              </h3>
              <DialogDescription className="text-sm sm:text-[15px] font-medium text-zinc-800 leading-relaxed whitespace-pre-line">
                {product.description}
              </DialogDescription>
            </div>

            <div className="detail-actions">
              <Button
                className="h-12 text-base font-extrabold rounded-xl shadow-md"
                disabled={!size || product.is_sample}
                onClick={() => onOrderNow(product, size)}
              >
                Замовити зараз
                <ArrowRight />
              </Button>
              <Button
                variant="outline"
                className="h-11 text-sm sm:text-base font-bold rounded-xl border-zinc-300"
                disabled={!size || product.is_sample}
                onClick={() => onAddToCart(product, size)}
              >
                <ShoppingBag />
                Додати в кошик
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function Storefront() {
  const { data: products } = useSuspenseQuery(productsQuery);
  const queryClient = useQueryClient();
  const [type, setType] = useState('stock');
  const [group, setGroup] = useState<string>('Всі товари');
  const [subCategory, setSubCategory] = useState<string>('Усі');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_BATCH_SIZE);
  const [selected, setSelected] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkout, setCheckout] = useState<CartItem[] | null>(null);
  const [toast, setToast] = useState('');
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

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

  const catalog = useMemo(() => products.filter(p => !p.is_sample), [products]);

  const stockCount = useMemo(
    () => catalog.filter(p => p.type === 'stock').length,
    [catalog],
  );
  const preorderCount = catalog.length - stockCount;

  const byType = useMemo(() => catalog.filter(p => p.type === type), [catalog, type]);

  const activeGroupSubs = useMemo(
    () => (group === 'Всі товари' ? [] : (categoryGroups[group] ?? [])),
    [group],
  );

  const availableSubs = useMemo(
    () => activeGroupSubs.filter(sub => byType.some(p => p.category === sub)),
    [activeGroupSubs, byType],
  );

  const normalizedSearch = useMemo(() => normalizeSearchText(searchQuery), [searchQuery]);
  const searchTokens = useMemo(
    () => (normalizedSearch ? normalizedSearch.split(/\s+/).filter(Boolean) : []),
    [normalizedSearch],
  );

  const visible = useMemo(() => {
    return byType.filter(p => {
      if (searchTokens.length > 0) {
        const haystack = normalizeSearchText(
          `${cleanProductTitle(p.title)} ${p.category} ${p.description}`,
        );
        return searchTokens.every(token => haystack.includes(token));
      }

      if (group === 'Всі товари') return true;
      if (subCategory !== 'Усі') return p.category === subCategory;
      return activeGroupSubs.includes(p.category);
    });
  }, [byType, searchTokens, group, subCategory, activeGroupSubs]);

  useEffect(() => {
    setVisibleLimit(INITIAL_BATCH_SIZE);
  }, [type, group, subCategory, normalizedSearch]);

  useEffect(() => {
    const node = loadMoreRef.current;
    if (!node || visibleLimit >= visible.length) return;

    const observer = new IntersectionObserver(
      entries => {
        if (entries[0]?.isIntersecting) {
          setVisibleLimit(prev => Math.min(prev + BATCH_STEP, visible.length));
        }
      },
      { rootMargin: '600px' },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [visibleLimit, visible.length]);

  const renderedProducts = useMemo(
    () => visible.slice(0, visibleLimit),
    [visible, visibleLimit],
  );

  const count = useMemo(() => cart.reduce((sum, i) => sum + i.quantity, 0), [cart]);

  const handleSelectProduct = useCallback((p: Product) => {
    setSelected(p);
  }, []);

  const handleCloseModal = useCallback(() => {
    setSelected(null);
  }, []);

  const handleAddToCart = useCallback((product: Product, chosenSize: string) => {
    if (!chosenSize || product.is_sample) return;
    setCart(prev => {
      const match = prev.find(i => i.product.id === product.id && i.size === chosenSize);
      return match
        ? prev.map(i => (i === match ? { ...i, quantity: i.quantity + 1 } : i))
        : [...prev, { product, size: chosenSize, quantity: 1 }];
    });
    setSelected(null);
    setToast('Закинули в кошик 🔥');
  }, []);

  const handleOrderNow = useCallback((product: Product, chosenSize: string) => {
    if (!chosenSize || product.is_sample) return;
    setSelected(null);
    setCheckout([{ product, size: chosenSize, quantity: 1 }]);
  }, []);

  return (
    <div className="animate-page-enter">
      <div className="announcement">
        <Tag size={15} className="text-red-500 shrink-0" />
        {PRICE_ANCHOR_PROMO.enabled ? (
          <span>
            Спеціальні ціни зі знижками <strong>до −{PRICE_ANCHOR_PROMO.maxPercent}%</strong> на весь каталог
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
              className="social-link text-sm font-semibold"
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
              className="social-link text-sm font-semibold"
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
                className="text-sm font-bold h-11 px-4"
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
                STREETWEAR · АРХІВ ТА НОВІ ДРОПИ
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

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <nav className="stock-tabs w-full lg:w-auto lg:flex-1" aria-label="Тип товарів">
              {['stock', 'preorder'].map(t => (
                <Button
                  key={t}
                  variant="ghost"
                  className={type === t ? 'active' : ''}
                  aria-pressed={type === t}
                  onClick={() => {
                    if (type === t) return;
                    setType(t);
                    setGroup('Всі товари');
                    setSubCategory('Усі');
                  }}
                >
                  {t === 'stock' ? <Package size={18} /> : <Truck size={18} />}
                  {t === 'stock' ? 'В наявності (Україна)' : 'Під замовлення (13–18 днів)'}
                  <span className="tab-count text-xs font-extrabold">
                    {t === 'stock' ? stockCount : preorderCount}
                  </span>
                </Button>
              ))}
            </nav>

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

          <div className="filter-bar">
            <nav className="category-list" aria-label="Розділи">
              {groupNames.map(g => (
                <Button
                  key={g}
                  variant={!normalizedSearch && group === g ? 'selected' : 'category'}
                  className="h-10 px-4 text-sm font-bold"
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

          {!normalizedSearch && group !== 'Всі товари' && availableSubs.length > 0 && (
            <div className="filter-bar mt-2 pt-2 border-t border-border/60">
              <nav className="category-list" aria-label="Підкатегорії">
                <Button
                  variant={subCategory === 'Усі' ? 'selected' : 'category'}
                  className="h-9 px-3.5 text-xs sm:text-sm font-bold"
                  onClick={() => setSubCategory('Усі')}
                  aria-pressed={subCategory === 'Усі'}
                >
                  Усе в розділі
                </Button>
                {availableSubs.map(sub => (
                  <Button
                    key={sub}
                    variant={subCategory === sub ? 'selected' : 'category'}
                    className="h-9 px-3.5 text-xs sm:text-sm font-bold"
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

          <section className="catalog-grid" aria-label="Каталог товарів">
            {renderedProducts.map((p, idx) => (
              <ProductCard
                key={p.id}
                product={p}
                eager={idx < 8}
                onSelect={handleSelectProduct}
              />
            ))}
          </section>

          {visibleLimit < visible.length && (
            <div ref={loadMoreRef} className="mt-8 flex justify-center">
              <Button
                variant="outline"
                className="h-11 px-6 rounded-xl font-bold text-sm border-zinc-300"
                onClick={() =>
                  setVisibleLimit(prev => Math.min(prev + BATCH_STEP, visible.length))
                }
              >
                Показати ще ({visible.length - visibleLimit})
              </Button>
            </div>
          )}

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
                  Накладений платіж по передоплаті 150 грн або повна оплата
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
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-zinc-950 px-6 py-3.5 text-sm font-bold text-white shadow-xl flex gap-2.5 items-center"
        >
          <CheckCheck size={18} className="text-emerald-400" />
          {toast}
        </div>
      )}

      {/* Ізольована модалка товару */}
      <ProductPreviewModal
        product={selected}
        onClose={handleCloseModal}
        onAddToCart={handleAddToCart}
        onOrderNow={handleOrderNow}
      />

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
                        {money(
                          getPromoPricing(i.product.price, i.product.id).finalPrice * i.quantity,
                        )}
                      </strong>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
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
                      (sum, i) =>
                        sum + getPromoPricing(i.product.price, i.product.id).finalPrice * i.quantity,
                      0,
                    ),
                  )}
                </span>
              </div>
              <Button
                className="w-full h-12 text-base font-extrabold"
                size="lg"
                onClick={() => {
                  const itemsToCheckout = [...cart];
                  setCartOpen(false);
                  setCheckout(itemsToCheckout);
                }}
              >
                Оформити замовлення <ArrowRight />
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <CheckoutDialog
        items={checkout}
        onClose={() => setCheckout(null)}
        onSuccess={() => setCart([])}
      />
    </div>
  );
}