import type { Dict } from '@/i18n';
import { LOCALES, type Locale } from '@/i18n/config';
import { STRATEGY_IDS } from '@/lib/engine/strategies';
import { INSTRUMENTS } from '@/lib/market/instruments';
import Header from '@/components/Header';
import HeroBackground from '@/components/HeroBackground';
import HeroPreview from '@/components/HeroPreview';
import LandingMotion from '@/components/LandingMotion';
import TabBar from '@/components/TabBar';
import Ticker from '@/components/Ticker';
import { StrategyIcon } from '@/components/charts';
import GradientText from '@/components/reactbits/GradientText';
import ShinyText from '@/components/reactbits/ShinyText';
import SpotlightCard from '@/components/reactbits/SpotlightCard';

const TICKERS = { stocks: 'AAPL · NVDA · SPY', fx: 'EUR/USD · GBP/USD · USD/JPY', cmd: 'XAU · XAG · WTI' } as const;
const MARKET_ICON = {
  stocks: 'M4 20V10m6 10V4m6 16v-7m4 7H2',
  fx: 'M7 7h11l-3-3m3 3-3 3M17 17H6l3 3m-3-3 3-3',
  cmd: 'M6 9h12l2 4H4l2-4zm-2 4h16l-2 6H6l-2-6zm5-8h6l1 4H8l1-4z',
} as const;

export default function LandingView({ lang, t }: { lang: Locale; t: Dict }) {
  const stats = [
    { n: STRATEGY_IDS.length, label: t.stats.strategies },
    { n: 3, label: t.stats.markets },
    { n: INSTRUMENTS.length, label: t.stats.instruments },
    { n: LOCALES.length, label: t.stats.languages },
  ];

  return (
    <>
      <Header lang={lang} t={t} />
      <LandingMotion />
      <main className="overflow-x-clip">
        <section id="top" className="relative isolate">
          <HeroBackground />
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-12 px-5 pt-14 pb-14 sm:px-6 sm:pt-24 sm:pb-20">
            <div className="min-w-0 flex-[1_1_480px]">
              <div className="glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm">
                <span className="size-1.5 rounded-full bg-buy" />
                <ShinyText color="#9AA4B2" shineColor="#ffffff" speed={3}>{t.hero.badge}</ShinyText>
              </div>
              <h1 className="mt-6 text-[44px] leading-[1.05] font-extrabold tracking-tight sm:text-[68px]">
                <span data-hero-title className="block">{t.hero.titleA}</span>
                <GradientText colors={['#3FE0B0', '#7CC8FF', '#3FE0B0', '#B8FFE6']} animationSpeed={6} className="!justify-start">
                  {t.hero.titleB}
                </GradientText>
              </h1>
              <p className="mt-6 max-w-[540px] text-lg leading-relaxed text-soft sm:text-xl">{t.hero.sub}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#pricing" className="group inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-gradient-to-b from-[#5af5c8] to-[#2cc79a] px-7 text-[17px] font-bold text-buy-ink shadow-[0_10px_40px_-10px_rgba(63,224,176,.8)] transition-transform hover:-translate-y-0.5">
                  {t.cta.trial}
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="rtl:-scale-x-100"><path d="M5 12h14m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </a>
                <a href={`/${lang}/dashboard`} className="glass inline-flex min-h-[52px] items-center rounded-2xl px-7 text-[17px] font-semibold text-text transition-colors hover:bg-white/10">
                  {t.cta.dashboard}
                </a>
              </div>
              <dl className="mt-10 grid max-w-[540px] grid-cols-4 gap-3">
                {stats.map((s) => (
                  <div key={s.label}>
                    <dt className="sr-only">{s.label}</dt>
                    <dd className="num text-3xl font-bold sm:text-4xl" data-count={s.n}>{s.n}</dd>
                    <dd className="text-xs text-muted sm:text-sm">{s.label}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div data-reveal className="min-w-0 w-full max-w-[460px] flex-[1_1_380px]">
              <HeroPreview t={t} />
            </div>
          </div>
          <Ticker t={t} />
        </section>

        <section id="markets" className="mx-auto max-w-[1200px] px-5 py-16 sm:px-6 sm:py-20">
          <h2 data-reveal className="mb-8 text-3xl font-bold tracking-tight sm:text-[42px]">{t.markets.title}</h2>
          <div data-reveal data-reveal-group className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
            {(['stocks', 'fx', 'cmd'] as const).map((m) => (
              <div key={m} className="glass group relative overflow-hidden rounded-3xl p-6 transition-transform hover:-translate-y-1">
                <div aria-hidden="true" className="absolute -top-16 -end-16 size-48 rounded-full bg-buy/10 blur-3xl transition-opacity group-hover:opacity-100" />
                <div className="mb-5 flex size-12 items-center justify-center rounded-2xl bg-buy/12 text-buy">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d={MARKET_ICON[m]} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </div>
                <h3 className="text-2xl font-bold">{t.markets[m].name}</h3>
                <p className="mt-1.5 text-soft">{t.markets[m].desc}</p>
                <div className="mt-5 text-[13px] font-medium tracking-wide text-buy/90" dir="ltr">{TICKERS[m]}</div>
              </div>
            ))}
          </div>
        </section>

        <section id="strategies" className="relative mx-auto max-w-[1200px] px-5 py-16 sm:px-6 sm:py-20">
          <h2 data-reveal className="text-3xl font-bold tracking-tight sm:text-[42px]">{t.strategies.title}</h2>
          <p data-reveal className="mt-3 mb-9 max-w-[640px] text-lg text-soft">{t.strategies.sub}</p>
          <div data-reveal data-reveal-group className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
            {STRATEGY_IDS.map((id, i) => (
              <div key={id} className="glass relative flex flex-col gap-3 overflow-hidden rounded-3xl p-5">
                <span aria-hidden="true" className="num absolute -end-1 -top-4 text-[88px] font-extrabold leading-none text-white/[0.04]">{i + 1}</span>
                <div className="flex size-11 items-center justify-center rounded-xl bg-gradient-to-br from-buy/25 to-blue/20 text-buy">
                  <StrategyIcon id={id} />
                </div>
                <h3 className="text-xl font-bold">{t.strategies[id].name}</h3>
                <p className="flex-auto text-[15px] leading-relaxed text-soft">{t.strategies[id].desc}</p>
                <div className="w-fit rounded-lg bg-white/5 px-2.5 py-1 text-xs font-medium text-muted" dir="ltr">{t.strategies[id].ind}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-[1200px] px-5 py-16 sm:px-6 sm:py-20">
          <h2 data-reveal className="mb-9 text-3xl font-bold tracking-tight sm:text-[42px]">{t.steps.title}</h2>
          <ol data-reveal data-reveal-group className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
            {t.steps.items.map((s, i) => (
              <li key={i} className="glass relative rounded-3xl p-6">
                <div className="num mb-4 flex size-12 items-center justify-center rounded-2xl bg-gradient-to-b from-[#5af5c8] to-[#2cc79a] text-xl font-extrabold text-buy-ink">{i + 1}</div>
                <h3 className="mb-1.5 text-xl font-bold">{s.title}</h3>
                <p className="text-soft">{s.desc}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="pricing" className="mx-auto max-w-[1200px] px-5 pt-16 pb-24 sm:px-6 sm:pt-20">
          <h2 data-reveal className="text-3xl font-bold tracking-tight sm:text-[42px]">{t.pricing.title}</h2>
          <p data-reveal className="mt-3 mb-9 text-lg text-soft">{t.pricing.sub}</p>
          <div data-reveal data-reveal-group className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] items-stretch gap-4">
            {t.pricing.tiers.map((tier, i) => {
              const pop = i === 1;
              return (
                <SpotlightCard
                  key={tier.name}
                  spotlightColor="#3FE0B0"
                  intensity={0.14}
                  className={`!flex flex-col !rounded-3xl !p-7 ${pop ? 'glow-buy' : ''}`}
                  style={{
                    '--spotlight-card-surface': pop ? '#0C1F1A' : '#0E131B',
                    '--spotlight-card-border': pop ? 'rgba(63,224,176,.6)' : 'rgba(255,255,255,.08)',
                  } as React.CSSProperties}
                >
                  <div className="flex min-h-7 items-center justify-between gap-2">
                    <h3 className="text-2xl font-bold">{tier.name}</h3>
                    {pop && <span className="rounded-full bg-buy px-3 py-1 text-xs font-bold text-buy-ink">{t.pricing.popular}</span>}
                  </div>
                  {/* TODO: set your real prices */}
                  <div className="mt-5 mb-6 text-4xl font-extrabold">
                    [PRICE] <span className="text-base font-normal text-muted">{t.pricing.perMonth}</span>
                  </div>
                  <ul className="mb-7 flex flex-auto flex-col gap-3">
                    {tier.features.map((f) => (
                      <li key={f} className="flex items-start gap-3 text-soft">
                        <span className="mt-0.5 flex size-5 flex-none items-center justify-center rounded-full bg-buy/15">
                          <svg width="12" height="12" viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M3.5 9.5l3.5 3.5 7.5-8" stroke="#3FE0B0" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                        </span>
                        {f}
                      </li>
                    ))}
                  </ul>
                  <a
                    href={`/${lang}/dashboard`}
                    className={`relative z-[2] flex min-h-[52px] items-center justify-center rounded-2xl text-[17px] font-bold transition-transform hover:-translate-y-0.5 ${
                      pop ? 'bg-gradient-to-b from-[#5af5c8] to-[#2cc79a] text-buy-ink' : 'border border-white/12 text-text hover:bg-white/5'
                    }`}
                  >
                    {t.pricing.choose}
                  </a>
                </SpotlightCard>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-white/5">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-2.5 px-5 py-8 text-sm text-muted sm:px-6">
          <p className="max-w-[820px]">{t.disclaimer}</p>
          <p>© 2026 MARSAD</p>
        </div>
      </footer>
      <TabBar lang={lang} t={t} active="home" />
    </>
  );
}
