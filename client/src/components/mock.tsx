import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Cpu, Settings } from 'lucide-react';
import { Dialog } from './overlay';
import { Pill } from './ui';

/**
 * "Sample AI" badge that explains itself: what differs from real analysis and where to switch it on.
 * Use inside cards that are links with <MockBadge> instead (a button can't sit inside a link).
 */
export function MockExplainer({ isMock, what = 'these results' }: { isMock: boolean; what?: string }) {
  const [open, setOpen] = useState(false);
  if (!isMock) return null;
  return (
    <>
      <button onClick={() => setOpen(true)} className="rounded-full focus-visible:outline-none" aria-haspopup="dialog">
        <Pill tone="peach" className="cursor-pointer hover:bg-peach-100">
          <Cpu /> Sample AI · what’s this?
        </Pill>
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="These are sample AI results"
        size="sm"
        footer={
          <Link to="/settings#ai" onClick={() => setOpen(false)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-charcoal px-4 text-sm font-semibold text-white hover:bg-ink-soft">
            <Settings className="h-4 w-4" aria-hidden /> Open AI settings
          </Link>
        }
      >
        <div className="space-y-3 text-sm leading-relaxed text-ink-soft">
          <p>
            TripTale is running its offline sample provider, so no AI looked at your photos or videos. {what[0].toUpperCase() + what.slice(1)} show how
            the app works, not what your footage holds.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Descriptions, tags and places are placeholders.</li>
            <li>Clip picks and scores follow simple rules, not what is in the frame.</li>
            <li>Hooks and captions are templates.</li>
          </ul>
          <p>Once real analysis is set up in Settings, re-run the analysis and the strategist to replace them.</p>
        </div>
      </Dialog>
    </>
  );
}
