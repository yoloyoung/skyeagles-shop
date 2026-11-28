import { createFileRoute } from '@tanstack/react-router';
import { CreditCard, PackageCheck, Truck } from 'lucide-react';
import { InfoPageLayout } from '@/components/info-page-layout';

export const Route = createFileRoute('/delivery')({
  head: () => ({
    meta: [
      { title: 'Оплата і доставка — Skyeagles Shop' },
      {
        name: 'description',
        content:
          'Умови доставки Новою Поштою по Україні (1–2 дні) та способи оплати замовлень у Skyeagles Shop.',
      },
    ],
  }),
  component: DeliveryPage,
});

function DeliveryPage() {
  return (
    <InfoPageLayout eyebrow="Інформація для покупців" title="Оплата і доставка">
      <section className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2.5 text-zinc-950 font-extrabold text-lg">
          <Truck size={20} />
          <h2>1. Доставка по Україні (товари в наявності)</h2>
        </div>
        <p>
          Усі позиції з позначкою <strong>«В наявності (Україна)»</strong> знаходяться на нашому
          складі та відправляються службою доставки <strong>Нова Пошта</strong> у відділення,
          поштомат або кур’єром за адресою.
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Термін відправки:</strong> 1–2 робочі дні з моменту підтвердження замовлення
            менеджером.
          </li>
          <li>
            <strong>Термін доставки Новою Поштою:</strong> зазвичай 1–2 дні по Україні.
          </li>
          <li>
            <strong>Вартість доставки:</strong> за тарифами перевізника Нова Пошта (оплачується
            отримувачем при отриманні посилки).
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2.5 text-zinc-950 font-extrabold text-lg">
          <CreditCard size={20} />
          <h2>2. Способи оплати</h2>
        </div>
        <p>
          Після оформлення замовлення на сайті з вами зв’язується менеджер у{' '}
          <strong>Telegram або Instagram</strong> для підтвердження наявності потрібного розміру,
          уточнення замірів та узгодження деталей відправки.
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Накладений платіж (післяплата Нової Пошти):</strong> відправка здійснюється за
            мінімальною передоплатою <strong>150 грн</strong> на реквізити продавця (покриває
            транспортні витрати у разі неявки за посилкою). Решту суми ви оплачуєте у відділенні
            Нової Пошти після огляду та примірки товару.
          </li>
          <li>
            <strong>Повна оплата за реквізитами:</strong> 100% оплата вартості замовлення на
            розрахунковий рахунок / картку після підтвердження замовлення менеджером (без комісії
            Нової Пошти за переказ коштів).
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2.5 text-zinc-950 font-extrabold text-lg">
          <PackageCheck size={20} />
          <h2>3. Товари під замовлення</h2>
        </div>
        <p>
          Позиції з позначкою <strong>«Під замовлення (13–18 днів)»</strong> викуповуються
          індивідуально після внесення передоплати (50% або 100% вартості товару). Міжнародна
          доставка оплачується окремо за фактичною вагою після прибуття посилки в Україну.
        </p>
      </section>
    </InfoPageLayout>
  );
}