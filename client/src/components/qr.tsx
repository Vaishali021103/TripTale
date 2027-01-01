import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { cn } from './ui';

/** A QR code for a URL, rendered as inline SVG (no network calls; the URL never leaves the browser). */
export function QrCode({ value, label, size = 168, className }: { value: string; label: string; size?: number; className?: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    QRCode.toString(value, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1C1917', light: '#FFFFFF' } })
      .then((s) => live && setSvg(s))
      .catch(() => live && setSvg(null));
    return () => {
      live = false;
    };
  }, [value]);
  return (
    <div
      role="img"
      aria-label={label}
      style={{ width: size, height: size }}
      className={cn('overflow-hidden rounded-xl bg-white p-2 ring-1 ring-line [&>svg]:h-full [&>svg]:w-full', !svg && 'skeleton', className)}
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    />
  );
}
