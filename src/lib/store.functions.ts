import { createServerFn } from '@tanstack/react-start';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { Database } from '@/integrations/supabase/types';
import {
  calculateOrder,
  money,
  paymentLabels,
  validateFullName,
  type Product,
} from './store';
import {
  DEFAULT_TELEGRAM_CHAT_ID,
  deliverOrderMessage,
  escapeHtml,
  resolveSocialUrl,
  telegramTokenConfigured,
  writeStoredBotToken,
} from './telegram';

function getPublicSupabase() {
  const url = process.env['SUPABASE_URL'] || process.env['VITE_SUPABASE_URL'];
  const key = process.env['SUPABASE_PUBLISHABLE_KEY'] || process.env['VITE_SUPABASE_ANON_KEY'];
  if (!url || !key) return null;

  return createClient<Database>(url, key, {
    auth: { persistSession: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) {
          headers.delete('Authorization');
        }
        headers.set('apikey', key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

let cachedProducts: { data: Product[]; expiresAt: number } | null = null;

export const listProducts = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    if (cachedProducts && cachedProducts.expiresAt > Date.now()) {
      return cachedProducts.data;
    }

    const client = getPublicSupabase();
    if (!client) {
      console.error('[listProducts] Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY');
      return [] as Product[];
    }

    const { data, error } = await client
      .from('products')
      .select('*')
      .eq('active', true)
      .order('sort_order', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[listProducts] Supabase error:', error.message);
      return [] as Product[];
    }

    const products: Product[] = data ?? [];

    const storagePaths = new Set<string>();
    for (const p of products) {
      if (!Array.isArray(p.images)) {
        p.images = [];
        continue;
      }
      for (const img of p.images) {
        if (typeof img === 'string' && img.startsWith('storage:')) {
          storagePaths.add(img.slice(8));
        }
      }
    }

    if (storagePaths.size > 0) {
      const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
      const { data: signedList } = await supabaseAdmin.storage
        .from('product-photos')
        .createSignedUrls([...storagePaths], 3600);

      const urlMap = new Map<string, string>();
      for (const item of signedList ?? []) {
        if (item.path && item.signedUrl) {
          urlMap.set(item.path, item.signedUrl);
        }
      }

      for (const p of products) {
        p.images = p.images.map(img =>
          img.startsWith('storage:') ? (urlMap.get(img.slice(8)) ?? '') : img,
        );
      }
    }

    cachedProducts = {
      data: products,
      expiresAt: Date.now() + 120_000,
    };

    return products;
  } catch (err) {
    console.error('[listProducts] Unexpected error:', err);
    return [] as Product[];
  }
});

/* ==================== API НОВОЇ ПОШТИ (З КЕШЕМ) ==================== */

export type NpCityOption = {
  ref: string;
  label: string;
  shortName: string;
};

export type NpWarehouseOption = {
  ref: string;
  number: string;
  description: string;
  isPostomat: boolean;
};

const npCityCache = new Map<string, { items: NpCityOption[]; expiresAt: number }>();
const npWarehouseCache = new Map<string, { items: NpWarehouseOption[]; expiresAt: number }>();

const searchCitiesSchema = z.object({ query: z.string().trim().min(2).max(80) });
const warehousesSchema = z.object({ cityRef: z.string().trim().min(10).max(60) });

export const searchNovaPoshtaCities = createServerFn({ method: 'GET' })
  .inputValidator((input: unknown) => searchCitiesSchema.parse(input))
  .handler(async ({ data }): Promise<{ configured: boolean; cities: NpCityOption[] }> => {
    const apiKey = process.env['NOVA_POSHTA_API_KEY']?.trim();
    if (!apiKey) {
      return { configured: false, cities: [] };
    }

    const normalized = data.query.toLowerCase();
    const cached = npCityCache.get(normalized);
    if (cached && cached.expiresAt > Date.now()) {
      return { configured: true, cities: cached.items };
    }

    try {
      const resp = await fetch('https://api.novaposhta.ua/v2.0/json/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey,
          modelName: 'Address',
          calledMethod: 'searchSettlements',
          methodProperties: {
            CityName: data.query,
            Limit: '15',
            Page: '1',
          },
        }),
      });

      const json = (await resp.json()) as {
        success?: boolean;
        data?: Array<{
          Addresses?: Array<{
            DeliveryCity?: string;
            Present?: string;
            MainDescription?: string;
          }>;
        }>;
      };

      const addresses = json.data?.[0]?.Addresses ?? [];
      const seen = new Set<string>();
      const cities: NpCityOption[] = [];

      for (const addr of addresses) {
        const ref = addr.DeliveryCity?.trim();
        const label = addr.Present?.trim();
        if (!ref || !label || seen.has(ref)) continue;
        seen.add(ref);
        cities.push({
          ref,
          label,
          shortName: addr.MainDescription?.trim() || label,
        });
      }

      npCityCache.set(normalized, { items: cities, expiresAt: Date.now() + 600_000 });
      return { configured: true, cities };
    } catch (err) {
      console.error('[NovaPoshta] searchSettlements error:', err);
      return { configured: true, cities: [] };
    }
  });

export const getNovaPoshtaWarehouses = createServerFn({ method: 'GET' })
  .inputValidator((input: unknown) => warehousesSchema.parse(input))
  .handler(async ({ data }): Promise<NpWarehouseOption[]> => {
    const apiKey = process.env['NOVA_POSHTA_API_KEY']?.trim();
    if (!apiKey) return [];

    const cached = npWarehouseCache.get(data.cityRef);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.items;
    }

    try {
      const resp = await fetch('https://api.novaposhta.ua/v2.0/json/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey,
          modelName: 'Address',
          calledMethod: 'getWarehouses',
          methodProperties: {
            CityRef: data.cityRef,
            Language: 'UA',
          },
        }),
      });

      const json = (await resp.json()) as {
        success?: boolean;
        data?: Array<{
          Ref?: string;
          Number?: string;
          Description?: string;
          CategoryOfWarehouse?: string;
        }>;
      };

      const rawList = json.data ?? [];
      const warehouses: NpWarehouseOption[] = rawList
        .filter(w => w.Ref && w.Description)
        .map(w => ({
          ref: w.Ref!,
          number: w.Number || '',
          description: w.Description!,
          isPostomat:
            w.CategoryOfWarehouse === 'Postomat' ||
            /поштомат/i.test(w.Description ?? ''),
        }));

      npWarehouseCache.set(data.cityRef, {
        items: warehouses,
        expiresAt: Date.now() + 600_000,
      });
      return warehouses;
    } catch (err) {
      console.error('[NovaPoshta] getWarehouses error:', err);
      return [];
    }
  });

/* ==================== ОФОРМЛЕННЯ ЗАМОВЛЕННЯ ==================== */

const orderSchema = z.object({
  requestId: z.string().uuid(),
  items: z
    .array(
      z.object({
        id: z.string().uuid(),
        size: z.string().min(1),
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .min(1)
    .max(50),
  payments: z.object({
    stock: z.enum(['cod', 'advance', 'full']),
    preorder: z.enum(['half', 'full']),
  }),
  customer: z.object({
    name: z
      .string()
      .trim()
      .min(5, 'Вкажіть прізвище та ім’я')
      .max(120)
      .superRefine((val, ctx) => {
        const err = validateFullName(val);
        if (err) ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
      }),
    phone: z
      .string()
      .trim()
      .regex(/^\+\d{10,15}$/, 'Введіть коректний міжнародний номер телефону (наприклад: +380671234567)'),
    city: z.string().trim().min(2, 'Оберіть або введіть місто доставки').max(160),
    branch: z.string().trim().min(1, 'Оберіть або вкажіть відділення Нової Пошти').max(220),
    social: z.string().trim().min(2, 'Вкажіть нік у Telegram або Instagram').max(120),
  }),
});

export const submitOrder = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => orderSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const itemIds = [...new Set(data.items.map(i => i.id))];

    const { data: products, error } = await supabaseAdmin
      .from('products')
      .select('*')
      .in('id', itemIds)
      .eq('active', true);

    if (error) {
      console.error('[submitOrder] Supabase fetch error:', error.message);
      throw new Error(`Помилка бази даних: ${error.message}`);
    }

    if (!products || products.length === 0) {
      throw new Error('Обрані товари більше не доступні. Оновіть сторінку та спробуйте ще раз.');
    }

    const items = data.items.map(line => {
      const product = products.find(p => p.id === line.id);
      if (!product) {
        throw new Error('Один із товарів у кошику не знайдено. Оновіть сторінку.');
      }
      const normalizedSizes = (product.sizes ?? []).map(s => s.trim().toUpperCase());
      const requestedSize = line.size.trim().toUpperCase();
      if (normalizedSizes.length > 0 && !normalizedSizes.includes(requestedSize)) {
        throw new Error(`Розмір ${line.size} для "${product.title}" недоступний. Оновіть кошик.`);
      }
      return { product, size: line.size, quantity: line.quantity };
    });

    let firstPhotoUrl: string | undefined;
    const rawFirstImg = items[0]?.product.images?.find(img => Boolean(img && img.trim()));
    if (rawFirstImg) {
      if (rawFirstImg.startsWith('storage:')) {
        const { data: signed } = await supabaseAdmin.storage
          .from('product-photos')
          .createSignedUrl(rawFirstImg.slice(8), 3600);
        firstPhotoUrl = signed?.signedUrl || undefined;
      } else if (/^https?:\/\//i.test(rawFirstImg)) {
        firstPhotoUrl = rawFirstImg;
      }
    }

    const totals = calculateOrder(items, data.payments);
    const lines = items.map(i => ({
      id: i.product.id,
      title: i.product.title.replace(/[⚡🔥‼️❗️✅💥]+/g, '').trim(),
      type: i.product.type,
      price: i.product.price,
      size: i.size,
      quantity: i.quantity,
    }));

    const { data: existing } = await supabaseAdmin
      .from('orders')
      .select('id,telegram_status')
      .eq('request_id', data.requestId)
      .maybeSingle();

    let orderId = existing?.id;
    if (!orderId) {
      const { data: order, error: saveError } = await supabaseAdmin
        .from('orders')
        .insert({
          request_id: data.requestId,
          items: lines,
          customer: data.customer,
          payments: data.payments,
          total: totals.total,
          advance: totals.advance,
          discount: totals.discount,
        })
        .select('id')
        .single();

      if (saveError || !order) {
        console.error('[submitOrder] Order insert error:', saveError?.message);
        throw new Error('Не вдалося зберегти замовлення. Спробуйте ще раз.');
      }
      orderId = order.id;
    } else if (existing?.telegram_status === 'sent') {
      return { id: orderId, received: true };
    }

    const { data: settings } = await supabaseAdmin
      .from('store_settings')
      .select('telegram_chat_id')
      .eq('id', 'main')
      .maybeSingle();

    const chatId =
      settings?.telegram_chat_id?.trim() ||
      process.env['TELEGRAM_CHAT_ID']?.trim() ||
      DEFAULT_TELEGRAM_CHAT_ID;

    if (!settings?.telegram_chat_id?.trim()) {
      await supabaseAdmin.from('store_settings').upsert({ id: 'main', telegram_chat_id: chatId });
    }

    const shortId = orderId.slice(0, 8).toUpperCase();
    const itemsHtml = lines
      .map(i => {
        const badge = i.type === 'stock' ? '🟢 В наявності (UA)' : '🟡 Під замовлення';
        const payLabel = paymentLabels[i.type === 'stock' ? data.payments.stock : data.payments.preorder];
        return [
          `<b>${escapeHtml(i.title)}</b>`,
          `${badge} · Розмір: <b>${escapeHtml(i.size)}</b> · <b>${i.quantity} шт.</b>`,
          `Ціна: <b>${money(i.price)}</b> · <i>${escapeHtml(payLabel)}</i>`,
        ].join('\n');
      })
      .join('\n\n');

    const financeLines = [
      `💰 <b>Разом:</b> ${money(totals.total)}`,
      `💳 <b>До сплати зараз:</b> ${money(totals.advance)}`,
      totals.balance > 0 ? `📦 <b>При отриманні:</b> ${money(totals.balance)}` : null,
      totals.discount > 0 ? `🎁 <b>Знижка:</b> −${money(totals.discount)}` : null,
    ].filter(Boolean);

    const deliveryLines = [
      `👤 <b>Отримувач:</b> <code>${escapeHtml(data.customer.name)}</code>`,
      `📞 <b>Телефон:</b> <code>${escapeHtml(data.customer.phone)}</code>`,
      `🏙 <b>Місто:</b> ${escapeHtml(data.customer.city)}`,
      `📮 <b>Нова Пошта:</b> ${escapeHtml(data.customer.branch)}`,
      `💬 <b>Зв’язок:</b> <code>${escapeHtml(data.customer.social)}</code>`,
    ];

    const htmlCaption = [
      `🛍 <b>НОВЕ ЗАМОВЛЕННЯ #${shortId}</b>`,
      itemsHtml,
      financeLines.join('\n'),
      deliveryLines.join('\n'),
    ].join('\n\n');

    const plainText = [
      `НОВЕ ЗАМОВЛЕННЯ #${shortId}`,
      ...lines.map(i => `${i.title} (${i.size}) x${i.quantity} — ${money(i.price)}`),
      `Разом: ${money(totals.total)} | Передоплата: ${money(totals.advance)}`,
      `Отримувач: ${data.customer.name}\nТелефон: ${data.customer.phone}\nМісто: ${data.customer.city}\nНП: ${data.customer.branch}\nСоцмережа: ${data.customer.social}`,
    ].join('\n\n');

    const socialUrl = resolveSocialUrl(data.customer.social);
    const replyMarkup = socialUrl
      ? {
          inline_keyboard: [[{ text: '💬 Написати клієнту', url: socialUrl }]],
        }
      : undefined;

    const delivered = await deliverOrderMessage(chatId, {
      htmlCaption,
      plainText,
      photoUrl: firstPhotoUrl,
      replyMarkup,
    });

    await supabaseAdmin
      .from('orders')
      .update({ telegram_status: delivered ? 'sent' : 'failed' })
      .eq('id', orderId);

    if (!delivered) {
      throw new Error(
        'Замовлення збережено, але Telegram не відповів. Додайте токен бота в адмінці або в TELEGRAM_BOT_TOKEN і напишіть боту «Почати».',
      );
    }

    return { id: orderId, received: true };
  });

export const getAdminData = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: allowed } = await context.supabase.rpc('has_role', {
      _user_id: context.userId,
      _role: 'admin',
    });
    if (!allowed) throw new Error('Доступ лише для адміністратора магазину');

    const [products, orders, settings] = await Promise.all([
      context.supabase.from('products').select('*').order('created_at', { ascending: false }),
      context.supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(100),
      context.supabase.from('store_settings').select('*').eq('id', 'main').maybeSingle(),
    ]);

    if (products.error || orders.error || settings.error) {
      throw new Error('Не вдалося завантажити дані');
    }

    return {
      products: products.data ?? [],
      orders: orders.data ?? [],
      settings: settings.data,
      tokenConfigured: await telegramTokenConfigured(),
    };
  });

const telegramSchema = z.object({
  chatId: z.string().regex(/^-?\d+$/),
  botToken: z.string().max(200).optional(),
});

export const saveTelegramSettings = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => telegramSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc('has_role', {
      _user_id: context.userId,
      _role: 'admin',
    });
    if (!allowed) throw new Error('Доступ лише для адміністратора магазину');

    const chatId = data.chatId.trim() || DEFAULT_TELEGRAM_CHAT_ID;
    const { error } = await context.supabase
      .from('store_settings')
      .upsert({ id: 'main', telegram_chat_id: chatId });

    if (error) throw new Error('Не вдалося зберегти Chat ID');
    const token = data.botToken?.trim();
    if (token) await writeStoredBotToken(token);

    return { ok: true, tokenConfigured: await telegramTokenConfigured() };
  });

export const generateProductDescription = createServerFn({ method: 'POST' })
  .inputValidator(
    (data: {
      title: string;
      category: string;
      oldDescription?: string;
      imageUrl?: string;
      imageBase64?: string;
      imageMimeType?: string;
    }) => data,
  )
  .handler(async ({ data }) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY не налаштовано на сервері');
    }

    const systemPrompt = `Ти — контент-менеджер магазину одягу Skyeagles Shop.
Оформи опис товару в лаконічний технічний список українською мовою.

Суворі правила:
1. Починай із рядка:
Характеристики:
2. Далі 5–7 коротких пунктів у стовпчик через дефіс "- " (по 2–4 слова в пункті).
3. ЗБЕРЕЖИ реальні дані зі старого опису (матеріал, сезон, утеплювач, підошва, виробник, заміри), якщо вони там є.
4. По фото додай конкретні деталі: крій/посадка (наприклад: - Рукава на манжетах, - Вільний крій), бірки (- Всі бірки присутні), фурнітуру/вишивку (- Фірмова вишивка, - Фірмова фурнітура) та колір (- Колір: ...).
5. КАТЕГОРИЧНО ЗАБОРОНЕНО: писати про доставку, дірект, Telegram, Instagram, ціну, розміри, використовувати емодзі або рекламні епітети.

Еталон відповіді:
Характеристики:
- Матеріал: в'язаний трикотаж
- Сезон: Весна/Осінь
- Рукава на манжетах
- Всі бірки присутні
- Особливості: фірмова вишивка
- Фурнітура: фірмена
- Колір: Чорний / Білий`;

    const parts: Array<Record<string, unknown>> = [];

    if (data.imageBase64 && data.imageMimeType) {
      parts.push({
        inlineData: {
          mimeType: data.imageMimeType,
          data: data.imageBase64,
        },
      });
    } else if (data.imageUrl) {
      try {
        let resolvedUrl = data.imageUrl;
        const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
        if (resolvedUrl.startsWith('storage:') && supabaseUrl) {
          resolvedUrl = `${supabaseUrl}/storage/v1/object/public/product-photos/${resolvedUrl.slice(8)}`;
        }
        const imgResp = await fetch(resolvedUrl);
        if (imgResp.ok) {
          const buf = Buffer.from(await imgResp.arrayBuffer());
          const mimeType = imgResp.headers.get('content-type') || 'image/jpeg';
          parts.push({
            inlineData: {
              mimeType,
              data: buf.toString('base64'),
            },
          });
        }
      } catch {
        // Якщо фото недоступне, генеруємо за назвою та категорією
      }
    }

    parts.push({
      text: `Назва товару: ${data.title}
Категорія: ${data.category}
Старий опис: ${data.oldDescription?.trim() || 'відсутній'}

Сформуй оновлений лаконічний опис товару згідно з інструкцією.`,
    });

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts }],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 200,
          },
        }),
      },
    );

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Gemini API помилка (${resp.status}): ${errText.slice(0, 140)}`);
    }

    const json = (await resp.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
    if (!text) {
      throw new Error('AI повернув порожній опис');
    }

    return { description: text };
  });