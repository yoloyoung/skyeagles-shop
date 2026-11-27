import { readFileSync } from 'node:fs';

const env = Object.fromEntries(
  readFileSync(new URL('../.env', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const index = line.indexOf('=');
      return [line.slice(0, index), line.slice(index + 1).replace(/^"|"$/g, '')];
    }),
);

const url = env.SUPABASE_URL;
const secret = env.SUPABASE_SERVICE_ROLE_KEY;
const publishable = 'sb_publishable_gK6dYweL2qPTlZiOE5h24A_mbVaAMoa';

async function hit(label, key, mode) {
  const headers = { apikey: key, Accept: 'application/json' };
  if (mode === 'bearer') headers.Authorization = `Bearer ${key}`;
  const response = await fetch(`${url}/rest/v1/products?select=id,is_sample&limit=1`, { headers });
  const text = await response.text();
  console.log(label, response.status, text.slice(0, 220));
}

await hit('secret-apikey', secret, 'apikey');
await hit('secret-bearer', secret, 'bearer');
await hit('publishable-apikey', publishable, 'apikey');
await hit('publishable-bearer', publishable, 'bearer');
