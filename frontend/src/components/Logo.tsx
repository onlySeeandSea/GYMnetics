export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 64 64" className="size-8" aria-hidden>
        <rect width="64" height="64" rx="14" className="fill-foreground" />
        <path d="M14 32h6M44 32h6M20 24v16M44 24v16M24 28v8M40 28v8M24 32h16" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" />
      </svg>
      <div className="leading-none">
        <div className="font-display text-xl font-bold tracking-wide">
          GYM<span className="text-accent">netics</span>
        </div>
        {!compact && <div className="mt-1 text-[9px] font-semibold uppercase tracking-[0.25em] text-muted">Fitness intelligence</div>}
      </div>
    </div>
  )
}
