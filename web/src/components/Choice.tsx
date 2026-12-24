import type { KeyboardEvent, ReactNode } from "react";

/** Arrow keys move between the choices of a group, as screen readers and keyboards expect. */
export function roam(e: KeyboardEvent<HTMLElement>) {
  const by = ({ ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 } as Record<string, number>)[e.key];
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=radio], [role=tab]")];
  const at = all.indexOf(e.target as HTMLElement);
  if (!by || at < 0) return;
  e.preventDefault();
  const next = all[(at + by + all.length) % all.length];
  next.focus();
  next.click();
}

/** One choice out of a few, side by side. */
export function Choice<T extends string | number>({ label, options, value, onChange, small, children }: {
  label: string; options: readonly (readonly [T, string])[]; value: T | null; onChange: (v: T) => void; small?: boolean; children?: ReactNode;
}) {
  const known = options.some(([v]) => v === value);
  return (
    <div className={small ? "segment small" : "segment"} role="radiogroup" aria-label={label} onKeyDown={roam}>
      {options.map(([v, name], i) => (
        <button key={v} role="radio" aria-checked={v === value} tabIndex={v === value || (!known && i === 0) ? 0 : -1} onClick={() => onChange(v)}>{name}</button>
      ))}
      {children}
    </div>
  );
}
