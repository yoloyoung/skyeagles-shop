import { createServerFileRoute } from '@tanstack/react-start/server';
import { listProducts } from '@/lib/store.functions';
import { getPromoPricing } from '@/lib/store';

const RESTRICTED_BRANDS = [
  /emporio\s*armani/gi,
  /stone\s*island/gi,
  /c\.?p\.?\s*company/gi,
  /chrome\s*hearts/gi,
  /denim\s*tears/gi,
  /polo\s*ralph\s*lauren/gi,
  /ralph\s*lauren/gi,
  /nike\s*acg/gi,
  /balenciaga/gi,
  /moncler/gi,
  /burberry/gi,
  /hellstar/gi,
  /mertra/gi,
  /stussy/gi,
  /prada/gi,
  /nike/gi,
  /erd/gi,
];

function sanitizeForGoogleMerchant(text: string): string {
  let clean = text.replace(/[⚡🔥‼️❗️✅💥]+/g, ' ');
  for (const pattern of RESTRICTED_BRANDS) {
    clean = clean.replace(pattern, ' ');
  }
  return clean.replace(/\s+/g, ' ').trim();
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const ServerRoute = createServerFileRoute('/feed.xml').methods({
  GET: async ({ request }) => {
    const url = new URL(request.url);
    const origin = url.origin;

    const allProducts = await listProducts();
    const stockProducts = allProducts.filter(
      p => p.active && !p.is_sample && p.type === 'stock' && (p.images?.length ?? 0) > 0,
    );

    const itemsXml = stockProducts
      .map(product => {
        const safeTitle = sanitizeForGoogleMerchant(product.title) || 'Чоловічий одяг Skyeagles';
        const safeDescription =
          sanitizeForGoogleMerchant(product.description) ||
          `${safeTitle}. Доставка Новою Поштою по Україні 1–2 дні.`;

        const pricing = getPromoPricing(product.price);
        const productUrl = `${origin}/product/${product.id}`;
        const mainImage = product.images[0] ?? '';
        const additionalImages = product.images.slice(1, 10);

        const priceXml = pricing.isPromo
          ? `<g:price>${pricing.oldPrice}.00 UAH</g:price>\n      <g:sale_price>${pricing.finalPrice}.00 UAH</g:sale_price>`
          : `<g:price>${product.price}.00 UAH</g:price>`;

        const extraImagesXml = additionalImages
          .map(img => `<g:additional_image_link>${escapeXml(img)}</g:additional_image_link>`)
          .join('\n      ');

        return `    <item>
      <g:id>${escapeXml(product.id)}</g:id>
      <g:title>${escapeXml(safeTitle.slice(0, 150))}</g:title>
      <g:description>${escapeXml(safeDescription.slice(0, 5000))}</g:description>
      <g:link>${escapeXml(productUrl)}</g:link>
      <g:image_link>${escapeXml(mainImage)}</g:image_link>
      ${extraImagesXml}
      <g:condition>new</g:condition>
      <g:availability>in_stock</g:availability>
      ${priceXml}
      <g:brand>Skyeagles</g:brand>
      <g:identifier_exists>no</g:identifier_exists>
      <g:google_product_category>Apparel &amp; Accessories &gt; Clothing</g:google_product_category>
      <g:shipping>
        <g:country>UA</g:country>
        <g:service>Нова Пошта</g:service>
        <g:price>90.00 UAH</g:price>
      </g:shipping>
    </item>`;
      })
      .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0">
  <channel>
    <title>Skyeagles Shop — Каталог товарів у наявності</title>
    <link>${escapeXml(origin)}</link>
    <description>Вуличний одяг та взуття в наявності в Україні з доставкою Новою Поштою</description>
${itemsXml}
  </channel>
</rss>`;

    return new Response(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    });
  },
});