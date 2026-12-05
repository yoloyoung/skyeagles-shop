import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import type { Session } from '@supabase/supabase-js';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import {
  generateProductDescription,
  getAdminData,
  invalidateProductsCache,
  saveTelegramSettings,
} from '@/lib/store.functions';
import { categories, money, normalizeSearchText, type Product } from '@/lib/store';

export const Route = createFileRoute('/admin')({
  head: () => ({
    meta: [
      { title: 'Адміністрування — Skyeagles Shop' },
      {
        name: 'description',
        content: 'Захищена панель керування товарами, замовленнями та повідомленнями Skyeagles Shop.',
      },
      { property: 'og:title', content: 'Адміністрування Skyeagles Shop' },
      { property: 'og:description', content: 'Панель керування магазином для адміністратора.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
      { name: 'robots', content: 'noindex,nofollow' },
    ],
  }),
  component: Admin,
});

const PAGE_SIZE = 40;

function resolveAdminImage(raw?: string): string {
  if (!raw) return '';
  if (raw.startsWith('storage:')) {
    const path = raw.slice(8).replace(/^\/+/, '');
    if (!path) return '';
    return supabase.storage.from('product-photos').getPublicUrl(path).data.publicUrl;
  }
  return raw;
}

/**
 * Стискає фото у легкий WebP (до 1200px, ~80-150 КБ замість 2-4 МБ),
 * щоб не спалювати Cached Egress і Storage у Supabase.
 */
async function compressImageToWebp(file: File, maxSide = 1200, quality = 0.82): Promise<Blob> {
  if (typeof document === 'undefined') return file;
  return new Promise(resolve => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width > maxSide || height > maxSide) {
        if (width >= height) {
          height = Math.round((height * maxSide) / width);
          width = maxSide;
        } else {
          width = Math.round((width * maxSide) / height);
          height = maxSide;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        blob => {
          resolve(blob || file);
        },
        'image/webp',
        quality,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve({
        base64: commaIdx !== -1 ? result.slice(commaIdx + 1) : result,
        mimeType: file.type || 'image/jpeg',
      });
    };
    reader.onerror = () => reject(new Error('Не вдалося прочитати фото'));
    reader.readAsDataURL(file);
  });
}

function Admin() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signup, setSignup] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('products');
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [chatId, setChatId] = useState('7883547807');
  const [botToken, setBotToken] = useState('');
  const [tokenConfigured, setTokenConfigured] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'drafts' | 'active'>('all');
  const [catFilter, setCatFilter] = useState('Усі');
  const [page, setPage] = useState(1);

  const load = useServerFn(getAdminData);
  const saveTelegram = useServerFn(saveTelegramSettings);
  const clearServerCache = useServerFn(invalidateProductsCache);
  const queryClient = useQueryClient();

  const adminQuery = useQuery({
    queryKey: ['admin', session?.user.id],
    queryFn: () => load(),
    enabled: ready && session !== null,
  });

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!adminQuery.data) return;
    setChatId(adminQuery.data.settings?.telegram_chat_id || '7883547807');
    setTokenConfigured(adminQuery.data.tokenConfigured);
  }, [adminQuery.data]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, catFilter]);

  const refresh = () => {
    void clearServerCache();
    void queryClient.invalidateQueries({ queryKey: ['admin'] });
    void queryClient.invalidateQueries({ queryKey: ['products'] });
  };

  const allProducts = adminQuery.data?.products ?? [];
  const draftsCount = useMemo(() => allProducts.filter(p => !p.active).length, [allProducts]);

  const filteredProducts = useMemo(() => {
    const q = normalizeSearchText(search);
    return allProducts.filter(p => {
      if (statusFilter === 'drafts' && p.active) return false;
      if (statusFilter === 'active' && !p.active) return false;
      if (catFilter !== 'Усі' && p.category !== catFilter) return false;
      if (q) {
        const hay = normalizeSearchText(`${p.title} ${p.description}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allProducts, search, statusFilter, catFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const paginatedProducts = useMemo(
    () => filteredProducts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredProducts, page],
  );

  return (
    <div className="admin-dark min-h-screen bg-[#09090B] text-zinc-100 pb-16">
      <main className="admin-shell max-w-6xl mx-auto px-4 sm:px-6 pt-6">
        <div className="admin-head border-b border-zinc-800 pb-5 mb-6">
          <div>
            <Link
              to="/"
              className="text-xs text-zinc-400 hover:text-white inline-flex gap-2 items-center mb-3 transition-colors"
            >
              <ArrowLeft size={13} />
              До каталогу
            </Link>
            <h1 className="text-white">
              Skyeagles Shop <span className="text-zinc-500 text-base">/ Адміністрування</span>
            </h1>
          </div>
          {session && (
            <Button
              variant="outline"
              className="bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800 hover:text-white"
              onClick={() => {
                void supabase.auth.signOut();
              }}
            >
              <LogOut />
              Вийти
            </Button>
          )}
        </div>

        {!ready ? (
          <p className="empty-state text-zinc-400">Завантаження…</p>
        ) : !session || recovery ? (
          <div className="admin-login bg-[#121215] border border-zinc-800 rounded-2xl p-6">
            <h2 className="text-xl font-semibold text-white">
              {recovery ? 'Новий пароль' : signup ? 'Створення доступу' : 'Вхід адміністратора'}
            </h2>
            <p className="description text-zinc-400 mt-3">
              {signup
                ? 'Доступ до керування відкриється лише після підтвердження дозволеної пошти.'
                : 'Увійдіть за допомогою пошти та пароля.'}
            </p>
            <form
              onSubmit={async e => {
                e.preventDefault();
                setBusy(true);
                setError('');
                setNotice('');
                try {
                  if (recovery) {
                    const { error: e } = await supabase.auth.updateUser({ password });
                    if (e) throw e;
                    setRecovery(false);
                    setNotice('Пароль оновлено');
                  } else if (signup) {
                    const { error: e } = await supabase.auth.signUp({
                      email,
                      password,
                      options: { emailRedirectTo: window.location.origin + '/admin' },
                    });
                    if (e) throw e;
                    setNotice('Перевірте пошту та підтвердьте адресу, щоб увійти.');
                  } else {
                    const { error: e } = await supabase.auth.signInWithPassword({ email, password });
                    if (e) throw e;
                  }
                } catch {
                  setError('Не вдалося увійти. Перевірте пошту, пароль і підтвердження адреси.');
                } finally {
                  setBusy(false);
                }
              }}
            >
              {!recovery && (
                <label className="field text-zinc-300">
                  Електронна пошта
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="Ваша пошта"
                  />
                </label>
              )}
              <label className="field text-zinc-300">
                Пароль
                <input
                  type="password"
                  autoComplete={signup || recovery ? 'new-password' : 'current-password'}
                  minLength={8}
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Ваш пароль"
                />
              </label>
              {error && (
                <p className="error-text" role="alert">
                  {error}
                </p>
              )}
              {notice && (
                <p role="status" className="text-emerald-400 text-xs">
                  {notice}
                </p>
              )}
              <Button type="submit" disabled={busy}>
                {busy
                  ? 'Зачекайте…'
                  : recovery
                    ? 'Зберегти пароль'
                    : signup
                      ? 'Створити доступ'
                      : 'Увійти'}
                <ArrowRight />
              </Button>
            </form>
            {!recovery && (
              <div className="flex flex-col gap-3 mt-3">
                <Button
                  variant="link"
                  className="text-zinc-400 hover:text-white"
                  onClick={() => {
                    setSignup(!signup);
                    setError('');
                    setNotice('');
                  }}
                >
                  {signup ? 'Уже є доступ? Увійти' : 'Перший вхід? Створити доступ'}
                </Button>
                <Button
                  variant="link"
                  className="text-zinc-400 hover:text-white"
                  disabled={!email}
                  onClick={async () => {
                    const { error } = await supabase.auth.resetPasswordForEmail(email, {
                      redirectTo: window.location.origin + '/admin',
                    });
                    setNotice(
                      error
                        ? 'Не вдалося надіслати лист. Спробуйте пізніше.'
                        : 'Лист для відновлення пароля надіслано.',
                    );
                  }}
                >
                  Забули пароль?
                </Button>
              </div>
            )}
          </div>
        ) : adminQuery.isPending ? (
          <p className="empty-state text-zinc-400">Перевіряємо доступ…</p>
        ) : adminQuery.error ? (
          <div className="empty-state text-zinc-400">
            <p>Доступ лише для адміністратора магазину.</p>
            <p className="mt-2">Перевірте, чи підтверджена дозволена адреса пошти.</p>
          </div>
        ) : (
          adminQuery.data && (
            <>
              <nav className="admin-tabs border-zinc-800" aria-label="Керування магазином">
                {[
                  { id: 'products', title: 'Товари' },
                  { id: 'orders', title: 'Замовлення' },
                  { id: 'telegram', title: 'Telegram' },
                ].map(t => (
                  <Button
                    key={t.id}
                    variant="ghost"
                    className={
                      tab === t.id
                        ? 'bg-white text-zinc-950 hover:bg-zinc-200 hover:text-zinc-950 font-bold'
                        : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                    }
                    onClick={() => setTab(t.id)}
                  >
                    {t.title}
                    {t.id === 'orders' && ` (${adminQuery.data.orders.length})`}
                  </Button>
                ))}
              </nav>

              {tab === 'products' && (
                <>
                  <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
                    <div>
                      <h2 className="text-lg font-bold text-white">
                        Товари ({filteredProducts.length} з {allProducts.length})
                      </h2>
                      <p className="text-xs text-zinc-400">
                        Редагуй назву, ціну, категорію, розміри чи опис прямо в рядку —
                        автозбереження при виході з поля або по Enter.
                      </p>
                    </div>
                    <Button
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                      onClick={() => setEditing('new')}
                    >
                      <Plus />
                      Додати товар
                    </Button>
                  </div>

                  {/* Темна панель пошуку та фільтрів */}
                  <div className="bg-[#121215] border border-zinc-800 rounded-2xl p-3.5 mb-5 flex flex-col gap-3">
                    <div className="flex flex-wrap gap-2 items-center">
                      <div className="relative flex-1 min-w-[220px]">
                        <Search
                          size={16}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
                        />
                        <input
                          type="search"
                          value={search}
                          onChange={e => setSearch(e.target.value)}
                          placeholder="Пошук по назві або опису..."
                          className="w-full h-10 pl-9 pr-3 rounded-xl border border-zinc-700 bg-[#18181B] text-sm font-medium text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-400"
                        />
                      </div>

                      <select
                        value={catFilter}
                        onChange={e => setCatFilter(e.target.value)}
                        className="h-10 px-3 rounded-xl border border-zinc-700 bg-[#18181B] text-sm font-semibold text-zinc-100 focus:outline-none focus:border-zinc-400"
                      >
                        <option value="Усі">Усі категорії</option>
                        {categories.slice(1).map(c => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setStatusFilter('all')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition ${
                          statusFilter === 'all'
                            ? 'bg-white text-zinc-950 border-white'
                            : 'bg-[#18181B] text-zinc-300 border-zinc-700 hover:border-zinc-400'
                        }`}
                      >
                        Усі ({allProducts.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatusFilter('drafts')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition ${
                          statusFilter === 'drafts'
                            ? 'bg-amber-500 text-zinc-950 border-amber-500'
                            : 'bg-[#18181B] text-amber-400 border-amber-500/40 hover:border-amber-400'
                        }`}
                      >
                        Приховані чернетки ({draftsCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatusFilter('active')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition ${
                          statusFilter === 'active'
                            ? 'bg-emerald-500 text-zinc-950 border-emerald-500'
                            : 'bg-[#18181B] text-emerald-400 border-emerald-500/40 hover:border-emerald-400'
                        }`}
                      >
                        На вітрині ({allProducts.length - draftsCount})
                      </button>
                    </div>
                  </div>

                  {/* Список швидкого інлайн-редагування */}
                  <div className="flex flex-col gap-3">
                    {paginatedProducts.map(p => (
                      <QuickProductRow
                        key={p.id}
                        product={p}
                        onOpenModal={() => setEditing(p)}
                        onRefresh={refresh}
                        onError={setError}
                      />
                    ))}
                  </div>

                  {paginatedProducts.length === 0 && (
                    <p className="empty-state text-zinc-500">За таким фільтром товарів не знайдено</p>
                  )}

                  {totalPages > 1 && (
                    <div className="flex items-center justify-between mt-6 pt-4 border-t border-zinc-800">
                      <span className="text-xs font-semibold text-zinc-400">
                        Сторінка {page} з {totalPages}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800 hover:text-white"
                          disabled={page <= 1}
                          onClick={() => {
                            setPage(p => p - 1);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          <ChevronLeft size={16} />
                          Назад
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800 hover:text-white"
                          disabled={page >= totalPages}
                          onClick={() => {
                            setPage(p => p + 1);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          Далі
                          <ChevronRight size={16} />
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {tab === 'orders' && (
                <>
                  <h2 className="font-semibold text-white mb-4">Замовлення</h2>
                  {adminQuery.data.orders.length ? (
                    adminQuery.data.orders.map(order => (
                      <div
                        className="admin-order bg-[#121215] border-zinc-800 text-zinc-200"
                        key={order.id}
                      >
                        <div className="flex justify-between items-center gap-3">
                          <strong className="text-white">
                            №{order.id.slice(0, 8)} · {money(order.total)}
                          </strong>
                          <div className="flex items-center gap-3">
                            <span className="text-zinc-400">
                              {new Date(order.created_at).toLocaleDateString('uk-UA')}
                            </span>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              title="Видалити замовлення"
                              disabled={busy}
                              className="h-8 w-8 bg-zinc-900 border-zinc-700 text-red-400 hover:bg-red-950/60 hover:border-red-700 hover:text-red-300"
                              onClick={async () => {
                                if (busy) return;
                                setBusy(true);
                                setError('');
                                setNotice('');
                                try {
                                  const { error: delError } = await supabase
                                    .from('orders')
                                    .delete()
                                    .eq('id', order.id);
                                  if (delError) throw delError;
                                  setNotice(`Замовлення №${order.id.slice(0, 8)} видалено`);
                                  refresh();
                                } catch (err: any) {
                                  setError(err?.message || 'Не вдалося видалити замовлення');
                                } finally {
                                  setBusy(false);
                                }
                              }}
                            >
                              <Trash2 size={15} />
                            </Button>
                          </div>
                        </div>
                        <p className="text-zinc-300">
                          Передоплата: {money(order.advance)} · Знижка: {money(order.discount)}
                        </p>
                        <p
                          className={
                            order.telegram_status === 'sent' ? 'text-emerald-400' : 'text-red-400'
                          }
                        >
                          {order.telegram_status === 'sent'
                            ? 'Повідомлення Telegram надіслано'
                            : 'Telegram не доставлено — зв’яжіться з покупцем'}
                        </p>
                        <OrderDetails value={order.items} />
                        <OrderDetails value={order.customer} />
                      </div>
                    ))
                  ) : (
                    <p className="empty-state text-zinc-500">Замовлень поки немає</p>
                  )}
                </>
              )}

              {tab === 'telegram' && (
                <form
                  className="admin-form bg-[#121215] border border-zinc-800 rounded-2xl p-6"
                  onSubmit={async e => {
                    e.preventDefault();
                    setBusy(true);
                    setError('');
                    setNotice('');
                    try {
                      const result = await saveTelegram({
                        data: { chatId, botToken: botToken.trim() || undefined },
                      });
                      setBotToken('');
                      setTokenConfigured(result.tokenConfigured);
                      setNotice('Налаштування збережено');
                      refresh();
                    } catch {
                      setError('Не вдалося зберегти налаштування');
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <h2 className="font-semibold text-white">Повідомлення про замовлення</h2>
                  <label className="field text-zinc-300">
                    Chat ID отримувача
                    <input
                      value={chatId}
                      onChange={e => setChatId(e.target.value)}
                      required
                      pattern="-?[0-9]+"
                    />
                  </label>
                  <label className="field text-zinc-300">
                    Токен бота
                    <input
                      type="password"
                      autoComplete="off"
                      value={botToken}
                      onChange={e => setBotToken(e.target.value)}
                      placeholder={
                        tokenConfigured
                          ? 'Токен уже збережено — введіть новий, щоб замінити'
                          : '123456:ABC… або TELEGRAM_BOT_TOKEN у .env'
                      }
                    />
                  </label>
                  <p className="description text-zinc-400">
                    {tokenConfigured
                      ? 'Токен бота налаштовано. Заявки йдуть на цей Chat ID.'
                      : 'Вкажіть токен тут або в TELEGRAM_BOT_TOKEN. За замовчуванням заявки йдуть на 7883547807.'}{' '}
                    Спочатку відкрийте чат із ботом і натисніть «Почати».
                  </p>
                  <Button type="submit" disabled={busy} className="self-start">
                    <Save />
                    Зберегти налаштування
                  </Button>
                </form>
              )}

              {notice && (
                <p role="status" className="text-emerald-400 text-sm mt-5">
                  {notice}
                </p>
              )}
              {error && (
                <p role="alert" className="text-red-400 text-sm mt-5">
                  {error}
                </p>
              )}
            </>
          )
        )}

        <ProductEditor
          product={editing}
          onClose={() => setEditing(null)}
          onSave={() => {
            setEditing(null);
            refresh();
          }}
        />
      </main>
    </div>
  );
}

function QuickProductRow({
  product,
  onOpenModal,
  onRefresh,
  onError,
}: {
  product: Product;
  onOpenModal: () => void;
  onRefresh: () => void;
  onError: (msg: string) => void;
}) {
  const [title, setTitle] = useState(product.title);
  const [price, setPrice] = useState(String(product.price));
  const [category, setCategory] = useState(product.category);
  const [type, setType] = useState(product.type);
  const [sizesText, setSizesText] = useState(product.sizes.join(', '));
  const [description, setDescription] = useState(product.description);
  const [active, setActive] = useState(product.active);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [aiBusy, setAiBusy] = useState(false);

  const runGenerateDesc = useServerFn(generateProductDescription);

  useEffect(() => {
    setTitle(product.title);
    setPrice(String(product.price));
    setCategory(product.category);
    setType(product.type);
    setSizesText(product.sizes.join(', '));
    setDescription(product.description);
    setActive(product.active);
  }, [product]);

  const commitChanges = async (
    overrides?: Partial<{
      title: string;
      price: string;
      category: string;
      type: string;
      sizesText: string;
      description: string;
      active: boolean;
    }>,
  ) => {
    const nextTitle = (overrides?.title ?? title).trim();
    const nextPrice = Math.max(1, Number(overrides?.price ?? price) || 1);
    const nextCategory = overrides?.category ?? category;
    const nextType = overrides?.type ?? type;
    const nextSizesRaw = overrides?.sizesText ?? sizesText;
    const nextDescription = (overrides?.description ?? description).trim();
    const nextActive = overrides?.active ?? active;

    const parsedSizes = nextSizesRaw
      .split(/[,/|\s]+/)
      .map(s => s.trim().toUpperCase())
      .filter(Boolean);
    const finalSizes = parsedSizes.length > 0 ? parsedSizes : ['S', 'M', 'L', 'XL'];

    const isUnchanged =
      nextTitle === product.title &&
      nextPrice === product.price &&
      nextCategory === product.category &&
      nextType === product.type &&
      finalSizes.join(',') === product.sizes.join(',') &&
      nextDescription === product.description &&
      nextActive === product.active;

    if (isUnchanged || !nextTitle) return;

    setSaveState('saving');
    const { error } = await supabase
      .from('products')
      .update({
        title: nextTitle,
        price: nextPrice,
        category: nextCategory,
        type: nextType,
        sizes: finalSizes,
        description: nextDescription || nextTitle,
        active: nextActive,
      })
      .eq('id', product.id);

    if (error) {
      setSaveState('idle');
      onError(`Не вдалося оновити «${nextTitle}»`);
    } else {
      setSaveState('saved');
      onRefresh();
      setTimeout(() => setSaveState('idle'), 1600);
    }
  };

  const handleGenerateRowDesc = async () => {
    if (aiBusy || !title.trim()) return;
    setAiBusy(true);
    try {
      const res = await runGenerateDesc({
        data: {
          title: title.trim(),
          category,
          oldDescription: description,
          imageUrl: product.images?.[0] || '',
        },
      });
      setDescription(res.description);
      await commitChanges({ description: res.description });
    } catch (e) {
      onError(e instanceof Error ? e.message : `Не вдалося згенерувати опис для «${title}»`);
    } finally {
      setAiBusy(false);
    }
  };

  const cover = resolveAdminImage(product.images?.[0]);

  return (
    <div
      className={`rounded-2xl border p-3.5 transition-colors ${
        active
          ? 'bg-[#121215] border-zinc-800 hover:border-zinc-700'
          : 'bg-[#1C170D] border-amber-500/40'
      }`}
    >
      <div className="flex flex-col sm:flex-row gap-3.5 items-start">
        <button
          type="button"
          onClick={onOpenModal}
          title="Відкрити фото та повне редагування"
          className="w-20 h-24 rounded-xl overflow-hidden bg-zinc-900 border border-zinc-700 shrink-0 relative group"
        >
          {cover ? (
            <img src={cover} alt={title} className="w-full h-full object-cover" loading="lazy" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[10px] text-zinc-500">
              Без фото
            </div>
          )}
          <span className="absolute bottom-1 right-1 bg-black/80 text-zinc-200 text-[10px] font-bold px-1.5 py-0.5 rounded">
            {product.images?.length || 0} фото
          </span>
        </button>

        <div className="flex-1 w-full flex flex-col gap-2">
          <div className="flex flex-wrap sm:flex-nowrap gap-2 items-center">
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              onBlur={() => void commitChanges()}
              onKeyDown={e => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
              placeholder="Назва товару"
              className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-zinc-700 bg-[#18181B] text-sm font-extrabold uppercase text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-400"
            />

            <div className="flex items-center gap-1 shrink-0">
              <input
                type="number"
                min={1}
                value={price}
                onChange={e => setPrice(e.target.value)}
                onBlur={() => void commitChanges()}
                onKeyDown={e => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                className="w-24 h-9 px-2.5 rounded-lg border border-zinc-700 bg-[#18181B] text-sm font-black text-red-400 focus:outline-none focus:border-zinc-400"
              />
              <span className="text-xs font-bold text-zinc-400">грн</span>
            </div>

            {saveState === 'saving' && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-zinc-400 shrink-0">
                <Loader2 size={14} className="animate-spin" />
              </span>
            )}
            {saveState === 'saved' && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400 bg-emerald-950/80 border border-emerald-700/50 px-2 py-1 rounded-md shrink-0">
                <Check size={13} /> Збережено
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            <select
              value={category}
              onChange={e => {
                const val = e.target.value;
                setCategory(val);
                void commitChanges({ category: val });
              }}
              className="h-8 px-2.5 rounded-lg border border-zinc-700 bg-[#18181B] text-xs font-bold text-zinc-200 focus:outline-none focus:border-zinc-400"
            >
              {categories.slice(1).map(c => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                const nextType = type === 'stock' ? 'preorder' : 'stock';
                setType(nextType);
                void commitChanges({ type: nextType });
              }}
              className={`h-8 px-3 rounded-lg text-xs font-bold border transition ${
                type === 'stock'
                  ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60 hover:bg-emerald-900/60'
                  : 'bg-sky-950/70 text-sky-300 border-sky-700/60 hover:bg-sky-900/60'
              }`}
              title="Клікни, щоб перемкнути наявність"
            >
              {type === 'stock' ? 'Наявність (UA)' : 'Під замовлення'}
            </button>

            <input
              type="text"
              value={sizesText}
              onChange={e => setSizesText(e.target.value)}
              onBlur={() => void commitChanges()}
              onKeyDown={e => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
              placeholder="Розміри: S, M, L, XL"
              className="flex-1 min-w-[140px] h-8 px-2.5 rounded-lg border border-zinc-700 bg-[#18181B] text-xs font-bold uppercase text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-zinc-400"
            />
          </div>

          <div className="relative">
            <textarea
              rows={2}
              value={description}
              onChange={e => setDescription(e.target.value)}
              onBlur={() => void commitChanges()}
              placeholder="Опис товару та заміри..."
              className="w-full pl-3 pr-24 py-1.5 rounded-lg border border-zinc-800 bg-[#18181B]/70 focus:bg-[#18181B] text-xs sm:text-sm text-zinc-300 leading-snug placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 resize-y"
            />
            <button
              type="button"
              disabled={aiBusy}
              onClick={() => void handleGenerateRowDesc()}
              title="Згенерувати опис по назві та фото в 1 клік"
              className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold bg-violet-600/90 hover:bg-violet-500 disabled:opacity-50 text-white transition"
            >
              {aiBusy ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
              {aiBusy ? 'Генерую...' : 'AI Опис'}
            </button>
          </div>
        </div>

        <div className="flex sm:flex-col gap-1.5 shrink-0 self-end sm:self-start">
          <Button
            variant="outline"
            size="icon"
            title={active ? 'Приховати з вітрини' : 'Опублікувати на вітрину'}
            className={
              active
                ? 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800 hover:text-white'
                : 'border-amber-500/70 bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
            }
            onClick={() => {
              const nextActive = !active;
              setActive(nextActive);
              void commitChanges({ active: nextActive });
            }}
          >
            {active ? <Eye size={16} /> : <EyeOff size={16} />}
          </Button>

          <Button
            variant="outline"
            size="icon"
            title="Керувати фотографіями"
            className="bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800 hover:text-white"
            onClick={onOpenModal}
          >
            <Edit3 size={16} />
          </Button>

          <Button
            variant="outline"
            size="icon"
            title="Видалити товар (без підтвердження)"
            className="bg-zinc-900 border-zinc-700 text-red-400 hover:bg-red-950/60 hover:border-red-700 hover:text-red-300"
            onClick={async () => {
              const paths = product.images
                .filter(image => image.startsWith('storage:'))
                .map(image => image.slice(8));
              if (paths.length) await supabase.storage.from('product-photos').remove(paths);
              const { error } = await supabase.from('products').delete().eq('id', product.id);
              if (error) onError('Не вдалося видалити товар');
              else onRefresh();
            }}
          >
            <Trash2 size={16} />
          </Button>
        </div>
      </div>
    </div>
  );
}

function OrderDetails({ value }: { value: unknown }) {
  if (Array.isArray(value))
    return (
      <>
        {value.map((v, index) => (
          <OrderDetails key={index} value={v} />
        ))}
      </>
    );
  if (value && typeof value === 'object') {
    const labels: Record<string, string> = {
      title: 'Товар',
      size: 'Розмір',
      quantity: 'Кількість',
      price: 'Ціна',
      name: 'Покупець',
      phone: 'Телефон',
      city: 'Місто',
      branch: 'Нова Пошта',
      social: 'Соцмережа',
    };
    return (
      <p className="text-zinc-300">
        {Object.entries(value)
          .filter(([key]) => labels[key])
          .map(([key, v]) => `${labels[key]}: ${String(v)}`)
          .join(' · ')}
      </p>
    );
  }
  return null;
}

const initial = {
  title: '',
  description: '',
  price: 0,
  type: 'stock',
  category: 'Штани',
  sizes: [] as string[],
  images: [] as string[],
  active: true,
  is_sample: false,
};

function ProductEditor({
  product,
  onClose,
  onSave,
}: {
  product: Product | 'new' | null;
  onClose: () => void;
  onSave: () => void;
}) {
  const [form, setForm] = useState(initial);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [error, setError] = useState('');

  const runGenerateDesc = useServerFn(generateProductDescription);

  useEffect(() => {
    if (product) {
      setForm(
        product === 'new'
          ? initial
          : {
              title: product.title,
              description: product.description,
              price: product.price,
              type: product.type,
              category: product.category,
              sizes: product.sizes,
              images: product.images,
              active: product.active,
              is_sample: product.is_sample,
            },
      );
      setFiles([]);
      setError('');
    }
  }, [product]);

  const sizes = ['Кросівки', 'Ботинки', 'Тапки'].includes(form.category)
    ? ['36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46']
    : ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Універсальний'];

  const handleGenerateModalDesc = async () => {
    if (aiBusy) return;
    if (!form.title.trim()) {
      setError('Спочатку введіть назву товару');
      return;
    }
    setAiBusy(true);
    setError('');
    try {
      let imageBase64: string | undefined;
      let imageMimeType: string | undefined;
      if (files.length > 0) {
        const encoded = await fileToBase64(files[0]);
        imageBase64 = encoded.base64;
        imageMimeType = encoded.mimeType;
      }

      const res = await runGenerateDesc({
        data: {
          title: form.title.trim(),
          category: form.category,
          oldDescription: form.description,
          imageUrl: form.images[0] || '',
          imageBase64,
          imageMimeType,
        },
      });
      setForm(prev => ({ ...prev, description: res.description }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не вдалося згенерувати опис');
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <Dialog
      open={product !== null}
      onOpenChange={open => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="checkout-modal bg-[#121215] border-zinc-800 text-zinc-100">
        <DialogTitle className="text-white">
          {product === 'new' ? 'Додати товар' : 'Фото та параметри товару'}
        </DialogTitle>
        <DialogDescription className="text-zinc-400">
          Фото, опис, ціна та доступні розміри
        </DialogDescription>
        <form
          className="admin-form"
          onSubmit={async e => {
            e.preventDefault();
            if (!product || busy) return;
            if (!form.sizes.length) {
              setError('Оберіть доступні розміри');
              return;
            }
            if (!form.images.length && !files.length) {
              setError('Додайте хоча б одне фото');
              return;
            }
            setBusy(true);
            setError('');
            try {
              const images = [...form.images];
              for (const file of files) {
                const compressed = await compressImageToWebp(file);
                const isWebp = compressed.type === 'image/webp';
                const ext = isWebp
                  ? 'webp'
                  : file.type === 'image/png'
                    ? 'png'
                    : 'jpg';
                const path = `${crypto.randomUUID()}.${ext}`;
                const { error } = await supabase.storage
                  .from('product-photos')
                  .upload(path, compressed, {
                    contentType: isWebp ? 'image/webp' : file.type || 'image/jpeg',
                    cacheControl: '31536000',
                    upsert: true,
                  });
                if (error) throw error;
                const { data: pub } = supabase.storage
                  .from('product-photos')
                  .getPublicUrl(path);
                images.push(pub.publicUrl || `storage:${path}`);
              }
              const record: Record<string, unknown> = {
                ...form,
                images,
                ...(product === 'new' ? { sort_order: Math.floor(Date.now() / 1000) } : {}),
              };

              const { error } =
                product === 'new'
                  ? await supabase.from('products').insert(record)
                  : await supabase.from('products').update(record).eq('id', product.id);
              if (error) throw error;
              onSave();
            } catch {
              setError('Не вдалося зберегти товар. Перевірте доступ і фото (до 10 МБ).');
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="field text-zinc-300">
            Назва товару
            <input
              required
              className="bg-[#18181B] border-zinc-700 text-white"
              value={form.title}
              onChange={e => setForm(prev => ({ ...prev, title: e.target.value }))}
            />
          </label>
          <div className="field text-zinc-300">
            <div className="flex items-center justify-between mb-1">
              <span>Опис товару та заміри</span>
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => void handleGenerateModalDesc()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white transition"
              >
                {aiBusy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                {aiBusy ? 'Генерую опис…' : 'Згенерувати AI опис'}
              </button>
            </div>
            <textarea
              rows={5}
              required
              className="bg-[#18181B] border-zinc-700 text-white"
              value={form.description}
              onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
            />
          </div>
          <div className="form-grid">
            <label className="field text-zinc-300">
              Ціна, грн
              <input
                type="number"
                min={1}
                step={1}
                required
                className="bg-[#18181B] border-zinc-700 text-white"
                value={form.price || ''}
                onChange={e => setForm(prev => ({ ...prev, price: Number(e.target.value) }))}
              />
            </label>
            <label className="field text-zinc-300">
              Тип товару
              <select
                className="bg-[#18181B] border-zinc-700 text-white"
                value={form.type}
                onChange={e => setForm(prev => ({ ...prev, type: e.target.value }))}
              >
                <option value="stock">Наявність в Україні</option>
                <option value="preorder">Під замовлення</option>
              </select>
            </label>
            <label className="field text-zinc-300">
              Категорія
              <select
                className="bg-[#18181B] border-zinc-700 text-white"
                value={form.category}
                onChange={e =>
                  setForm(prev => ({ ...prev, category: e.target.value, sizes: [] }))
                }
              >
                {categories.slice(1).map(c => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          <div>
            <p className="form-label text-zinc-300 mb-3">Доступні розміри</p>
            <div className="flex flex-wrap gap-4">
              {sizes.map(s => (
                <label key={s} className="text-xs text-zinc-200 flex gap-2">
                  <input
                    type="checkbox"
                    checked={form.sizes.includes(s)}
                    onChange={e =>
                      setForm(prev => ({
                        ...prev,
                        sizes: e.target.checked
                          ? [...prev.sizes, s]
                          : prev.sizes.filter(v => v !== s),
                      }))
                    }
                  />
                  {s}
                </label>
              ))}
            </div>
          </div>
          <div>
            <p className="form-label text-zinc-300 mb-2">Фотографії</p>
            {form.images.map((image, index) => (
              <div
                key={`${image}-${index}`}
                className="flex items-center justify-between text-xs text-zinc-300 border-b border-zinc-800 py-2"
              >
                <div className="flex items-center gap-2">
                  <img
                    src={resolveAdminImage(image)}
                    alt=""
                    className="w-10 h-10 object-cover rounded border border-zinc-700"
                  />
                  <span>Фото {index + 1}</span>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  type="button"
                  className="text-zinc-400 hover:text-red-400"
                  aria-label={`Видалити фото ${index + 1}`}
                  onClick={() =>
                    setForm(prev => ({
                      ...prev,
                      images: prev.images.filter((_, n) => n !== index),
                    }))
                  }
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
            <label className="field text-zinc-300 mt-3">
              <span className="flex items-center gap-2">
                <Upload size={15} />
                Додати фото (до 10 МБ кожне, автостиснення в WebP)
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={e => {
                  const selected = Array.from(e.target.files ?? []);
                  if (selected.some(f => f.size > 10 * 1024 * 1024)) {
                    setError('Фото має бути не більше 10 МБ');
                    return;
                  }
                  setFiles(selected);
                }}
              />
            </label>
            {files.length > 0 && (
              <p className="description text-zinc-400 mt-2">Обрано фото: {files.length}</p>
            )}
          </div>
          <label className="text-xs text-zinc-300 flex gap-2">
            <input
              type="checkbox"
              checked={form.active}
              onChange={e => setForm(prev => ({ ...prev, active: e.target.checked }))}
            />
            Показувати в каталозі
          </label>
          <label className="text-xs text-zinc-300 flex gap-2">
            <input
              type="checkbox"
              checked={form.is_sample}
              onChange={e => setForm(prev => ({ ...prev, is_sample: e.target.checked }))}
            />
            Ілюстративний зразок (не можна замовити)
          </label>
          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy}>
            <Save />
            {busy ? 'Зберігаємо…' : 'Зберегти товар'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}