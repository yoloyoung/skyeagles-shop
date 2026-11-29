import { createFileRoute } from '@tanstack/react-router';
import { listProducts } from '@/lib/store.functions';

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const origin = new URL(request.url).origin;
        const products = await listProducts();

        const staticPages = ['/', '/delivery', '/returns', '/contacts', '/privacy'];
        const urls = [
          ...staticPages.map(
            path =>
              `<url><loc>${origin}${path}</loc><changefreq>daily</changefreq><priority>${path === '/' ? '1.0' : '0.6'}</priority></url>`,
          ),
          ...products
            .filter(p => !p.is_sample)
            .map(p => {
              const lastmod = p.created_at
                ? new Date(p.created_at).toISOString().split('T')[0]
                : '';
              return `<url><loc>${origin}/product/${p.id}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}<changefreq>weekly</changefreq><priority>0.8</priority></url>`;
            }),
        ];

        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>`;

        return new Response(xml, {
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=300, s-maxage=300',
          },
        });
      },
    },
  },
});