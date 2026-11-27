import { createFileRoute } from "@tanstack/react-router";
import { productsQuery, Storefront } from '@/components/storefront';
export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title:'Skyeagles Shop' },
    { name:'description',content:'Одяг Skyeagles Shop: наявність в Україні та під замовлення. Обирайте розмір, оформлюйте замовлення з доставкою Новою Поштою.' },
    { property:'og:title',content:'Skyeagles Shop — твій стиль, твої правила' },
    { property:'og:description',content:'Каталог вуличного одягу. Наявність в Україні, під замовлення та доставка Новою Поштою.' },
    { property:'og:type',content:'website' },{ name:'twitter:card',content:'summary_large_image' },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(productsQuery),
  component: Storefront,
});
