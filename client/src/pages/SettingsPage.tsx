import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Cpu, Database, Link2, ShieldAlert } from 'lucide-react';
import { useAuth } from '../components/Auth';
import { Button, Card, ErrorNote, PageHeader, Pill, ProgressBar, Spinner, inputClass } from '../components/ui';
import { api, googleAuthUrl } from '../lib/api';
import { label } from '../lib/format';
import { useLoad } from '../lib/hooks';

export function SettingsPage() {
  const { me, refresh } = useAuth();
  const navigate = useNavigate();
  const { data, error, loading, reload } = useLoad(() => api.settings(), []);
  const [budget, setBudget] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  if (loading && !data) return <Spinner />;
  if (error || !data) return <ErrorNote message={error ?? 'Failed to load'} onRetry={() => reload()} />;

  async function disconnect() {
    if (!window.confirm('Disconnect Google? I’ll revoke TripTale’s access at Google and delete the stored tokens. Imported media stays until you delete it.')) return;
    setBusy('google');
    await api.disconnectGoogle();
    await Promise.all([reload(true), refresh()]);
    setBusy(null);
  }
  async function saveBudget() {
    setBusy('budget');
    await api.setBudget(budget === '' ? null : Number(budget));
    setBudget('');
    await reload(true);
    setBusy(null);
  }
  async function deleteAll() {
    const typed = window.prompt('This permanently deletes your account, every trip, all imported media, analysis and ideas. Type DELETE to confirm.');
    if (typed !== 'DELETE') return;
    setBusy('delete');
    await api.deleteAccount();
    await refresh();
    navigate('/');
  }

  const used = data.usage.last24hTokens;
  const cap = data.usage.dailyBudgetTokens;

  return (
    <>
      <PageHeader eyebrow="Settings" title="Settings" />
      <div className="space-y-6">
        <Card>
          <h2 className="flex items-center gap-2 font-semibold">
            <Link2 className="h-4 w-4 text-lavender-600" /> Connections
          </h2>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 p-4">
            <div>
              <div className="font-medium">Google Photos</div>
              <div className="text-sm text-muted">
                {data.google.connected ? `Connected as ${data.google.email ?? 'your Google account'} · ${label(data.google.status)}` : 'Not connected'}
              </div>
              {data.google.connected && <div className="mt-1 text-xs text-muted">Access: only the photos & videos you pick in the Google Photos Picker.</div>}
            </div>
            {data.google.connected ? (
              <Button variant="secondary" onClick={disconnect} loading={busy === 'google'}>
                Disconnect
              </Button>
            ) : me?.auth.google ? (
              <a href={googleAuthUrl('photos', '/settings')} className="rounded-full bg-charcoal px-4 py-2 text-sm font-semibold text-canvas">
                Connect
              </a>
            ) : (
              <Pill>Not configured on server</Pill>
            )}
          </div>
          <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            {data.trendSources.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-2xl border border-stone-200 p-3">
                <span>{s.label}</span>
                <Pill tone={s.available ? 'green' : 'stone'}>{s.available ? 'Configured' : 'Not configured'}</Pill>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="flex items-center gap-2 font-semibold">
            <Cpu className="h-4 w-4 text-lavender-600" /> AI usage & budget
          </h2>
          <p className="mt-1 text-sm text-muted">
            {data.ai.isMock ? 'Running the offline mock provider (no API key) — results are placeholders.' : `Using ${data.ai.provider} · ${data.ai.model} · embeddings ${data.ai.embeddingModel}.`} Each item is analyzed once and cached.
          </p>
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-xs text-muted">
              <span>Tokens used in the last 24h</span>
              <span>
                {used.toLocaleString()} / {cap > 0 ? cap.toLocaleString() : 'unlimited'}
              </span>
            </div>
            <ProgressBar value={used} max={cap > 0 ? cap : Math.max(used, 1)} tone="peach" />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <input type="number" min={0} className={`${inputClass} w-48`} placeholder="Daily token budget" value={budget} onChange={(e) => setBudget(e.target.value)} />
            <Button variant="secondary" onClick={saveBudget} loading={busy === 'budget'}>
              {budget === '' ? 'Reset to default' : 'Save budget'}
            </Button>
          </div>
          {data.usage.last30Days.length > 0 && (
            <table className="mt-4 w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="py-1 font-medium">Operation (30 days)</th>
                  <th className="py-1 text-right font-medium">Calls</th>
                  <th className="py-1 text-right font-medium">Tokens</th>
                </tr>
              </thead>
              <tbody>
                {data.usage.last30Days.map((u) => (
                  <tr key={u.operation} className="border-t border-stone-100">
                    <td className="py-1.5">{label(u.operation)}</td>
                    <td className="py-1.5 text-right">{u.calls.toLocaleString()}</td>
                    <td className="py-1.5 text-right font-mono">{u.tokens.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-3 text-xs text-muted">
            Limits: up to {data.limits.maxAnalyzedItemsPerTrip.toLocaleString()} analyzed items per trip; videos are analyzed up to {Math.round(data.limits.videoMaxAnalysisSec / 60)} minutes each.
          </p>
        </Card>

        <Card>
          <h2 className="flex items-center gap-2 font-semibold">
            <Database className="h-4 w-4 text-lavender-600" /> Your data
          </h2>
          <p className="mt-1 text-sm text-muted">
            I keep only thumbnails and low-resolution previews of your media (storage: {data.storage.driver}) so you can preview suggested clips. Originals are discarded after processing. Deleting a trip removes everything in it.
          </p>
          <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4">
            <div className="flex items-center gap-2 font-medium text-red-800">
              <ShieldAlert className="h-4 w-4" /> Delete my account and all data
            </div>
            <p className="mt-1 text-sm text-red-800/80">Revokes Google access and permanently deletes every trip, preview, analysis, idea and trend you added.</p>
            <Button variant="danger" className="mt-3" onClick={deleteAll} loading={busy === 'delete'}>
              Delete everything
            </Button>
          </div>
        </Card>
      </div>
    </>
  );
}
