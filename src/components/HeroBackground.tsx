'use client';

import dynamic from 'next/dynamic';

const Aurora = dynamic(() => import('./reactbits/Aurora'), { ssr: false });

/** Animated aurora behind the hero (React Bits), fading into the page colour. */
export default function HeroBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-x-0 top-0 h-[560px] opacity-70">
        <Aurora colorStops={['#0E6B55', '#3FE0B0', '#2A5BFF']} amplitude={1.1} blend={0.55} speed={0.6} mouseInteraction={false} />
      </div>
      <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_0%,transparent,#070a10_85%)]" />
      <div className="absolute inset-0 opacity-[0.07] [background-image:linear-gradient(rgba(255,255,255,.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.6)_1px,transparent_1px)] [background-size:48px_48px] [mask-image:radial-gradient(70%_60%_at_50%_20%,#000,transparent)]" />
    </div>
  );
}
