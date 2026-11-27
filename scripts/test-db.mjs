import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';

const envContent = fs.readFileSync('.env', 'utf8');
const env = {};
for (const line of envContent.split('\n')) {
  const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
  if (match) {
    let value = match[2] || '';
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    env[match[1]] = value.trim();
  }
}

const url = env.SUPABASE_URL;
const pubKey = env.SUPABASE_PUBLISHABLE_KEY;
const secKey = env.SUPABASE_SERVICE_ROLE_KEY;

console.log('Testing Supabase connectivity...');
console.log('URL:', url);
console.log('Pub key prefix:', pubKey?.slice(0, 15));
console.log('Sec key prefix:', secKey?.slice(0, 15));

function createSupabaseFetch(key) {
  return (input, init) => {
    const headers = new Headers(init?.headers);
    if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) {
      headers.delete('Authorization');
    }
    headers.set('apikey', key);
    return fetch(input, { ...init, headers });
  };
}

async function test() {
  try {
    const anonClient = createClient(url, pubKey, {
      auth: { persistSession: false },
      global: { fetch: createSupabaseFetch(pubKey) }
    });
    
    console.log('\n--- 1. Testing anonClient.from("products").select("*") ---');
    const { data: anonProducts, error: anonErr } = await anonClient
      .from('products')
      .select('*');
    if (anonErr) {
      console.error('anon products error:', anonErr);
    } else {
      console.log('anon products count:', anonProducts?.length);
      console.log('anon products sample:', anonProducts?.slice(0, 2));
    }

    console.log('\n--- 2. Testing adminClient (service role) ---');
    const adminClient = createClient(url, secKey, {
      auth: { persistSession: false },
      global: { fetch: createSupabaseFetch(secKey) }
    });

    const { data: adminProducts, error: adminErr } = await adminClient
      .from('products')
      .select('*');
    if (adminErr) {
      console.error('admin products error:', adminErr);
    } else {
      console.log('admin products count:', adminProducts?.length);
      console.log('products:', adminProducts);
    }

    console.log('\n--- 3. Testing orders table ---');
    const { data: orders, error: ordersErr } = await adminClient
      .from('orders')
      .select('*')
      .limit(5);
    if (ordersErr) {
      console.error('orders error:', ordersErr);
    } else {
      console.log('orders count:', orders?.length);
    }

    console.log('\n--- 4. Testing store_settings table ---');
    const { data: settings, error: settingsErr } = await adminClient
      .from('store_settings')
      .select('*');
    if (settingsErr) {
      console.error('settings error:', settingsErr);
    } else {
      console.log('settings:', settings);
    }

    console.log('\n--- 5. Testing storage buckets ---');
    process.exit(0);
  } catch (err) {
    console.error('Fatal test error:', err);
    process.exit(1);
  }

    const { data: buckets, error: bucketsErr } = await adminClient
      .storage
      .listBuckets();
    if (bucketsErr) {
      console.error('buckets error:', bucketsErr);
    } else {
      console.log('buckets:', buckets);
    }

  } catch (err) {
    console.error('Fatal test error:', err);
  }
}

test();
