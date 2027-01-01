import { useState } from 'react';
import { ClipboardCopy, Download, PartyPopper, Smartphone, Type, X } from 'lucide-react';
import { mediaUrl } from '../lib/api';
import { range } from '../lib/format';
import type { ContentIdea, UserPreferences } from '../lib/types';
import { useToast } from './overlay';
import { QrCode } from './qr';
import { Card, cn } from './ui';

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Everything needed to make the post in an editor on the phone: open this page there (QR or link),
 * download the clips in shot order, and copy the caption and on-screen text in one go.
 */
export function HandOffCard({ idea, preferences }: { idea: ContentIdea; preferences?: UserPreferences }) {
  const toast = useToast();
  const [qr, setQr] = useState(false);
  const url = typeof window !== 'undefined' ? window.location.href.split('#')[0] : '';
  const texts = idea.clips.map((c, i) => (c.onScreenText ?? (i === 0 ? idea.hook : null)) && `${i + 1}. ${c.onScreenText ?? idea.hook}`).filter(Boolean) as string[];
  const vertical = idea.format === 'reel' || idea.format === 'story' || idea.format === 'series';
  const others = (preferences?.platforms ?? []).filter((p) => p !== 'instagram');

  async function copy(text: string, what: string) {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied`);
  }

  return (
    <Card>
      <h2 id="make-it" className="scroll-mt-24 text-[15px] font-semibold text-charcoal">
        Make it
      </h2>
      <p className="mt-0.5 text-xs leading-relaxed text-muted">
        Edit in Instagram Edits, CapCut or any app.
        {vertical && others.length > 0 && ` The same 9:16 edit works for ${others.map((p) => (p === 'tiktok' ? 'TikTok' : 'YouTube Shorts')).join(' and ')}.`}
      </p>

      <div className="mt-4 space-y-2">
        <div className="rounded-xl border border-line">
          <button onClick={() => setQr((v) => !v)} aria-expanded={qr} className="flex h-11 w-full items-center gap-2.5 px-3 text-left text-sm font-semibold text-charcoal hover:bg-stone-50">
            <Smartphone className="h-4 w-4 text-lavender-600" aria-hidden /> Send to phone
          </button>
          {qr && (
            <div className="flex flex-col gap-3 border-t border-line p-3 sm:flex-row sm:items-center">
              <QrCode value={url} size={120} label="QR code that opens this idea on your phone" />
              <div className="text-xs leading-relaxed text-muted">
                <p>Scan with your phone’s camera to open this idea there. Sign in with the same account.</p>
                <button onClick={() => void copy(url, 'Link')} className="mt-2 inline-flex h-8 items-center gap-1 rounded-lg px-2 font-semibold text-lavender-700 hover:bg-lavender-50">
                  <ClipboardCopy className="h-3.5 w-3.5" aria-hidden /> Copy link instead
                </button>
              </div>
            </div>
          )}
        </div>

        <details className="group rounded-xl border border-line">
          <summary className="flex h-11 cursor-pointer items-center gap-2.5 px-3 text-sm font-semibold text-charcoal hover:bg-stone-50">
            <Download className="h-4 w-4 text-lavender-600" aria-hidden /> Download clips in order
            <span className="ml-auto text-xs font-medium text-muted">{idea.clips.length}</span>
          </summary>
          <ol className="space-y-1 border-t border-line p-2">
            {idea.clips.map((c, i) => {
              const expired = Boolean(c.previewsExpiredAt);
              return (
                <li key={c.id}>
                  <a
                    href={expired ? undefined : mediaUrl.preview(c.mediaId)}
                    download={expired ? undefined : `${pad(i + 1)}-${c.filename}`}
                    aria-disabled={expired}
                    className={cn('flex min-h-[40px] items-center gap-2 rounded-lg px-2 text-xs', expired ? 'cursor-not-allowed text-muted' : 'text-charcoal hover:bg-lavender-50')}
                  >
                    <span className="tabular w-5 font-bold text-muted">{pad(i + 1)}</span>
                    <span className="min-w-0 flex-1 truncate font-medium">{c.filename}</span>
                    {c.startSec !== null && <span className="tabular shrink-0 rounded bg-charcoal px-1.5 py-0.5 font-mono text-[10px] text-white">{range(c.startSec, c.endSec)}</span>}
                    {expired ? <span className="shrink-0">Expired</span> : <Download className="h-3.5 w-3.5 shrink-0 text-lavender-600" aria-hidden />}
                  </a>
                </li>
              );
            })}
          </ol>
          <p className="border-t border-line px-3 py-2 text-[11px] leading-relaxed text-muted">Files are numbered in shot order. These are preview copies; for full quality use the originals, trimmed to the times shown.</p>
        </details>

        <button
          onClick={() => void copy(`${idea.caption}\n\n${idea.hashtags.join(' ')}`.trim(), 'Caption and hashtags')}
          className="flex h-11 w-full items-center gap-2.5 rounded-xl border border-line px-3 text-left text-sm font-semibold text-charcoal hover:bg-stone-50"
        >
          <ClipboardCopy className="h-4 w-4 text-lavender-600" aria-hidden /> Copy caption with hashtags
        </button>
        {texts.length > 0 && (
          <button onClick={() => void copy(texts.join('\n'), 'On-screen text')} className="flex h-11 w-full items-center gap-2.5 rounded-xl border border-line px-3 text-left text-sm font-semibold text-charcoal hover:bg-stone-50">
            <Type className="h-4 w-4 text-lavender-600" aria-hidden /> Copy on-screen text
            <span className="ml-auto text-xs font-medium text-muted">{texts.length} lines</span>
          </button>
        )}
      </div>
    </Card>
  );
}

const FIRST_KEY = 'triptale.firstIdeaSeen';

/** A short, non-blocking celebration the first time someone opens an idea, pointing at the hand-off. */
export function FirstIdeaBanner() {
  const [show, setShow] = useState(() => typeof localStorage !== 'undefined' && localStorage.getItem(FIRST_KEY) !== '1');
  if (!show) return null;
  const close = () => {
    localStorage.setItem(FIRST_KEY, '1');
    setShow(false);
  };
  return (
    <div role="status" className="mb-6 flex animate-pop-in items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
      <PartyPopper className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-emerald-900">Your first idea, built from your own footage</p>
        <p className="mt-0.5 text-emerald-900/80">
          Tweak the hook if you like, then use{' '}
          <a href="#make-it" onClick={close} className="font-semibold underline underline-offset-2">
            Make it
          </a>{' '}
          to send it to your phone and edit.
        </p>
      </div>
      <button onClick={close} className="hit-44 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-emerald-800 hover:bg-emerald-100" aria-label="Dismiss">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
