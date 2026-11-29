import { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Loader2,
  MapPin,
  Package,
  Ruler,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  getNovaPoshtaWarehouses,
  searchNovaPoshtaCities,
  submitOrder,
  type NpCityOption,
  type NpWarehouseOption,
} from '@/lib/store.functions';
import {
  calculateOrder,
  getPromoPricing,
  money,
  PHONE_COUNTRIES,
  validateFullName,
  type CartItem,
  type Payments,
} from '@/lib/store';

function getFirstImage(images?: string[] | null): string {
  const valid = (images ?? []).find(img => Boolean(img && img.trim()));
  return (
    valid ||
    'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=80'
  );
}

function cleanTitle(title: string): string {
  return title.replace(/[⚡🔥‼️❗️✅💥]+/g, '').trim();
}

export function CheckoutDialog({
  items,
  onClose,
  onSuccess,
}: {
  items: CartItem[] | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const formId = useId();
  const [payments, setPayments] = useState<Payments>({ stock: 'advance', preorder: 'half' });
  const [name, setName] = useState('');
  const [countryCode, setCountryCode] = useState<(typeof PHONE_COUNTRIES)[number]['code']>('UA');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [city, setCity] = useState('');
  const [selectedCityRef, setSelectedCityRef] = useState('');
  const [citySuggestions, setCitySuggestions] = useState<NpCityOption[]>([]);
  const [cityLoading, setCityLoading] = useState(false);
  const [cityDropdownOpen, setCityDropdownOpen] = useState(false);
  const [npConfigured, setNpConfigured] = useState(true);

  const [branch, setBranch] = useState('');
  const [warehouses, setWarehouses] = useState<NpWarehouseOption[]>([]);
  const [warehousesLoading, setWarehousesLoading] = useState(false);
  const [branchDropdownOpen, setBranchDropdownOpen] = useState(false);
  const [warehouseTab, setWarehouseTab] = useState<'all' | 'branch' | 'postomat'>('all');

  const [social, setSocial] = useState('');
  const [touched, setTouched] = useState<{
    name?: boolean;
    phone?: boolean;
    city?: boolean;
    branch?: boolean;
    social?: boolean;
  }>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [orderId, setOrderId] = useState('');
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());

  const cityBoxRef = useRef<HTMLDivElement | null>(null);
  const branchBoxRef = useRef<HTMLDivElement | null>(null);

  const selectedCountry =
    PHONE_COUNTRIES.find(c => c.code === countryCode) ?? PHONE_COUNTRIES[0];

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (cityBoxRef.current && !cityBoxRef.current.contains(e.target as Node)) {
        setCityDropdownOpen(false);
      }
      if (branchBoxRef.current && !branchBoxRef.current.contains(e.target as Node)) {
        setBranchDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const q = city.trim();
    if (selectedCityRef || q.length < 2) {
      setCitySuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      setCityLoading(true);
      try {
        const res = await searchNovaPoshtaCities({ data: { query: q } });
        setNpConfigured(res.configured);
        setCitySuggestions(res.cities);
        if (res.cities.length > 0) {
          setCityDropdownOpen(true);
        }
      } catch {
        setCitySuggestions([]);
      } finally {
        setCityLoading(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [city, selectedCityRef]);

  useEffect(() => {
    if (!selectedCityRef) {
      setWarehouses([]);
      return;
    }

    let cancelled = false;
    setWarehousesLoading(true);
    getNovaPoshtaWarehouses({ data: { cityRef: selectedCityRef } })
      .then(list => {
        if (!cancelled) {
          setWarehouses(list);
          setBranchDropdownOpen(true);
        }
      })
      .catch(() => {
        if (!cancelled) setWarehouses([]);
      })
      .finally(() => {
        if (!cancelled) setWarehousesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCityRef]);

  if (!items) return null;

  const totals = calculateOrder(items, payments);

  const nameError = validateFullName(name);
  const phoneError =
    phoneDigits.length !== selectedCountry.digits
      ? `Введіть ${selectedCountry.digits} цифр номера після ${selectedCountry.dial}`
      : null;
  const cityError = city.trim().length < 2 ? 'Оберіть або вкажіть місто доставки' : null;
  const branchError =
    branch.trim().length < 1 ? 'Оберіть або вкажіть відділення чи поштомат НП' : null;
  const socialError =
    social.trim().length < 2 ? 'Вкажіть нік у Telegram або Instagram для зв’язку' : null;

  const handlePhoneInput = (raw: string) => {
    let digits = raw.replace(/\D/g, '');
    if (countryCode === 'UA' && digits.startsWith('380') && digits.length > 9) {
      digits = digits.slice(3);
    } else if (countryCode === 'UA' && digits.startsWith('0') && digits.length === 10) {
      digits = digits.slice(1);
    }
    setPhoneDigits(digits.slice(0, selectedCountry.digits));
  };

  const filteredWarehouses = warehouses.filter(w => {
    if (warehouseTab === 'branch' && w.isPostomat) return false;
    if (warehouseTab === 'postomat' && !w.isPostomat) return false;
    const q = branch.trim().toLowerCase();
    if (!q) return true;
    return w.description.toLowerCase().includes(q) || w.number.toLowerCase().includes(q);
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ name: true, phone: true, city: true, branch: true, social: true });

    if (nameError || phoneError || cityError || branchError || socialError) {
      setError(
        nameError || phoneError || cityError || branchError || socialError || 'Перевірте поля форми',
      );
      return;
    }

    setBusy(true);
    setError('');
    try {
      const fullPhone = `${selectedCountry.dial}${phoneDigits}`;
      const result = await submitOrder({
        data: {
          requestId,
          items: items.map(i => ({ id: i.product.id, size: i.size, quantity: i.quantity })),
          payments,
          customer: {
            name: name.trim().replace(/\s+/g, ' '),
            phone: fullPhone,
            city: city.trim(),
            branch: branch.trim(),
            social: social.trim(),
          },
        },
      });
      setOrderId(result.id.slice(0, 8).toUpperCase());
      setRequestId(crypto.randomUUID());
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка відправки замовлення');
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    setOrderId('');
    setError('');
    setTouched({});
    onClose();
  };

  const stockOptions: Array<{
    key: Payments['stock'];
    title: string;
    badge?: { text: string; tone: 'emerald' | 'zinc' };
    desc: string;
  }> = [
    {
      key: 'cod',
      title: 'Накладний платіж',
      desc: 'Оплата повної суми при отриманні та огляді на Новій Пошті',
    },
    {
      key: 'advance',
      title: 'Накладний платіж по передоплаті',
      badge: { text: 'Популярний', tone: 'emerald' },
      desc: 'Передоплата 150 грн зараз, решта при огляді на НП',
    },
    {
      key: 'full',
      title: 'Повна оплата',
      badge: { text: 'Вигідно', tone: 'zinc' },
      desc: 'Оплата 100% на карту — без комісії Нової Пошти за переказ коштів',
    },
  ];

  return (
    <Dialog open onOpenChange={open => !open && close()}>
      <DialogContent className="checkout-modal w-[95vw] sm:w-full max-w-[660px] max-h-[92dvh] overflow-y-auto overflow-x-hidden p-4 sm:p-6 rounded-2xl sm:rounded-3xl [&>button:last-child]:hidden">
        <button
          type="button"
          onClick={close}
          aria-label="Закрити форму замовлення"
          className="fixed sm:absolute top-3 right-3 sm:top-4 sm:right-4 z-50 h-10 w-10 sm:h-11 sm:w-11 rounded-full bg-zinc-950/90 hover:bg-zinc-950 text-white shadow-lg backdrop-blur-md flex items-center justify-center transition active:scale-90 border border-white/15"
        >
          <X className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.5]" />
        </button>

        {orderId ? (
          <div className="success-box text-center py-6 sm:py-8 px-2 animate-catalog-switch">
            <CheckCircle2 className="mx-auto mb-3 text-emerald-600" size={52} />
            <div className="inline-block rounded-full bg-emerald-50 border border-emerald-200 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-emerald-800 mb-3">
              Замовлення #{orderId} прийнято
            </div>
            <DialogTitle className="text-xl sm:text-3xl font-black uppercase text-zinc-950">
              Дякуємо за замовлення!
            </DialogTitle>
            <DialogDescription className="text-sm sm:text-base font-medium text-zinc-700 mt-3 max-w-md mx-auto leading-relaxed">
              Заявка вже у менеджера в Telegram. Найближчим часом ми напишемо вам у{' '}
              <strong className="text-zinc-950">{social}</strong> для підтвердження розміру та
              відправки реквізитів.
            </DialogDescription>
            <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
              <Button
                className="interactive-btn h-12 px-8 text-base font-extrabold rounded-xl"
                onClick={close}
              >
                Повернутись у магазин
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="checkout-form min-w-0" noValidate>
            <div className="pr-10 sm:pr-11">
              <DialogTitle className="text-lg sm:text-2xl font-black uppercase tracking-tight text-zinc-950 leading-tight">
                Оформлення замовлення
              </DialogTitle>
              <DialogDescription className="text-xs sm:text-sm font-semibold text-zinc-600 mt-1">
                Доставка Новою Поштою · Оплата після підтвердження менеджером
              </DialogDescription>
            </div>

            {/* Міні-картка товарів */}
            <div className="bg-zinc-50 border border-zinc-200/90 rounded-2xl p-3 sm:p-3.5 mt-3.5 space-y-2.5">
              {items.map(i => {
                const linePrice = getPromoPricing(i.product.price).finalPrice * i.quantity;
                return (
                  <div
                    key={`${i.product.id}-${i.size}`}
                    className="flex items-center gap-2.5 sm:gap-3 min-w-0"
                  >
                    <img
                      src={getFirstImage(i.product.images)}
                      alt={i.product.title}
                      className="w-12 h-14 sm:w-14 sm:h-16 rounded-xl object-cover bg-white border border-zinc-200 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-black uppercase text-zinc-950 line-clamp-2 sm:truncate">
                        {cleanTitle(i.product.title)}
                      </p>
                      <p className="text-[11px] sm:text-xs font-semibold text-zinc-600 mt-0.5">
                        Розмір: <strong className="text-zinc-950">{i.size}</strong> · {i.quantity}{' '}
                        шт.
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-sm sm:text-base font-black text-red-600 whitespace-nowrap">
                        {money(linePrice)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Крок 1: Спосіб оплати */}
            {totals.stock > 0 && (
              <div className="mt-4">
                <h3 className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-zinc-800 mb-2">
                  1. Спосіб оплати (Товари в наявності)
                </h3>
                <div className="grid grid-cols-1 gap-2">
                  {stockOptions.map(opt => {
                    const active = payments.stock === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setPayments(p => ({ ...p, stock: opt.key }))}
                        className={`w-full text-left p-3 sm:p-3.5 rounded-xl border-2 transition-all flex items-start gap-2.5 sm:gap-3 ${
                          active
                            ? 'border-zinc-950 bg-zinc-950 text-white shadow-sm'
                            : 'border-zinc-200 bg-white text-zinc-950 hover:border-zinc-400'
                        }`}
                      >
                        <div
                          className={`mt-0.5 h-4 w-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            active ? 'border-white' : 'border-zinc-400'
                          }`}
                        >
                          {active && <div className="h-2 w-2 rounded-full bg-white" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="font-extrabold text-xs sm:text-sm leading-snug">
                              {opt.title}
                            </span>
                            {opt.badge && (
                              <span
                                className={`text-[10px] sm:text-[11px] font-extrabold px-2 py-0.5 rounded-md whitespace-nowrap ${
                                  opt.badge.tone === 'emerald'
                                    ? 'bg-emerald-500 text-white'
                                    : active
                                      ? 'bg-white/20 text-white'
                                      : 'bg-zinc-100 text-zinc-800'
                                }`}
                              >
                                {opt.badge.text}
                              </span>
                            )}
                          </div>
                          <p
                            className={`text-[11px] sm:text-xs mt-1 leading-snug ${
                              active ? 'text-zinc-300' : 'text-zinc-600'
                            }`}
                          >
                            {opt.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {totals.preorder > 0 && (
              <div className="mt-4">
                <h3 className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-zinc-800 mb-2">
                  Спосіб оплати (Товари під замовлення)
                </h3>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => setPayments(p => ({ ...p, preorder: 'half' }))}
                    className={`w-full text-left p-3 sm:p-3.5 rounded-xl border-2 transition-all flex items-start gap-2.5 sm:gap-3 ${
                      payments.preorder === 'half'
                        ? 'border-zinc-950 bg-zinc-950 text-white shadow-sm'
                        : 'border-zinc-200 bg-white text-zinc-950 hover:border-zinc-400'
                    }`}
                  >
                    <div
                      className={`mt-0.5 h-4 w-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        payments.preorder === 'half' ? 'border-white' : 'border-zinc-400'
                      }`}
                    >
                      {payments.preorder === 'half' && (
                        <div className="h-2 w-2 rounded-full bg-white" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className="font-extrabold text-xs sm:text-sm">Передоплата 50%</span>
                      <p
                        className={`text-[11px] sm:text-xs mt-1 leading-snug ${
                          payments.preorder === 'half' ? 'text-zinc-300' : 'text-zinc-600'
                        }`}
                      >
                        50% зараз ({money(Math.round(totals.preorder * 0.5))}), решта по прибуттю в
                        Україну
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPayments(p => ({ ...p, preorder: 'full' }))}
                    className={`w-full text-left p-3 sm:p-3.5 rounded-xl border-2 transition-all flex items-start gap-2.5 sm:gap-3 ${
                      payments.preorder === 'full'
                        ? 'border-zinc-950 bg-zinc-950 text-white shadow-sm'
                        : 'border-zinc-200 bg-white text-zinc-950 hover:border-zinc-400'
                    }`}
                  >
                    <div
                      className={`mt-0.5 h-4 w-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        payments.preorder === 'full' ? 'border-white' : 'border-zinc-400'
                      }`}
                    >
                      {payments.preorder === 'full' && (
                        <div className="h-2 w-2 rounded-full bg-white" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-extrabold text-xs sm:text-sm">
                          Повна оплата 100%
                        </span>
                        <span className="text-[10px] sm:text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-500 text-white whitespace-nowrap">
                          Знижка −150 грн
                        </span>
                      </div>
                      <p
                        className={`text-[11px] sm:text-xs mt-1 leading-snug ${
                          payments.preorder === 'full' ? 'text-zinc-300' : 'text-zinc-600'
                        }`}
                      >
                        Оплата одразу повністю з економією 150 грн
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {/* Крок 2: Дані отримувача */}
            <div className="mt-4 space-y-3">
              <h3 className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-zinc-800">
                2. Отримувач та доставка Новою Поштою
              </h3>

              {/* ПІБ */}
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 mb-1">
                  <Label htmlFor={`${formId}-name`} className="text-xs sm:text-sm font-bold">
                    Прізвище та Ім’я отримувача <span className="text-red-500">*</span>
                  </Label>
                  <span className="text-[11px] text-zinc-500">Приклад: Шевченко Тарас</span>
                </div>
                <Input
                  id={`${formId}-name`}
                  value={name}
                  onChange={e => setName(e.target.value)}
                  onBlur={() => setTouched(t => ({ ...t, name: true }))}
                  placeholder="Наприклад: Шевченко Тарас"
                  autoComplete="name"
                  className={`h-11 rounded-xl text-sm sm:text-base font-medium ${
                    touched.name && nameError
                      ? 'border-red-500 focus-visible:ring-red-500'
                      : 'border-zinc-300'
                  }`}
                />
                {touched.name && nameError && (
                  <p className="text-xs font-semibold text-red-600 mt-1 flex items-center gap-1">
                    <AlertCircle size={13} className="shrink-0" />
                    <span>{nameError}</span>
                  </p>
                )}
              </div>

              {/* Номер телефону з вибором країни */}
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 mb-1">
                  <Label htmlFor={`${formId}-phone`} className="text-xs sm:text-sm font-bold">
                    Номер телефону <span className="text-red-500">*</span>
                  </Label>
                  <span className="text-[11px] text-zinc-500">
                    Формат: {selectedCountry.dial} {selectedCountry.placeholder}
                  </span>
                </div>
                <div
                  className={`flex items-stretch rounded-xl border bg-white overflow-hidden transition min-w-0 ${
                    touched.phone && phoneError
                      ? 'border-red-500 ring-1 ring-red-500'
                      : 'border-zinc-300 focus-within:border-zinc-950 focus-within:ring-1 focus-within:ring-zinc-950'
                  }`}
                >
                  <select
                    aria-label="Код країни"
                    value={countryCode}
                    onChange={e => {
                      const nextCode = e.target.value as (typeof PHONE_COUNTRIES)[number]['code'];
                      setCountryCode(nextCode);
                      setPhoneDigits('');
                    }}
                    className="bg-zinc-50 border-r border-zinc-200 px-2 sm:px-3 text-xs sm:text-sm font-extrabold text-zinc-900 outline-none cursor-pointer shrink-0 max-w-[116px] sm:max-w-none"
                  >
                    {PHONE_COUNTRIES.map(c => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.dial} ({c.code})
                      </option>
                    ))}
                  </select>

                  <input
                    id={`${formId}-phone`}
                    type="tel"
                    inputMode="numeric"
                    value={phoneDigits}
                    onChange={e => handlePhoneInput(e.target.value)}
                    onBlur={() => setTouched(t => ({ ...t, phone: true }))}
                    placeholder={selectedCountry.placeholder}
                    autoComplete="tel-national"
                    className="flex-1 min-w-0 h-11 px-2.5 sm:px-3 text-sm sm:text-base font-semibold text-zinc-950 placeholder:text-zinc-400 outline-none bg-transparent"
                  />

                  <span className="self-center pr-2.5 sm:pr-3 text-[11px] font-bold text-zinc-400 tabular-nums shrink-0">
                    {phoneDigits.length}/{selectedCountry.digits}
                  </span>
                </div>
                {touched.phone && phoneError && (
                  <p className="text-xs font-semibold text-red-600 mt-1 flex items-center gap-1">
                    <AlertCircle size={13} className="shrink-0" />
                    <span>{phoneError}</span>
                  </p>
                )}
              </div>

              {/* Місто / Селище (Автодоповнення Нової Пошти) */}
              <div ref={cityBoxRef} className="relative min-w-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 mb-1">
                  <Label htmlFor={`${formId}-city`} className="text-xs sm:text-sm font-bold">
                    Місто / Селище <span className="text-red-500">*</span>
                  </Label>
                  {selectedCityRef && (
                    <span className="text-[11px] font-bold text-emerald-700">
                      ✓ Населений пункт обрано
                    </span>
                  )}
                </div>
                <div className="relative">
                  <MapPin
                    size={16}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                  />
                  <Input
                    id={`${formId}-city`}
                    value={city}
                    onChange={e => {
                      setCity(e.target.value);
                      if (selectedCityRef) {
                        setSelectedCityRef('');
                        setWarehouses([]);
                        setBranch('');
                      }
                    }}
                    onFocus={() => {
                      if (citySuggestions.length > 0) setCityDropdownOpen(true);
                    }}
                    onBlur={() => setTouched(t => ({ ...t, city: true }))}
                    placeholder="Почніть вводити місто (наприклад: Львів)"
                    autoComplete="off"
                    className={`h-11 pl-9 pr-9 rounded-xl text-sm sm:text-base font-medium ${
                      touched.city && cityError
                        ? 'border-red-500 focus-visible:ring-red-500'
                        : 'border-zinc-300'
                    }`}
                  />
                  {cityLoading && (
                    <Loader2
                      size={16}
                      className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-zinc-400"
                    />
                  )}
                </div>

                {cityDropdownOpen && citySuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-56 overflow-y-auto rounded-xl border border-zinc-200 bg-white shadow-xl py-1">
                    {citySuggestions.map(option => (
                      <button
                        key={option.ref}
                        type="button"
                        onClick={() => {
                          setCity(option.label);
                          setSelectedCityRef(option.ref);
                          setCityDropdownOpen(false);
                          setBranch('');
                          setWarehouseTab('all');
                        }}
                        className="w-full text-left px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-zinc-900 hover:bg-zinc-100 flex items-center gap-2 transition"
                      >
                        <MapPin size={14} className="text-red-500 shrink-0" />
                        <span className="truncate">{option.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {touched.city && cityError && (
                  <p className="text-xs font-semibold text-red-600 mt-1 flex items-center gap-1">
                    <AlertCircle size={13} className="shrink-0" />
                    <span>{cityError}</span>
                  </p>
                )}
              </div>

              {/* Відділення / Поштомат Нової Пошти */}
              <div ref={branchBoxRef} className="relative min-w-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 mb-1">
                  <Label htmlFor={`${formId}-branch`} className="text-xs sm:text-sm font-bold">
                    Відділення або Поштомат Нової Пошти <span className="text-red-500">*</span>
                  </Label>
                  {warehouses.length > 0 && (
                    <span className="text-[11px] font-semibold text-zinc-500">
                      Доступно: {warehouses.length}
                    </span>
                  )}
                </div>

                {selectedCityRef && warehouses.length > 0 && (
                  <div className="flex gap-1.5 mb-2 overflow-x-auto pb-0.5">
                    {[
                      { key: 'all', label: 'Усі' },
                      { key: 'branch', label: 'Відділення' },
                      { key: 'postomat', label: 'Поштомати' },
                    ].map(tab => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => {
                          setWarehouseTab(tab.key as 'all' | 'branch' | 'postomat');
                          setBranchDropdownOpen(true);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                          warehouseTab === tab.key
                            ? 'bg-zinc-950 text-white'
                            : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="relative">
                  <Building2
                    size={16}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                  />
                  <Input
                    id={`${formId}-branch`}
                    value={branch}
                    onChange={e => {
                      setBranch(e.target.value);
                      if (warehouses.length > 0) setBranchDropdownOpen(true);
                    }}
                    onFocus={() => {
                      if (warehouses.length > 0) setBranchDropdownOpen(true);
                    }}
                    onBlur={() => setTouched(t => ({ ...t, branch: true }))}
                    placeholder={
                      warehousesLoading
                        ? 'Завантажуємо відділення...'
                        : warehouses.length > 0
                          ? 'Оберіть зі списку або введіть № відділення'
                          : 'Вкажіть № відділення або адресу'
                    }
                    autoComplete="off"
                    className={`h-11 pl-9 pr-9 rounded-xl text-sm sm:text-base font-medium ${
                      touched.branch && branchError
                        ? 'border-red-500 focus-visible:ring-red-500'
                        : 'border-zinc-300'
                    }`}
                  />
                  {warehousesLoading && (
                    <Loader2
                      size={16}
                      className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-zinc-400"
                    />
                  )}
                </div>

                {branchDropdownOpen && filteredWarehouses.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-60 overflow-y-auto rounded-xl border border-zinc-200 bg-white shadow-xl py-1">
                    {filteredWarehouses.slice(0, 60).map(w => (
                      <button
                        key={w.ref}
                        type="button"
                        onClick={() => {
                          setBranch(w.description);
                          setBranchDropdownOpen(false);
                        }}
                        className="w-full text-left px-3.5 py-2.5 text-xs sm:text-sm font-medium text-zinc-900 hover:bg-zinc-100 flex items-start gap-2 transition border-b border-zinc-100 last:border-b-0"
                      >
                        <Package
                          size={14}
                          className={`mt-0.5 shrink-0 ${
                            w.isPostomat ? 'text-amber-600' : 'text-red-500'
                          }`}
                        />
                        <span className="leading-snug">{w.description}</span>
                      </button>
                    ))}
                  </div>
                )}

                {!npConfigured && (
                  <p className="text-[11px] text-zinc-500 mt-1">
                    Введіть місто та номер відділення вручну.
                  </p>
                )}

                {touched.branch && branchError && (
                  <p className="text-xs font-semibold text-red-600 mt-1 flex items-center gap-1">
                    <AlertCircle size={13} className="shrink-0" />
                    <span>{branchError}</span>
                  </p>
                )}
              </div>

              {/* Telegram або Instagram */}
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 mb-1">
                  <Label htmlFor={`${formId}-social`} className="text-xs sm:text-sm font-bold">
                    Telegram або Instagram для зв’язку <span className="text-red-500">*</span>
                  </Label>
                  <span className="text-[11px] text-zinc-500">Приклад: @username</span>
                </div>
                <Input
                  id={`${formId}-social`}
                  value={social}
                  onChange={e => setSocial(e.target.value)}
                  onBlur={() => setTouched(t => ({ ...t, social: true }))}
                  placeholder="@username або посилання на профіль"
                  className={`h-11 rounded-xl text-sm sm:text-base font-medium ${
                    touched.social && socialError
                      ? 'border-red-500 focus-visible:ring-red-500'
                      : 'border-zinc-300'
                  }`}
                />
                {touched.social && socialError && (
                  <p className="text-xs font-semibold text-red-600 mt-1 flex items-center gap-1">
                    <AlertCircle size={13} className="shrink-0" />
                    <span>{socialError}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Блок довіри */}
            <div className="mt-4 rounded-xl bg-emerald-50/80 border border-emerald-200/80 p-3 flex items-start gap-2.5 text-xs text-emerald-950">
              <Ruler size={16} className="text-emerald-700 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Не переживай щодо розміру:</strong> після оформлення замовлення менеджер
                зв’яжеться з тобою, уточнить параметри та надішле реквізити перед відправкою.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-3 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-bold text-red-700 flex items-center gap-2"
              >
                <AlertCircle size={15} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Підсумок та кнопка */}
            <div className="mt-4 pt-3.5 border-t border-zinc-200 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs font-semibold text-zinc-600 mb-1.5">
                <span className="whitespace-nowrap">
                  До сплати зараз: <strong className="text-zinc-950">{money(totals.advance)}</strong>
                </span>
                {totals.balance > 0 && (
                  <span className="whitespace-nowrap">
                    При отриманні: <strong className="text-zinc-950">{money(totals.balance)}</strong>
                  </span>
                )}
              </div>

              {totals.discount > 0 && (
                <div className="flex items-center justify-between text-xs font-bold text-emerald-700 mb-1.5">
                  <span>Знижка за повну оплату</span>
                  <span className="whitespace-nowrap">−{money(totals.discount)}</span>
                </div>
              )}

              <div className="flex items-baseline justify-between gap-2 mb-3.5 min-w-0">
                <span className="text-sm sm:text-base font-black uppercase text-zinc-950 shrink-0">
                  Разом
                </span>
                <span className="text-xl sm:text-2xl font-black text-red-600 tracking-tight whitespace-nowrap">
                  {money(totals.total)}
                </span>
              </div>

              <Button
                type="submit"
                className="w-full interactive-btn h-12 sm:h-13 text-sm sm:text-base font-extrabold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-md"
                size="lg"
                disabled={busy}
              >
                {busy ? 'Відправляємо замовлення...' : 'Підтвердити замовлення'}
                <ArrowRight />
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}