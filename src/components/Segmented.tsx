'use client';

import { useLayoutEffect, useRef, useState } from 'react';

type Option<T extends string> = { id: T; label: string; count?: number };

/** Segmented control with a pill that slides to the selected option. Scrolls sideways on narrow screens. */
export default function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  size = 'md',
  ltr = false,
}: {
  options: Option<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  size?: 'sm' | 'md';
  ltr?: boolean;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);

  useLayoutEffect(() => {
    const el = wrap.current?.querySelector<HTMLElement>(`[data-id="${value}"]`);
    if (!el) return;
    const place = () => setPill({ x: el.offsetLeft, w: el.offsetWidth });
    place();
    el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    const ro = new ResizeObserver(place);
    ro.observe(el);
    return () => ro.disconnect();
  }, [value, options]);

  const h = size === 'sm' ? 'min-h-9 px-3 text-sm' : 'min-h-11 px-4 text-[15px]';
  return (
    <div className="no-scrollbar max-w-full overflow-x-auto" data-lenis-prevent>
      <div ref={wrap} role="group" aria-label={label} dir={ltr ? 'ltr' : undefined} className="glass relative inline-flex gap-1 rounded-2xl p-1">
        {pill && (
          <span
            aria-hidden="true"
            className="absolute top-1 bottom-1 rounded-xl bg-gradient-to-b from-[#4ff0c0] to-[#2cc79a] shadow-[0_6px_24px_-6px_rgba(63,224,176,.7)] transition-[left,width] duration-300 ease-[cubic-bezier(.3,1.3,.5,1)] motion-reduce:transition-none"
            style={{ left: pill.x, width: pill.w }}
          />
        )}
        {options.map((o) => {
          const on = o.id === value;
          return (
            <button
              key={o.id}
              type="button"
              data-id={o.id}
              aria-pressed={on}
              onClick={() => onChange(o.id)}
              className={`relative z-[1] inline-flex flex-none items-center gap-2 whitespace-nowrap rounded-xl font-semibold transition-colors ${h} ${
                on ? 'text-buy-ink' : 'text-soft hover:text-text'
              }`}
            >
              {o.label}
              {o.count !== undefined && (
                <span className={`num rounded-md px-1.5 text-xs ${on ? 'bg-black/15' : 'bg-white/8 text-muted'}`}>{o.count}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
