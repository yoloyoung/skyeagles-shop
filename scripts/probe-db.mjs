import { readFileSync } from 'node:fs';

const env = Object.fromEntries(
  readFileSync('.env', 'utf8')
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith('#') && line.includes('='))
    .map((line) => {
      const index = line.indexOf('=');
      const value = line.slice(index + 1).trim().replace(/^"|"$/g, '');
      return [line.slice(0, index), value];
    }),
);

const url = env.SUPABASE_URL;
const key = env.SUPABASE_PUBLISHABLE_KEY;
console.log('url_host', new URL(url).host);
console.log('has_service', Boolean(env.SUPABASE_SERVICE_ROLE_KEY));
console.log('has_tg', Boolean(env.TELEGRAM_BOT_TOKEN || env.TELEGRAM_API_KEY));
console.log('has_lovable', Boolean(env.LOVABLE_API_KEY));

const headers = { apikey: key, Authorization: `Bearer ${key}` };
const products = await fetch(`${url}/rest/v1/products?select=id,title,type,is_sample,active&order=created_at.desc`, { headers });
console.log('products_status', products.status);
console.log((await products.text()).slice(0, 2500));
const settings = await fetch(`${url}/rest/v1/store_settings?select=id,telegram_chat_id`, { headers });
console.log('settings_status', settings.status);
console.log((await settings.text()).slice(0, 500));
