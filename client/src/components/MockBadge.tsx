import { Sparkles, Cpu } from 'lucide-react';

interface MockBadgeProps {
  isMock: boolean;
  label?: string;
  className?: string;
}

export function MockBadge({ isMock, label, className = '' }: MockBadgeProps) {
  if (isMock) {
    return (
      <span
        title="Mock adapter active because external API credentials or service are not configured"
        className={`inline-flex items-center gap-1.5 rounded-full border border-peach-200 bg-peach-50 px-2.5 py-0.5 text-xs font-medium text-amber-900 ${className}`}
      >
        <Cpu className="h-3 w-3 text-peach-500" />
        {label || 'Mock AI (Local)'}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-lavender-200 bg-lavender-50 px-2.5 py-0.5 text-xs font-medium text-lavender-600 ${className}`}
    >
      <Sparkles className="h-3 w-3" />
      {label || 'Gemini AI'}
    </span>
  );
}
