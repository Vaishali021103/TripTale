import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CalendarDays, Cpu, Database, RotateCcw, X, Image as ImageIcon, Link2, ShieldAlert, Trash2, User } from 'lucide-react';
import { useAuth } from '../components/Auth';
import { Dialog, useConfirm, useToast } from '../components/overlay';
import { Avatar, Button, Card, cn, ErrorNote, Field, PageHeader, Pill, ProgressBar, Select, Skeleton, inputClass } from '../components/ui';
import { api, googleAuthUrl } from '../lib/api';
import { label } from '../lib/format';
import type { UserPreferences } from '../lib/types';
import { useLoad } from '../lib/hooks';

const SECTIONS = [
  { id: 'account', label: 'Account', icon: <User /> },
  { id: 'connections', label: 'Connections', icon: <Link2 /> },
  { id: 'posting', label: 'Posting', icon: <CalendarDays /> },
  { id: 'ai', label: 'AI usage & budget', icon: <Cpu /> },
  { id: 'data', label: 'Data & privacy', icon: <Database /> },
];

function Section({ id, title, description, children }: { id: string; title: string; description: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24">
      <Card padding="none">
        <div className="border-b border-line px-6 py-5">
          <h2 id={`${id}-h`} className="text-[15px] font-semibold text-charcoal">
            {title}
          </h2>
          <p className="mt-0.5 text-sm text-muted">{description}</p>
        </div>
        <div className="divide-y divide-line">{children}</div>
      </Card>
    </section>
  );
}

const PLATFORM_OPTS: Array<{ key: UserPreferences['platforms'][number]; label: string }> = [
  { key: 'instagram', label: 'Instagram' },
  { key: 'tiktok', label: 'TikTok' },
  { key: 'youtube', label: 'YouTube Shorts' },
];

/** The first-run answers, editable: where you post and your weekly goal. */
function PostingPrefs({ prefs, onSaved }: { prefs: UserPreferences; onSaved: () => void }) {
  const toast = useToast();
  async function save(patch: Partial<Pick<UserPreferences, 'platforms' | 'postsPerWeek'>>) {
    await api.savePreferences(patch);
    onSaved();
    toast.success('Saved');
  }
  return (
    <>
      <Row title="Where you post" description="I mention when an edit also works for these apps.">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Where you post">
          {PLATFORM_OPTS.map((p) => {
            const on = prefs.platforms.includes(p.key);
            return (
              <button
                key={p.key}
                aria-pressed={on}
                onClick={() => void save({ platforms: on ? prefs.platforms.filter((x) => x !== p.key) : [...prefs.platforms, p.key] })}
                className={cn('h-9 rounded-lg border px-3 text-xs font-semibold transition', on ? 'border-lavender-400 bg-lavender-50 text-lavender-800' : 'border-line text-muted hover:text-charcoal')}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </Row>
      <Row title="Weekly posting goal" description="Shown on your dashboard next to how many ideas you’ve planned.">
        <Select aria-label="Weekly posting goal" value={prefs.postsPerWeek ?? ''} onChange={(e) => void save({ postsPerWeek: e.target.value ? Number(e.target.value) : null })}>
          <option value="">No goal</option>
          {[1, 2, 3, 4, 5, 7].map((n) => (
            <option key={n} value={n}>
              {n}× a week
            </option>
          ))}
        </Select>
      </Row>
    </>
  );
}

const FORMAT_OPTS: Array<{ key: NonNullable<UserPreferences['formats']>[number]; label: string }> = [
  { key: 'reel', label: 'Reels' },
  { key: 'carousel', label: 'Carousels' },
  { key: 'story', label: 'Stories' },
  { key: 'post', label: 'Single posts' },
  { key: 'series', label: 'Series' },
];

/** What the strategist should and shouldn't suggest, plus what it learned from dismissals. */
function IdeaPrefs({ prefs, onSaved }: { prefs: UserPreferences; onSaved: () => void }) {
  const toast = useToast();
  const [topic, setTopic] = useState('');
  const formats = prefs.formats ?? [];
  const topics = prefs.avoidTopics ?? [];
  const learned = Object.entries(prefs.learned?.notMyStyle ?? {}).filter(([, n]) => n > 0);
  async function save(patch: Parameters<typeof api.savePreferences>[0], msg = 'Saved') {
    await api.savePreferences(patch);
    onSaved();
    toast.success(msg, 'Applies to your next strategist run.');
  }
  return (
    <>
      <Row title="Formats to suggest" description="Leave all off for any format.">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Formats to suggest">
          {FORMAT_OPTS.map((f) => {
            const on = formats.includes(f.key);
            return (
              <button
                key={f.key}
                aria-pressed={on}
                onClick={() => void save({ formats: on ? formats.filter((x) => x !== f.key) : [...formats, f.key] })}
                className={cn('h-9 rounded-lg border px-3 text-xs font-semibold transition', on ? 'border-lavender-400 bg-lavender-50 text-lavender-800' : 'border-line text-muted hover:text-charcoal')}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </Row>
      <Row title="Tone for hooks and captions">
        <Select aria-label="Tone for hooks and captions" value={prefs.tone ?? ''} onChange={(e) => void save({ tone: (e.target.value || null) as UserPreferences['tone'] })}>
          <option value="">No preference</option>
          <option value="warm">Warm</option>
          <option value="funny">Funny</option>
          <option value="calm">Calm</option>
          <option value="bold">Bold</option>
        </Select>
      </Row>
      <Row title="Topics to avoid" description="Ideas that mention these are never suggested, e.g. “alcohol”, “my kids”.">
        <div className="flex max-w-sm flex-col gap-2">
          {topics.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {topics.map((t) => (
                <span key={t} className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-canvas pl-2.5 pr-1 text-xs font-medium text-charcoal">
                  {t}
                  <button onClick={() => void save({ avoidTopics: topics.filter((x) => x !== t) })} className="hit-44 flex h-6 w-6 items-center justify-center rounded-md hover:bg-stone-100" aria-label={`Stop avoiding ${t}`}>
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const v = topic.trim();
              if (!v || topics.includes(v)) return;
              void save({ avoidTopics: [...topics, v] });
              setTopic('');
            }}
          >
            <input className={cn(inputClass, 'h-9 py-1 text-sm')} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Add a topic" aria-label="Add a topic to avoid" maxLength={40} />
            <Button type="submit" size="sm" variant="secondary">
              Add
            </Button>
          </form>
        </div>
      </Row>
      <Row
        title="Learned from your dismissals"
        description={
          learned.length
            ? `Dismissed as “not my style”: ${learned.map(([c, n]) => `${label(c)} (${n}×)`).join(', ')}. Categories dismissed twice aren’t suggested.`
            : 'Nothing yet. When you dismiss an idea as “not my style”, I suggest fewer like it.'
        }
      >
        {learned.length > 0 && (
          <Button
            variant="secondary"
            size="sm"
            icon={<RotateCcw />}
            onClick={async () => {
              await api.resetLearned();
              onSaved();
              toast.success('Learned preferences reset');
            }}
          >
            Reset learned preferences
          </Button>
        )}
      </Row>
    </>
  );
}

function Row({ title, description, children }: { title: ReactNode; description?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="text-sm font-medium text-charcoal">{title}</div>
        {description && <div className="mt-0.5 text-[13px] leading-relaxed text-muted">{description}</div>}
      </div>
      {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </div>
  );
}

export function SettingsPage() {
  const { me, refresh } = useAuth();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const { data, error, loading, reload } = useLoad(() => api.settings(), []);
  const [budget, setBudget] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const { hash } = useLocation();
  // Deep links such as /settings#ai (from the Sample AI explainer) land on their section once it renders
  useEffect(() => {
    if (!data || !hash) return;
    const el = document.getElementById(hash.slice(1));
    if (el) {
      el.scrollIntoView({ block: 'start' });
      el.setAttribute('tabindex', '-1');
      el.focus({ preventScroll: true });
    }
  }, [data, hash]);

  if (loading && !data)
    return (
      <div role="status" aria-label="Loading settings">
        <Skeleton className="h-8 w-40" />
        <div className="mt-8 space-y-6">
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      </div>
    );
  if (error || !data) return <ErrorNote message={error ?? 'Failed to load'} onRetry={() => reload()} />;

  async function disconnect() {
    const ok = await confirm({
      title: 'Revoke Google Photos access?',
      body: 'TripTale’s access is revoked at Google and the stored tokens are deleted. Media you already imported stays until you delete it. You can connect again any time.',
      confirmLabel: 'Revoke access',
      danger: true,
    });
    if (!ok) return;
    setBusy('google');
    await api.disconnectGoogle();
    await Promise.all([reload(true), refresh()]);
    setBusy(null);
    toast.success('Google access revoked');
  }
  async function saveBudget() {
    setBusy('budget');
    await api.setBudget(budget === '' ? null : Number(budget));
    setBudget('');
    await reload(true);
    setBusy(null);
    toast.success(budget === '' ? 'Budget reset to the default' : 'Daily budget saved');
  }
  async function deleteAll() {
    setBusy('delete');
    await api.deleteAccount();
    await refresh();
    navigate('/');
  }

  const used = data.usage.last24hTokens;
  const cap = data.usage.dailyBudgetTokens;
  const user = me?.user;

  return (
    <>
      <PageHeader title="Settings" subtitle="Manage connections, AI spending and your data." />
      <div className="grid gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="hidden lg:block">
          <ul className="sticky top-8 space-y-0.5">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-stone-900/[0.04] hover:text-charcoal [&_svg]:h-4 [&_svg]:w-4 [&_svg]:text-faint">
                  {s.icon}
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-6">
          <Section id="account" title="Account" description="How you’re signed in.">
            <Row
              title={
                <span className="flex items-center gap-3">
                  <Avatar name={user?.name || user?.email || '?'} src={user?.avatarUrl} size={40} />
                  <span>
                    <span className="block font-semibold">{user?.name || 'Traveler'}</span>
                    <span className="block text-[13px] font-normal text-muted">{user?.email}</span>
                  </span>
                </span>
              }
            >
              {user?.role === 'admin' && <Pill tone="lavender">Admin</Pill>}
            </Row>
          </Section>

          <Section id="connections" title="Connections" description="Where your media and trend data come from.">
            <Row
              title={
                <span className="flex items-center gap-2">
                  <ImageIcon className="h-4 w-4 text-sky-600" aria-hidden /> Google Photos
                </span>
              }
              description={
                data.google.connected ? (
                  <>
                    Connected as {data.google.email ?? 'your Google account'} · {label(data.google.status)}. Access is limited to the photos and videos you pick in the Picker.
                  </>
                ) : (
                  'Not connected. Connect to select trip media straight from Google Photos.'
                )
              }
            >
              {data.google.connected ? (
                <Button variant="secondary" onClick={disconnect} loading={busy === 'google'}>
                  Revoke access
                </Button>
              ) : me?.auth.google ? (
                <a href={googleAuthUrl('photos', '/settings')} className="inline-flex h-10 items-center rounded-xl bg-charcoal px-4 text-sm font-semibold text-white shadow-xs hover:bg-ink-soft">
                  Connect
                </a>
              ) : (
                <Pill>Not configured on server</Pill>
              )}
            </Row>
            {data.trendSources.map((s) => (
              <Row key={s.id} title={s.label} description={s.available ? 'Available to your strategist.' : 'Not configured on this server.'}>
                <Pill tone={s.available ? 'green' : 'stone'} dot>
                  {s.available ? 'Configured' : 'Off'}
                </Pill>
              </Row>
            ))}
          </Section>

          {me?.preferences && (
            <Section id="posting" title="Posting & ideas" description="Defaults for your dashboard and your strategist. Nothing is ever posted for you.">
              <PostingPrefs prefs={me.preferences} onSaved={() => void refresh()} />
              <IdeaPrefs prefs={me.preferences} onSaved={() => void refresh()} />
            </Section>
          )}

          <Section
            id="ai"
            title="AI usage & budget"
            description={data.ai.isMock ? 'Running the offline sample provider (no API key): descriptions, clip picks and captions are placeholders. Add a Gemini API key on the server to analyze your real footage.' : `Using ${data.ai.provider} · ${data.ai.model} · embeddings ${data.ai.embeddingModel}. Each item is analyzed once and cached.`}
          >
            <div className="px-6 py-5">
              <div className="mb-2 flex items-baseline justify-between text-sm">
                <span className="font-medium text-charcoal">Tokens used in the last 24 hours</span>
                <span className="tabular text-muted">
                  {used.toLocaleString()} / {cap > 0 ? cap.toLocaleString() : 'unlimited'}
                </span>
              </div>
              <ProgressBar value={used} max={cap > 0 ? cap : Math.max(used, 1)} tone={cap > 0 && used / cap > 0.85 ? 'red' : 'lavender'} label="Daily token usage" />
            </div>
            <div className="px-6 py-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveBudget();
                }}
                className="flex flex-col gap-3 sm:flex-row sm:items-end"
              >
                <Field label="Daily token budget" hint="Leave empty to use the server default." className="sm:w-64">
                  <input type="number" min={0} step={1000} className={inputClass} placeholder={cap > 0 ? cap.toLocaleString() : 'Unlimited'} value={budget} onChange={(e) => setBudget(e.target.value)} />
                </Field>
                <Button type="submit" variant="secondary" loading={busy === 'budget'} className="sm:mb-[26px]">
                  {budget === '' ? 'Reset to default' : 'Save budget'}
                </Button>
              </form>
            </div>
            {data.usage.last30Days.length > 0 && (
              <div className="relative overflow-x-auto px-6 py-5">
                <table className="w-full text-sm">
                  <caption className="mb-2 text-left text-xs font-semibold uppercase tracking-wider text-faint">Last 30 days</caption>
                  <thead>
                    <tr className="text-left text-xs text-muted">
                      <th scope="col" className="pb-2 font-medium">
                        Operation
                      </th>
                      <th scope="col" className="pb-2 text-right font-medium">
                        Calls
                      </th>
                      <th scope="col" className="pb-2 text-right font-medium">
                        Tokens
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.usage.last30Days.map((u) => (
                      <tr key={u.operation}>
                        <td className="py-2 text-charcoal">{label(u.operation)}</td>
                        <td className="tabular py-2 text-right text-muted">{u.calls.toLocaleString()}</td>
                        <td className="tabular py-2 text-right font-medium text-charcoal">{u.tokens.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Row
              title="Limits"
              description={`Up to ${data.limits.maxAnalyzedItemsPerTrip.toLocaleString()} analyzed items per trip; videos are analyzed up to ${Math.round(data.limits.videoMaxAnalysisSec / 60)} minutes each.`}
            />
          </Section>

          <Section
            id="data"
            title="Data & privacy"
            description={
              <>
                What I keep, and how to remove it. See also the{' '}
                <Link to="/accessibility" className="font-medium text-lavender-700 hover:underline">
                  accessibility statement
                </Link>
                .
              </>
            }
          >
            <Row
              title="What I analyze"
              description={`Only the photos and videos you pick or upload: up to ${data.limits.maxAnalyzedItemsPerTrip.toLocaleString()} items per trip, and the first ${data.limits.videoMaxAnalysisSec}s of each video. Nothing else in your Google Photos library is visible to TripTale.`}
            />
            <Row
              title="Where it goes"
              description={
                data.ai.isMock
                  ? 'Nowhere else: this server runs the sample provider, so no media leaves it.'
                  : `Frames and audio are sent to Google’s Gemini API (${data.ai.model}) to be described. The results are stored in TripTale’s database under your account.`
              }
            />
            <Row
              title="Model training"
              description={
                data.ai.isMock
                  ? 'TripTale doesn’t train any model on your media.'
                  : 'TripTale doesn’t train any model on your media. Google’s terms for the paid Gemini API say API content isn’t used to train its models; on the free tier, Google may use it to improve its products.'
              }
            />
            <Row
              title="Stored media"
              description={`Only thumbnails and low-resolution previews are kept (storage: ${data.storage.driver}) so you can preview suggested clips. Originals are discarded after processing. Deleting a trip removes everything in it.`}
            />
            <div className={cn('flex flex-col gap-3 bg-red-50/50 px-6 py-5 sm:flex-row sm:items-center sm:justify-between')}>
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-red-800">
                  <ShieldAlert className="h-4 w-4" aria-hidden /> Delete account
                </div>
                <p className="mt-0.5 text-[13px] text-red-800/80">Revokes Google access and permanently deletes every trip, preview, analysis, idea and trend you added.</p>
              </div>
              <Button variant="danger" icon={<Trash2 />} onClick={() => setDeleteOpen(true)}>
                Delete everything
              </Button>
            </div>
          </Section>
        </div>
      </div>

      <Dialog
        open={deleteOpen}
        onClose={() => {
          setDeleteOpen(false);
          setTyped('');
        }}
        title="Delete your account?"
        description="This can’t be undone."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <button
              disabled={typed !== 'DELETE' || busy === 'delete'}
              onClick={deleteAll}
              className="inline-flex h-10 items-center rounded-xl bg-red-600 px-4 text-sm font-semibold text-white shadow-xs hover:bg-red-700 disabled:opacity-40"
            >
              {busy === 'delete' ? 'Deleting…' : 'Delete account'}
            </button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-muted">Every trip, imported preview, analysis, idea and suggested trend will be permanently deleted, and Google access is revoked.</p>
        <Field label="Type DELETE to confirm" className="mt-4">
          <input data-autofocus className={inputClass} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" aria-label="Type DELETE to confirm" />
        </Field>
      </Dialog>
    </>
  );
}
