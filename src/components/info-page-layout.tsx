import { Link } from '@tanstack/react-router';
import { ArrowLeft, ArrowUpRight, Instagram, Send } from 'lucide-react';
import type { ReactNode } from 'react';

export function InfoPageLayout({
  title,
  eyebrow,
  children,
}: {
  title: string;
  eyebrow: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-white text-zinc-950 flex flex-col">
      <div className="store-shell flex-1 flex flex-col">
        <header className="header">
          <Link to="/" className="wordmark" aria-label="Skyeagles Shop">
            <div className="flex items-center gap-2 sm:gap-3.5 min-w-0">
              <img
                src="/1.png"
                alt="Skyeagles Shop"
                className="h-11 w-11 sm:h-16 sm:w-16 object-contain shrink-0"
              />
              <div className="flex flex-col leading-none min-w-0">
                <span
                  className="text-lg sm:text-2xl font-black tracking-tight text-zinc-950 truncate"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Skyeagles
                </span>
                <span className="text-[9px] sm:text-[11px] font-extrabold uppercase tracking-[0.18em] text-zinc-500 mt-1">
                  SHOP · UA / WW
                </span>
              </div>
            </div>
          </Link>

          <div className="header-links">
            <Link
              to="/"
              className="social-link interactive-btn text-sm font-bold bg-zinc-950 text-white hover:bg-zinc-800 px-4 py-2.5 rounded-xl inline-flex items-center gap-2"
            >
              <ArrowLeft size={16} />
              <span>До каталогу</span>
            </Link>
          </div>
        </header>

        <main className="max-w-3xl w-full mx-auto py-8 sm:py-12 flex-1">
          <div className="eyebrow text-xs font-extrabold uppercase tracking-widest text-zinc-500">
            {eyebrow}
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-zinc-950 mt-2 mb-8">
            {title}
          </h1>

          <div className="space-y-6 text-sm sm:text-base text-zinc-700 leading-relaxed">
            {children}
          </div>
        </main>

        <footer className="footer text-sm font-medium mt-12">
          <div>
            <strong className="text-zinc-950 font-extrabold">© 2026 Skyeagles Shop</strong>
            <br />
            <span className="inline-block mt-1 text-zinc-600">Твій стиль. Твої правила.</span>
          </div>
          <div className="footer-links font-semibold flex flex-wrap gap-x-5 gap-y-2">
            <Link to="/delivery">Оплата і доставка</Link>
            <Link to="/returns">Обмін та повернення</Link>
            <Link to="/contacts">Контакти</Link>
            <Link to="/privacy">Оферта та конфіденційність</Link>
            <a href="https://t.me/EaglesSalesUA" target="_blank" rel="noreferrer">
              Telegram <ArrowUpRight size={12} className="inline" />
            </a>
            <a href="https://www.instagram.com/skyeagles.shop/" target="_blank" rel="noreferrer">
              Instagram <ArrowUpRight size={12} className="inline" />
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
}