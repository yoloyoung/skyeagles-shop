import { createFileRoute } from '@tanstack/react-router';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { InfoPageLayout } from '@/components/info-page-layout';

export const Route = createFileRoute('/returns')({
  head: () => ({
    meta: [
      { title: 'Обмін та повернення — Skyeagles Shop' },
      {
        name: 'description',
        content: 'Правила обміну розміру та повернення товарів у магазині Skyeagles Shop.',
      },
    ],
  }),
  component: ReturnsPage,
});

function ReturnsPage() {
  return (
    <InfoPageLayout eyebrow="Гарантії покупця" title="Обмін та повернення">
      <section className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2.5 text-zinc-950 font-extrabold text-lg">
          <RefreshCw size={20} />
          <h2>Умови обміну та повернення товарів із наявності</h2>
        </div>
        <p>
          Відповідно до Закону України «Про захист прав споживачів», ви можете обміняти або
          повернути товар належної якості, придбаний із розділу <strong>«В наявності (Україна)»</strong>,
          протягом <strong>14 календарних днів</strong> з моменту отримання посилки.
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            Товар не був у використанні, відсутні сліди носіння, прання, плями чи сторонні запахи.
          </li>
          <li>
            Збережено товарний вигляд, оригінальні бирки, ярлики та фірмове пакування (коробка для
            взуття тощо).
          </li>
          <li>
            Для оформлення обміну на інший розмір або повернення коштів напишіть менеджеру у{' '}
            <a
              href="https://t.me/EaglesManager"
              target="_blank"
              rel="noreferrer"
              className="underline font-bold text-zinc-950"
            >
              Telegram (@EaglesManager)
            </a>{' '}
            та вкажіть номер замовлення або номер ТТН.
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2.5 text-zinc-950 font-extrabold text-lg">
          <ShieldAlert size={20} />
          <h2>Важливі нюанси</h2>
        </div>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Вартість зворотної доставки:</strong> при обміні або поверненні товару належної
            якості доставку Новою Поштою оплачує покупець. Якщо виявлено виробничий брак або
            помилку комплектації з нашого боку — доставку оплачуємо ми.
          </li>
          <li>
            <strong>Повернення коштів:</strong> здійснюється на банківську картку покупця протягом{' '}
            <strong>1–3 робочих днів</strong> після отримання та перевірки товару на відділенні
            Нової Пошти.
          </li>
          <li>
            <strong>Індивідуальні замовлення з-за кордону:</strong> товари категорії «Під
            замовлення», викуплені індивідуально за параметрами клієнта, поверненню не підлягають
            (окрім випадків виробничого браку).
            По вашому бажанню ми можемо реалізувати наступну схему повернення - ви надсилаєте товар нам назад - після того як ми його продаємо, ми надсилаємо вам попередньо узгоджену суму відшкодування в залежності від розміру вашої передоплати
          </li>
        </ul>
      </section>
    </InfoPageLayout>
  );
}