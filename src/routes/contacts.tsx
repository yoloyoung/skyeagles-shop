import { createFileRoute } from '@tanstack/react-router';
import { Clock, Instagram, MapPin, MessageCircle, Send } from 'lucide-react';
import { InfoPageLayout } from '@/components/info-page-layout';

export const Route = createFileRoute('/contacts')({
  head: () => ({
    meta: [
      { title: 'Контакти — Skyeagles Shop' },
      {
        name: 'description',
        content: 'Контактна інформація, графік роботи та соцмережі інтернет-магазину Skyeagles Shop.',
      },
    ],
  }),
  component: ContactsPage,
});

function ContactsPage() {
  return (
    <InfoPageLayout eyebrow="Зв'язок із нами" title="Контакти">
      <p>
        Маєте питання щодо розміру, замірів або статусу відправки? Напишіть нам у зручний
        месенджер — менеджер відповідає протягом 10–15 хвилин у робочий час.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <a
          href="https://t.me/EaglesManager"
          target="_blank"
          rel="noreferrer"
          className="rounded-2xl border border-zinc-200 p-5 hover:border-zinc-950 transition flex items-start gap-3.5"
        >
          <MessageCircle className="shrink-0 mt-0.5 text-zinc-950" size={22} />
          <div>
            <strong className="block text-zinc-950 font-extrabold">Менеджер замовлень</strong>
            <span className="text-sm text-zinc-600">Telegram: @EaglesManager</span>
          </div>
        </a>

        <a
          href="https://t.me/EaglesSalesUA"
          target="_blank"
          rel="noreferrer"
          className="rounded-2xl border border-zinc-200 p-5 hover:border-zinc-950 transition flex items-start gap-3.5"
        >
          <Send className="shrink-0 mt-0.5 text-zinc-950" size={22} />
          <div>
            <strong className="block text-zinc-950 font-extrabold">Telegram-канал</strong>
            <span className="text-sm text-zinc-600">@EaglesSalesUA</span>
          </div>
        </a>

        <a
          href="https://www.instagram.com/skyeagles.shop/"
          target="_blank"
          rel="noreferrer"
          className="rounded-2xl border border-zinc-200 p-5 hover:border-zinc-950 transition flex items-start gap-3.5"
        >
          <Instagram className="shrink-0 mt-0.5 text-zinc-950" size={22} />
          <div>
            <strong className="block text-zinc-950 font-extrabold">Instagram</strong>
            <span className="text-sm text-zinc-600">@skyeagles.shop</span>
          </div>
        </a>

        <div className="rounded-2xl border border-zinc-200 p-5 flex items-start gap-3.5">
          <Clock className="shrink-0 mt-0.5 text-zinc-950" size={22} />
          <div>
            <strong className="block text-zinc-950 font-extrabold">Графік роботи</strong>
            <span className="text-sm text-zinc-600">Щодня з 00:00 до 23:59</span>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5 flex items-start gap-3.5">
        <MapPin className="shrink-0 mt-0.5 text-zinc-950" size={22} />
        <div>
          <strong className="block text-zinc-950 font-extrabold">Локація та відправки</strong>
          <span className="text-sm text-zinc-600">
            м. Львів, Україна. Відправка замовлень по всій Україні здійснюється Новою Поштою.
          </span>
        </div>
      </div>
    </InfoPageLayout>
  );
}