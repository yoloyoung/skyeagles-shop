import { createFileRoute } from '@tanstack/react-router';
import { InfoPageLayout } from '@/components/info-page-layout';

export const Route = createFileRoute('/privacy')({
  head: () => ({
    meta: [
      { title: 'Договір оферти та політика конфіденційності — Skyeagles Shop' },
      {
        name: 'description',
        content: 'Публічний договір купівлі-продажу та політика обробки персональних даних Skyeagles Shop.',
      },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <InfoPageLayout eyebrow="Правова інформація" title="Публічна оферта та конфіденційність">
      <section className="space-y-2">
        <h2 className="text-lg font-extrabold text-zinc-950">1. Загальні положення</h2>
        <p>
          Цей документ є офіційною пропозицією (публічною офертою) інтернет-магазину{' '}
          <strong>Skyeagles Shop</strong> укласти договір купівлі-продажу товарів дистанційним
          способом через вебсайт. Оформлюючи замовлення на сайті, покупець погоджується з умовами
          оплати, доставки та повернення, викладеними на відповідних сторінках сайту.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-extrabold text-zinc-950">2. Оформлення замовлення та ціна</h2>
        <p>
          Ціни на товари вказані в національній валюті України (гривні). Інформація про наявність
          розмірів оновлюється регулярно, проте остаточне підтвердження резерву товару відбувається
          після зв’язку менеджера з покупцем.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-extrabold text-zinc-950">3. Захист персональних даних</h2>
        <p>
          Ми збираємо лише ті персональні дані, які необхідні для виконання замовлення та доставки
          Новою Поштою: прізвище та ім’я, номер телефону, місто, номер відділення/поштомату та
          контакт у месенджері. Дані не передаються третім особам, окрім служб доставки для
          створення товарно-транспортної накладної.
        </p>
      </section>
    </InfoPageLayout>
  );
}