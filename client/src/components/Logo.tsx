import { Compass } from 'lucide-react';

/** Brand mark: compass in a charcoal tile with a warm gradient glow. */
export function Logo({ size = 32, withText = true, className = '' }: { size?: number; withText?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <span
        className="relative inline-flex items-center justify-center rounded-[10px] bg-charcoal shadow-xs"
        style={{ width: size, height: size }}
        aria-hidden
      >
        <span className="absolute inset-0 rounded-[10px] bg-gradient-to-br from-lavender-500/30 via-transparent to-peach-400/30" />
        <Compass className="relative text-peach-200" style={{ width: size * 0.56, height: size * 0.56 }} strokeWidth={2.2} />
      </span>
      {withText && <span className="text-[17px] font-bold tracking-tight text-charcoal">TripTale</span>}
    </span>
  );
}
