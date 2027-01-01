import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { cn, IconButton } from './ui';

/* ------------------------------------------------------------------ */
/* Focus management shared by dialogs and sheets                      */
/* ------------------------------------------------------------------ */

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Traps focus inside `ref`, closes on Escape, locks body scroll and restores focus on close. */
function useModal(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = window.setTimeout(() => {
      const el = ref.current;
      const target = el?.querySelector<HTMLElement>('[data-autofocus]') ?? el?.querySelector<HTMLElement>(FOCUSABLE) ?? el;
      target?.focus();
    }, 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
      if (e.key === 'Tab' && ref.current) {
        const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open]);
  return ref;
}

/* ------------------------------------------------------------------ */
/* Dialog                                                             */
/* ------------------------------------------------------------------ */

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const ref = useModal(open, onClose);
  const titleId = useId();
  const descId = useId();
  if (!open) return null;
  const width = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }[size];
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-6">
      <div className="absolute inset-0 animate-fade-in bg-stone-950/40 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn('relative flex max-h-[92vh] w-full animate-pop-in flex-col rounded-t-2xl bg-surface shadow-pop sm:rounded-2xl', width)}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-[17px] font-semibold tracking-tight text-charcoal">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-0.5 text-sm text-muted">
                {description}
              </p>
            )}
          </div>
          <IconButton label="Close" size="sm" onClick={onClose} className="-mr-2">
            <X />
          </IconButton>
        </div>
        <div className="scroll-thin overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-canvas/60 px-6 py-3.5 sm:rounded-b-2xl">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

/** Side panel for detail views and editors. */
export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  side = 'right',
  width = 'max-w-xl',
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  side?: 'right' | 'left';
  width?: string;
}) {
  const ref = useModal(open, onClose);
  const titleId = useId();
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[60]">
      <div className="absolute inset-0 animate-fade-in bg-stone-950/35 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          'absolute inset-y-0 flex w-full flex-col bg-surface shadow-pop',
          width,
          side === 'right' ? 'right-0 animate-slide-in-right' : 'left-0 animate-slide-in-left'
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-[17px] font-semibold tracking-tight text-charcoal">
              {title}
            </h2>
            {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
          </div>
          <IconButton label="Close" size="sm" onClick={onClose} className="-mr-2">
            <X />
          </IconButton>
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-canvas/60 px-6 py-3.5">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------------------------------------------ */
/* Dropdown menu                                                      */
/* ------------------------------------------------------------------ */

export interface MenuItem {
  label: ReactNode;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
}

/** Accessible dropdown: arrow keys move, Enter selects, Escape or a click outside closes. */
export function Menu({
  trigger,
  items,
  align = 'end',
  header,
  placement = 'bottom',
}: {
  trigger: (props: { onClick: () => void; 'aria-expanded': boolean; 'aria-haspopup': 'menu' }) => ReactNode;
  items: MenuItem[];
  align?: 'start' | 'end';
  header?: ReactNode;
  placement?: 'bottom' | 'top';
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.setTimeout(() => list.current?.focus(), 0);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  return (
    <div ref={box} className="relative">
      {trigger({ onClick: () => (setActive(0), setOpen((o) => !o)), 'aria-expanded': open, 'aria-haspopup': 'menu' })}
      {open && (
        <div
          ref={list}
          role="menu"
          tabIndex={-1}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((a) => (a + 1) % items.length);
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => (a - 1 + items.length) % items.length);
            }
            if (e.key === 'Enter') {
              e.preventDefault();
              const it = items[active];
              if (it && !it.disabled) {
                setOpen(false);
                it.onSelect();
              }
            }
          }}
          className={cn(
            'absolute z-50 min-w-[220px] animate-pop-in rounded-xl border border-line bg-surface p-1.5 shadow-pop focus:outline-none',
            align === 'end' ? 'right-0' : 'left-0',
            placement === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2'
          )}
        >
          {header && <div className="border-b border-line px-2.5 pb-2 pt-1.5 text-sm">{header}</div>}
          <div className={header ? 'pt-1' : ''}>
            {items.map((it, i) => (
              <button
                key={i}
                role="menuitem"
                disabled={it.disabled}
                onMouseEnter={() => setActive(i)}
                onClick={() => {
                  setOpen(false);
                  it.onSelect();
                }}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors disabled:opacity-40 [&_svg]:h-4 [&_svg]:w-4',
                  it.danger ? 'text-red-700' : 'text-charcoal',
                  i === active && (it.danger ? 'bg-red-50' : 'bg-stone-100')
                )}
              >
                {it.icon && <span className={it.danger ? 'text-red-600' : 'text-muted'}>{it.icon}</span>}
                {it.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Toasts                                                             */
/* ------------------------------------------------------------------ */

type ToastTone = 'success' | 'error' | 'info';
export interface ToastAction {
  label: string;
  onClick: () => void | Promise<void>;
}
interface Toast {
  id: number;
  tone: ToastTone;
  title: string;
  description?: string;
  action?: ToastAction;
}
type ToastInput = Omit<Toast, 'id'>;

const ToastCtx = createContext<(t: ToastInput) => void>(() => undefined);
const TOAST_ICON = {
  success: <CheckCircle2 className="h-4 w-4 text-emerald-600" />,
  error: <AlertCircle className="h-4 w-4 text-red-600" />,
  info: <Info className="h-4 w-4 text-lavender-600" />,
};

/** One toast. Its timer pauses while it is hovered or holds focus, so an Undo is never snatched away. */
function ToastItem({ t, onDone }: { t: Toast; onDone: () => void }) {
  const ms = t.action ? 8000 : t.tone === 'error' ? 7000 : 4500;
  const left = useRef(ms);
  const started = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const [paused, setPaused] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (paused) return;
    started.current = Date.now();
    timer.current = window.setTimeout(() => done.current(), left.current);
    return () => {
      window.clearTimeout(timer.current);
      left.current = Math.max(1200, left.current - (Date.now() - started.current));
    };
  }, [paused]);

  return (
    <div
      role={t.tone === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setPaused(false)}
      className="pointer-events-auto flex animate-toast-in items-start gap-3 rounded-xl border border-line bg-surface p-3.5 shadow-pop"
    >
      <span className="mt-0.5">{TOAST_ICON[t.tone]}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-charcoal">{t.title}</p>
        {t.description && <p className="mt-0.5 text-[13px] leading-snug text-muted">{t.description}</p>}
      </div>
      {t.action && (
        <button
          onClick={async () => {
            onDone();
            await t.action!.onClick();
          }}
          className="-my-1 h-8 shrink-0 rounded-lg px-2.5 text-[13px] font-semibold text-lavender-700 hover:bg-lavender-50"
        >
          {t.action.label}
        </button>
      )}
      <button onClick={onDone} className="-m-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-faint hover:bg-stone-100 hover:text-charcoal" aria-label="Dismiss notification">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: ToastInput) => {
    const id = Date.now() + Math.random();
    setToasts((xs) => [...xs.slice(-3), { ...t, id }]);
  }, []);
  // Safety net: an action that fails without its own error handling still tells the person, in plain words
  useEffect(() => {
    const onReject = (e: PromiseRejectionEvent) => {
      const err = e.reason as { name?: string; status?: number; message?: string } | undefined;
      if (!err || typeof err.message !== 'string' || typeof err.status !== 'number') return; // only API errors
      e.preventDefault();
      push({ tone: 'error', title: 'That didn’t go through', description: err.message });
    };
    window.addEventListener('unhandledrejection', onReject);
    return () => window.removeEventListener('unhandledrejection', onReject);
  }, [push]);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      {/* Above the mobile tab bar (and the iOS home indicator); bottom-right on desktop */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-[70] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 lg:bottom-4"
      >
        {toasts.map((t) => (
          <ToastItem key={t.id} t={t} onDone={() => setToasts((xs) => xs.filter((x) => x.id !== t.id))} />
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

type ToastOpts = { description?: string; action?: ToastAction };
const opts = (d?: string | ToastOpts): ToastOpts => (typeof d === 'string' ? { description: d } : d ?? {});

/**
 * toast.success('Saved'), toast.error('Could not save', 'details'), toast.info(...).
 * Reversible actions pass an undo: toast.success('Idea dismissed', { action: { label: 'Undo', onClick } }).
 */
export function useToast() {
  const push = useContext(ToastCtx);
  return useMemo(
    () => ({
      success: (title: string, d?: string | ToastOpts) => push({ tone: 'success', title, ...opts(d) }),
      error: (title: string, d?: string | ToastOpts) => push({ tone: 'error', title, ...opts(d) }),
      info: (title: string, d?: string | ToastOpts) => push({ tone: 'info', title, ...opts(d) }),
    }),
    [push]
  );
}

/** Confirmation dialog hook: `const confirm = useConfirm(); if (await confirm({...})) …` */
const ConfirmCtx = createContext<(o: ConfirmOptions) => Promise<boolean>>(async () => false);
interface ConfirmOptions {
  title: string;
  body?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const ask = useCallback((o: ConfirmOptions) => new Promise<boolean>((resolve) => setState({ ...o, resolve })), []);
  const close = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };
  return (
    <ConfirmCtx.Provider value={ask}>
      {children}
      <Dialog
        open={Boolean(state)}
        onClose={() => close(false)}
        title={state?.title ?? ''}
        size="sm"
        footer={
          <>
            <button onClick={() => close(false)} className="h-10 rounded-xl px-4 text-sm font-semibold text-muted hover:bg-stone-100 hover:text-charcoal">
              Cancel
            </button>
            <button
              data-autofocus
              onClick={() => close(true)}
              className={cn('h-10 rounded-xl px-4 text-sm font-semibold text-white shadow-xs', state?.danger ? 'bg-red-600 hover:bg-red-700' : 'bg-charcoal hover:bg-ink-soft')}
            >
              {state?.confirmLabel ?? 'Confirm'}
            </button>
          </>
        }
      >
        <div className="text-sm leading-relaxed text-muted">{state?.body}</div>
      </Dialog>
    </ConfirmCtx.Provider>
  );
}

export function useConfirm() {
  return useContext(ConfirmCtx);
}
