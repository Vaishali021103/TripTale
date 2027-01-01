import { useId, type ButtonHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Cpu, Info, Loader2, Sparkles } from 'lucide-react';
import type { Freshness, TrendKind } from '../lib/types';

/* ------------------------------------------------------------------ */
/* Utilities                                                          */
/* ------------------------------------------------------------------ */

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/* ------------------------------------------------------------------ */
/* Buttons                                                            */
/* ------------------------------------------------------------------ */

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent' | 'link';
type Size = 'sm' | 'md' | 'lg';

const variants: Record<Variant, string> = {
  primary: 'bg-charcoal text-white shadow-xs hover:bg-ink-soft active:bg-black',
  secondary: 'border border-line-strong bg-surface text-charcoal shadow-xs hover:border-stone-400 hover:bg-stone-50',
  ghost: 'text-muted hover:bg-stone-900/[0.05] hover:text-charcoal',
  danger: 'border border-red-200 bg-surface text-red-700 shadow-xs hover:border-red-300 hover:bg-red-50',
  accent: 'bg-lavender-600 text-white shadow-xs hover:bg-lavender-700',
  link: 'text-lavender-700 underline-offset-4 hover:underline !px-0 !h-auto',
};
const sizes: Record<Size, string> = {
  sm: 'h-8 gap-1.5 rounded-lg px-3 text-[13px]',
  md: 'h-10 gap-2 rounded-xl px-4 text-sm',
  lg: 'h-12 gap-2 rounded-xl px-6 text-[15px]',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  icon,
  iconRight,
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean; icon?: ReactNode; iconRight?: ReactNode }) {
  return (
    <button
      type="button"
      {...props}
      aria-busy={loading || undefined}
      disabled={props.disabled || loading}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap font-semibold transition-colors duration-150',
        'disabled:pointer-events-none disabled:opacity-45 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0',
        sizes[size],
        variants[variant],
        className
      )}
    >
      {loading ? <Loader2 className="animate-spin" aria-hidden /> : icon}
      {children}
      {!loading && iconRight}
    </button>
  );
}

/** Square icon button; `label` is required for screen readers and shown as a tooltip. */
export function IconButton({
  label,
  children,
  variant = 'ghost',
  size = 'md',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; variant?: Variant; size?: 'sm' | 'md' }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={cn(
        'inline-flex shrink-0 items-center justify-center transition-colors disabled:pointer-events-none disabled:opacity-45',
        size === 'sm' ? 'hit-44 h-8 w-8 rounded-lg [&_svg]:h-4 [&_svg]:w-4' : 'h-10 w-10 rounded-xl [&_svg]:h-[18px] [&_svg]:w-[18px]',
        variants[variant],
        className
      )}
    >
      {children}
    </button>
  );
}

/** A router link styled as a button. */
export function ButtonLink({
  to,
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  children,
  className = '',
}: {
  to: string;
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
  iconRight?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      to={to}
      className={cn(
        'inline-flex shrink-0 items-center justify-center whitespace-nowrap font-semibold transition-colors [&_svg]:h-4 [&_svg]:w-4',
        sizes[size],
        variants[variant],
        className
      )}
    >
      {icon}
      {children}
      {iconRight}
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Surfaces                                                           */
/* ------------------------------------------------------------------ */

type Pad = 'none' | 'sm' | 'md' | 'lg';
const pads: Record<Pad, string> = { none: '', sm: 'p-4', md: 'p-5 sm:p-6', lg: 'p-6 sm:p-8' };

export function Card({
  children,
  className = '',
  padding = 'md',
  interactive = false,
  as: Tag = 'div',
}: {
  children: ReactNode;
  className?: string;
  padding?: Pad;
  interactive?: boolean;
  as?: 'div' | 'section' | 'article' | 'li';
}) {
  // Without tailwind-merge, two background utilities fight on CSS order, so a caller's bg-* replaces ours
  const ownBg = /(^|\s)bg-(?!opacity|clip|gradient)/.test(className);
  return (
    <Tag
      className={cn(
        'rounded-2xl border border-line shadow-xs',
        !ownBg && 'bg-surface',
        interactive && 'transition-all duration-150 hover:-translate-y-px hover:border-line-strong hover:shadow-soft',
        pads[padding],
        className
      )}
    >
      {children}
    </Tag>
  );
}

/** Title row for a card or a page section. */
export function SectionHeader({
  title,
  description,
  actions,
  icon,
  as: H = 'h2',
  className = '',
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  icon?: ReactNode;
  as?: 'h2' | 'h3';
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-x-4 gap-y-2', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {icon && <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-lavender-50 text-lavender-700 [&_svg]:h-4 [&_svg]:w-4">{icon}</div>}
        <div className="min-w-0">
          <H className={cn('font-semibold tracking-tight text-charcoal', H === 'h2' ? 'text-base sm:text-[17px]' : 'text-[15px]')}>{title}</H>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export interface Crumb {
  label: string;
  to?: string;
}

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-3">
      <ol className="flex flex-wrap items-center gap-1 text-[13px] text-muted">
        {items.map((c, i) => (
          <li key={`${c.label}-${i}`} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-faint" aria-hidden />}
            {c.to && i < items.length - 1 ? (
              <Link to={c.to} className="rounded hover:text-charcoal">
                {c.label}
              </Link>
            ) : (
              <span aria-current={i === items.length - 1 ? 'page' : undefined} className={i === items.length - 1 ? 'font-medium text-charcoal' : ''}>
                {c.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  breadcrumbs,
  meta,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  breadcrumbs?: Crumb[];
  meta?: ReactNode;
}) {
  return (
    <header className="mb-8">
      {breadcrumbs && <Breadcrumbs items={breadcrumbs} />}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow && <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-lavender-700">{eyebrow}</p>}
          <h1 className="text-[26px] font-bold leading-tight tracking-tight text-charcoal sm:text-[30px]">{title}</h1>
          {subtitle && <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">{subtitle}</p>}
          {meta && <div className="mt-3 flex flex-wrap items-center gap-2">{meta}</div>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

export function Divider({ className = '' }: { className?: string }) {
  return <hr className={cn('border-0 border-t border-line', className)} />;
}

/* ------------------------------------------------------------------ */
/* Feedback: loading, alerts, empty                                   */
/* ------------------------------------------------------------------ */

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={cn('skeleton', className)} aria-hidden />;
}

/** Page-level loading placeholder. Kept as `Spinner` for compatibility; renders skeletons, not a spinner. */
export function Spinner({ label, variant = 'cards' }: { label?: string; variant?: 'cards' | 'list' | 'inline' }) {
  if (variant === 'inline')
    return (
      <span className="inline-flex items-center gap-2 text-sm text-muted" role="status">
        <Loader2 className="h-4 w-4 animate-spin text-lavender-600" aria-hidden />
        {label ?? 'Loading…'}
      </span>
    );
  return (
    <div role="status" aria-live="polite" className="animate-fade-in">
      <span className="sr-only">{label ?? 'Loading…'}</span>
      {variant === 'list' ? (
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4">
              <Skeleton className="h-12 w-12 rounded-xl" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-1/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="rounded-2xl border border-line bg-surface p-5">
              <Skeleton className="h-28 w-full rounded-xl" />
              <Skeleton className="mt-4 h-4 w-2/3" />
              <Skeleton className="mt-2 h-3 w-1/2" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

type AlertTone = 'info' | 'success' | 'warning' | 'danger' | 'neutral';
const alertTones: Record<AlertTone, { box: string; icon: ReactNode }> = {
  info: { box: 'border-lavender-200 bg-lavender-50 text-lavender-900', icon: <Info className="h-4 w-4 text-lavender-600" /> },
  success: { box: 'border-emerald-200 bg-emerald-50 text-emerald-900', icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" /> },
  warning: { box: 'border-amber-200 bg-amber-50 text-amber-900', icon: <AlertTriangle className="h-4 w-4 text-amber-600" /> },
  danger: { box: 'border-red-200 bg-red-50 text-red-900', icon: <AlertCircle className="h-4 w-4 text-red-600" /> },
  neutral: { box: 'border-line bg-surface text-charcoal', icon: <Info className="h-4 w-4 text-muted" /> },
};

export function Alert({
  tone = 'info',
  title,
  children,
  action,
  icon,
  className = '',
}: {
  tone?: AlertTone;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  const t = alertTones[tone];
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('flex items-start gap-3 rounded-xl border px-4 py-3 text-sm', t.box, className)}>
      <span className="mt-0.5 shrink-0">{icon ?? t.icon}</span>
      <div className="min-w-0 flex-1 leading-relaxed">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-0.5 opacity-90' : ''}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Alert
      tone="danger"
      action={
        onRetry && (
          <Button size="sm" variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        )
      }
    >
      {message}
    </Alert>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
  compact = false,
}: {
  icon: ReactNode;
  title: string;
  body: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={cn('flex flex-col items-center rounded-2xl border border-dashed border-line-strong bg-surface/70 text-center', compact ? 'px-6 py-8' : 'px-6 py-14')}>
      <div className="relative">
        <div className="absolute inset-0 -m-2 rounded-2xl bg-lavender-100/50 blur-md" aria-hidden />
        <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl border border-lavender-100 bg-surface text-lavender-600 shadow-xs [&_svg]:h-5 [&_svg]:w-5">{icon}</div>
      </div>
      <h3 className="mt-4 text-[15px] font-semibold text-charcoal">{title}</h3>
      <p className="mt-1 max-w-md text-sm leading-relaxed text-muted">{body}</p>
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Badges                                                             */
/* ------------------------------------------------------------------ */

type Tone = 'stone' | 'lavender' | 'peach' | 'green' | 'red' | 'amber' | 'blue';
const tones: Record<Tone, string> = {
  stone: 'bg-stone-100 text-stone-700 ring-stone-200/80',
  lavender: 'bg-lavender-50 text-lavender-700 ring-lavender-200/70',
  peach: 'bg-peach-50 text-peach-700 ring-peach-200/70',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200/70',
  red: 'bg-red-50 text-red-700 ring-red-200/70',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200/70',
  blue: 'bg-sky-50 text-sky-700 ring-sky-200/70',
};
const dots: Record<Tone, string> = {
  stone: 'bg-stone-400',
  lavender: 'bg-lavender-500',
  peach: 'bg-peach-500',
  green: 'bg-emerald-500',
  red: 'bg-red-500',
  amber: 'bg-amber-500',
  blue: 'bg-sky-500',
};

export function Pill({ children, tone = 'stone', title, dot = false, className = '' }: { children: ReactNode; tone?: Tone; title?: string; dot?: boolean; className?: string }) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-xs font-medium ring-1 ring-inset [&_svg]:h-3 [&_svg]:w-3',
        tones[tone],
        className
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', dots[tone])} aria-hidden />}
      {children}
    </span>
  );
}
export const Badge = Pill;

export function MockBadge({ isMock }: { isMock: boolean }) {
  if (!isMock) return null;
  return (
    <Pill tone="peach" title="Sample results from the offline provider: no AI looked at this media. Real analysis can be set up in Settings.">
      <Cpu /> Sample AI
    </Pill>
  );
}

export function AIBadge({ isMock }: { isMock: boolean }) {
  return isMock ? (
    <MockBadge isMock />
  ) : (
    <Pill tone="lavender">
      <Sparkles /> Gemini
    </Pill>
  );
}

/** Makes the verified / evergreen / original distinction explicit everywhere a trend appears. */
export function TrendKindBadge({ kind, freshness }: { kind: TrendKind; freshness?: Freshness }) {
  if (kind === 'verified') {
    const tone = freshness === 'fresh' ? 'green' : freshness === 'aging' ? 'amber' : 'red';
    return (
      <Pill tone={tone} dot title="Observed on a real source, with a verification date">
        Verified{freshness ? ` · ${freshness}` : ''}
      </Pill>
    );
  }
  if (kind === 'evergreen')
    return (
      <Pill tone="stone" title="A long-standing format. Not a measurement of current popularity">
        Evergreen
      </Pill>
    );
  return (
    <Pill tone="lavender" title="An original AI-generated concept, not a trend">
      Original
    </Pill>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex h-5 min-w-[20px] items-center justify-center rounded border border-line-strong bg-surface px-1 font-sans text-[11px] font-medium text-muted">{children}</kbd>;
}

export function Avatar({ name, src, size = 32 }: { name: string; src?: string | null; size?: number }) {
  const initials = name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  return src ? (
    <img src={src} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover ring-1 ring-line" referrerPolicy="no-referrer" />
  ) : (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-lavender-200 to-peach-200 font-semibold text-lavender-900"
    >
      {initials || '?'}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Data display                                                       */
/* ------------------------------------------------------------------ */

const barTones = {
  lavender: 'bg-lavender-500',
  peach: 'bg-peach-400',
  green: 'bg-emerald-500',
  amber: 'bg-amber-500',
  red: 'bg-red-500',
  charcoal: 'bg-charcoal',
};

export function ProgressBar({
  value,
  max,
  tone = 'lavender',
  size = 'md',
  label,
}: {
  value: number;
  max: number;
  tone?: keyof typeof barTones;
  size?: 'sm' | 'md';
  label?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      className={cn('w-full overflow-hidden rounded-full bg-stone-200/60', size === 'sm' ? 'h-1.5' : 'h-2')}
      role="progressbar"
      aria-label={label}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={cn('h-full rounded-full transition-[width] duration-500 ease-out', barTones[tone])} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function ScoreRing({ score, size = 44 }: { score: number; size?: number }) {
  const stroke = size >= 56 ? 5 : 4;
  const r = size / 2 - stroke;
  const c = 2 * Math.PI * r;
  const color = score >= 75 ? '#7C3AED' : score >= 55 ? '#F97316' : '#A8A29E';
  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Content opportunity score ${score} out of 100`}
      title="Content opportunity score: how well your footage supports this idea. Not a prediction of views."
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#EFEBE6" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(0, Math.min(100, score)) / 100)}
          strokeLinecap="round"
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <span className={cn('tabular absolute inset-0 flex items-center justify-center font-bold text-charcoal', size >= 56 ? 'text-base' : 'text-xs')}>{score}</span>
    </div>
  );
}

/** KPI tile. */
export function Stat({
  label,
  value,
  hint,
  icon,
  to,
  tone = 'lavender',
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  to?: string;
  tone?: 'lavender' | 'peach' | 'green' | 'stone';
}) {
  const iconTone = { lavender: 'bg-lavender-50 text-lavender-700', peach: 'bg-peach-50 text-peach-700', green: 'bg-emerald-50 text-emerald-700', stone: 'bg-stone-100 text-stone-600' }[tone];
  const body = (
    <>
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-medium text-muted">{label}</span>
        {icon && <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg [&_svg]:h-4 [&_svg]:w-4', iconTone)}>{icon}</span>}
      </div>
      <div className="tabular mt-3 text-[28px] font-bold leading-none tracking-tight text-charcoal">{value}</div>
      {hint && <div className="mt-2 text-xs text-muted">{hint}</div>}
    </>
  );
  const cls = 'block rounded-2xl border border-line bg-surface p-5 shadow-xs';
  return to ? (
    <Link to={to} className={cn(cls, 'transition-all hover:-translate-y-px hover:border-line-strong hover:shadow-soft')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Label/value rows for detail panels. */
export function DescriptionList({ items }: { items: Array<{ label: ReactNode; value: ReactNode }> }) {
  return (
    <dl className="divide-y divide-line text-sm">
      {items.map((it, i) => (
        <div key={i} className="flex items-start justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
          <dt className="text-muted">{it.label}</dt>
          <dd className="text-right font-medium text-charcoal">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ------------------------------------------------------------------ */
/* Navigation controls                                                */
/* ------------------------------------------------------------------ */

export interface TabItem<K extends string> {
  key: K;
  label: ReactNode;
  count?: number;
  icon?: ReactNode;
}

/** Underline tabs for switching views within a page. */
export function Tabs<K extends string>({ items, value, onChange, className = '', label }: { items: TabItem<K>[]; value: K; onChange: (k: K) => void; className?: string; label?: string }) {
  return (
    <div role="tablist" aria-label={label} className={cn('relative -mb-px flex gap-1 overflow-x-auto border-b border-line scroll-thin', className)}>
      {items.map((t) => {
        const active = t.key === value;
        return (
          <button
            key={t.key}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.key)}
            onKeyDown={(e) => {
              const i = items.findIndex((x) => x.key === value);
              if (e.key === 'ArrowRight') onChange(items[(i + 1) % items.length].key);
              if (e.key === 'ArrowLeft') onChange(items[(i - 1 + items.length) % items.length].key);
            }}
            tabIndex={active ? 0 : -1}
            className={cn(
              'relative flex shrink-0 items-center gap-2 whitespace-nowrap px-3 pb-3 pt-1 text-sm font-medium transition-colors [&_svg]:h-4 [&_svg]:w-4',
              active ? 'text-charcoal' : 'text-muted hover:text-charcoal'
            )}
          >
            {t.icon}
            {t.label}
            {t.count !== undefined && t.count > 0 && (
              <span className={cn('tabular rounded-full px-1.5 py-px text-[11px] font-semibold', active ? 'bg-charcoal text-white' : 'bg-stone-200/70 text-stone-600')}>{t.count}</span>
            )}
            {active && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-charcoal" aria-hidden />}
          </button>
        );
      })}
    </div>
  );
}

/** Compact segmented control for filters. */
export function Segmented<K extends string>({ items, value, onChange, label, size = 'md' }: { items: Array<{ key: K; label: ReactNode }>; value: K; onChange: (k: K) => void; label?: string; size?: 'sm' | 'md' }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl bg-stone-900/[0.05] p-1">
      {items.map((it) => {
        const active = it.key === value;
        return (
          <button
            key={it.key}
            role="radio"
            aria-checked={active}
            onClick={() => onChange(it.key)}
            className={cn(
              'whitespace-nowrap rounded-lg font-medium transition-all',
              size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-[13px]',
              active ? 'bg-surface text-charcoal shadow-xs ring-1 ring-black/[0.04]' : 'text-muted hover:text-charcoal'
            )}
          >
            {it.label}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Forms                                                              */
/* ------------------------------------------------------------------ */

export function Field({ label, hint, error, required, children, className = '' }: { label: string; hint?: ReactNode; error?: string | null; required?: boolean; children: ReactNode; className?: string }) {
  const id = useId();
  return (
    <label className={cn('block', className)}>
      <span className="flex items-center gap-1 text-[13px] font-semibold text-charcoal">
        {label}
        {required && (
          <span className="text-red-600" aria-hidden>
            *
          </span>
        )}
      </span>
      <div className="mt-1.5">{children}</div>
      {error ? (
        <span id={id} className="mt-1.5 flex items-center gap-1 text-xs font-medium text-red-700">
          <AlertCircle className="h-3.5 w-3.5" /> {error}
        </span>
      ) : (
        hint && (
          <span id={id} className="mt-1.5 block text-xs leading-relaxed text-muted">
            {hint}
          </span>
        )
      )}
    </label>
  );
}

export const inputClass =
  'block w-full rounded-xl border border-line-strong bg-surface px-3.5 py-2.5 text-sm text-charcoal shadow-xs transition-colors placeholder:text-faint hover:border-stone-400 focus:border-lavender-500 focus:outline-none focus:ring-4 focus:ring-lavender-100 disabled:cursor-not-allowed disabled:bg-sunken disabled:text-muted';

export const selectClass = `${inputClass} appearance-none pr-9 cursor-pointer`;

/** Native select (best accessibility and mobile pickers) with a consistent chevron. */
export function Select({ className = '', wrapperClassName = '', children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { wrapperClassName?: string }) {
  return (
    <div className={cn('relative', wrapperClassName)}>
      <select {...props} className={cn(selectClass, className)}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
    </div>
  );
}

export function Switch({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span>
        <span className="block text-sm font-medium text-charcoal">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-muted">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn('relative mt-0.5 inline-flex h-6 w-10 shrink-0 rounded-full transition-colors', checked ? 'bg-lavender-600' : 'bg-stone-300')}
      >
        <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-xs transition-transform', checked ? 'translate-x-[18px]' : 'translate-x-0.5')} />
      </button>
    </label>
  );
}
