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

const image = await fetch('https://images.unsplash.com/photo-1539533018447-63fcce2678e3?auto=format&fit=crop&w=800&q=80');
const body = Buffer.from(await image.arrayBuffer());
const headers = {
  apikey: env.SUPABASE_SERVICE_ROLE_KEY,
  Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
  'Content-Type': 'image/jpeg',
  'x-upsert': 'true',
};
const uploaded = await fetch(`${env.SUPABASE_URL}/storage/v1/object/product-photos/catalog-check.jpg`, { method: 'POST', headers, body });
console.log('upload', uploaded.status, (await uploaded.text()).slice(0, 180));
const signed = await fetch(`${env.SUPABASE_URL}/storage/v1/object/sign/product-photos/catalog-check.jpg`, {
  method: 'POST',
  headers: { ...headers, 'Content-Type': 'application/json' },
  body: JSON.stringify({ expiresIn: 120 }),
});
const signedBody = await signed.text();
console.log('sign', signed.status, signedBody.slice(0, 180));
const removed = await fetch(`${env.SUPABASE_URL}/storage/v1/object/product-photos/catalog-check.jpg`, { method: 'DELETE', headers });
console.log('delete', removed.status, (await removed.text()).slice(0, 120));
