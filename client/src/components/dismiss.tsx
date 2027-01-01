import type { ReactNode } from 'react';
import { CircleSlash, Clock, Copy, Film, X } from 'lucide-react';
import type { DismissReason } from '../lib/types';
import { Menu, type MenuItem } from './overlay';

/** Each reason says what will happen next, so dismissing is an instruction, not a black hole. */
export const DISMISS_REASONS: Array<{ key: DismissReason; label: string; effect: string; icon: ReactNode }> = [
  { key: 'not_my_style', label: 'Not my style', effect: 'I’ll suggest fewer ideas like this', icon: <CircleSlash /> },
  { key: 'footage_weak', label: 'The footage isn’t strong enough', effect: 'I’ll lean on your better clips', icon: <Film /> },
  { key: 'already_posted', label: 'Already posted something like it', effect: 'I won’t suggest it again', icon: <Copy /> },
  { key: 'not_now', label: 'Not now', effect: 'It waits in Dismissed; restore it any time', icon: <Clock /> },
];

export const dismissEffect = (r: DismissReason | null | undefined) => DISMISS_REASONS.find((d) => d.key === r)?.effect ?? 'Moved to Dismissed';

export function dismissItems(onPick: (r: DismissReason) => void): MenuItem[] {
  return DISMISS_REASONS.map((d) => ({
    icon: d.icon,
    label: (
      <span className="flex flex-col">
        <span>{d.label}</span>
        <span className="text-xs font-normal text-muted">{d.effect}</span>
      </span>
    ),
    onSelect: () => onPick(d.key),
  }));
}

/** "Not for me" button with the reasons menu. */
export function DismissMenu({ onPick, label = 'Not for me', className }: { onPick: (r: DismissReason) => void; label?: string; className?: string }) {
  return (
    <Menu
      header={<span className="text-xs font-semibold text-muted">Why isn’t this one for you?</span>}
      items={dismissItems(onPick)}
      trigger={(p) => (
        <button {...p} className={className ?? 'inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-muted hover:bg-stone-100 hover:text-charcoal'}>
          <X className="h-3.5 w-3.5" aria-hidden /> {label}
        </button>
      )}
    />
  );
}
