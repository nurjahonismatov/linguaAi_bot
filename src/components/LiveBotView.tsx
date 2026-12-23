import { useState, useEffect, useCallback } from 'react';
import { Send, Power, Ban, CheckCircle2, AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { api } from '../api.ts';
import type { AdminUser, TelegramStatus } from '../types.ts';

export function LiveBotView() {
  const [status, setStatus] = useState<TelegramStatus | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [broadcastText, setBroadcastText] = useState('');
  const [broadcasting, setBroadcasting] = useState(false);
  const [dailyLimit, setDailyLimit] = useState('200');
  const [maxFileMb, setMaxFileMb] = useState('15');

  const refresh = useCallback(async () => {
    try {
      const [st, us] = await Promise.all([api.getTelegramStatus(), api.getAdminUsers(userSearch)]);
      setStatus(st);
      setUsers(us.users);
      setDailyLimit(String(st.stats.adminSettings.dailyLimitPerUser));
      setMaxFileMb(String(st.stats.adminSettings.maxFileSizeMb));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bot status.');
    }
  }, [userSearch]);

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => void refresh(), 5000);
    return () => window.clearInterval(id);
  }, [refresh]);

  async function handleConnect(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!tokenInput.trim()) {
      setError('Paste your Telegram bot token from @BotFather.');
      return;
    }
    setConnecting(true);
    try {
      const res = await api.connectTelegram(tokenInput.trim());
      setStatus(res.status);
      setTokenInput('');
      setNotice(`Connected live as @${res.status.bot?.username}. Send any text, voice note, photo, or document in Telegram to test.`);
      void refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect Telegram bot.');
    } finally {
      setConnecting(false);
    }
  }

  async function handleDisconnect() {
    setError(null);
    setNotice(null);
    await api.disconnectTelegram();
    setNotice('Telegram bot disconnected.');
    void refresh();
  }

  async function handleToggleBlock(u: AdminUser) {
    await api.setUserBlocked(u.id, !u.isBlocked);
    void refresh();
  }

  async function handleSaveLimits(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await api.updateAdminSettings({
        dailyLimitPerUser: Number(dailyLimit),
        maxFileSizeMb: Number(maxFileMb),
      });
      setNotice('Usage limits updated.');
      void refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save limits.');
    }
  }

  async function handleBroadcast(e: React.FormEvent) {
    e.preventDefault();
    if (!broadcastText.trim()) return;
    setBroadcasting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.broadcast(broadcastText.trim());
      setBroadcastText('');
      setNotice(`Broadcast delivered to ${res.sent}/${res.total} Telegram users.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Broadcast failed.');
    } finally {
      setBroadcasting(false);
    }
  }

  const stats = status?.stats;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">Live Telegram Bot & Admin Panel</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Connect your @BotFather token to run POLYGLOT live directly from this server with automatic 35-language detection.
          </p>
        </div>
        <button
          onClick={() => void refresh()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0D1729] px-3 py-1.5 text-xs text-slate-300 hover:bg-[#162642] transition-colors self-start"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-400/25 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2.5 rounded-lg border border-[#14B8A6]/35 bg-[#14B8A6]/10 px-4 py-3 text-xs text-[#2DD4BF]">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {/* Connection card */}
      <section className="rounded-xl border border-white/[0.08] bg-[#0D1729] p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span
                className={`h-2 w-2 rounded-full ${status?.connected ? 'bg-[#2DD4BF]' : 'bg-slate-500'}`}
                aria-hidden="true"
              />
              <h3 className="text-sm font-semibold text-white">
                {status?.connected && status.bot
                  ? `Connected live as @${status.bot.username}`
                  : 'Telegram bot disconnected'}
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {status?.connected && status.connectedAt
                ? `Active long-polling since ${new Date(status.connectedAt).toLocaleString()} · Token stays strictly in server memory.`
                : 'Paste your BotFather token below (or configure TELEGRAM_BOT_TOKEN in server environment variables).'}
            </p>
            {status?.lastError && (
              <p className="mt-1.5 text-xs text-red-300">Last polling notice: {status.lastError}</p>
            )}
          </div>

          {status?.connected && (
            <button
              onClick={() => void handleDisconnect()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/30 bg-red-500/10 px-4 py-2 text-xs font-medium text-red-200 hover:bg-red-500/20 transition-colors whitespace-nowrap self-start md:self-center"
            >
              <Power className="h-3.5 w-3.5" />
              Disconnect
            </button>
          )}
        </div>

        {!status?.connected && (
          <form onSubmit={(e) => void handleConnect(e)} className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input
              type="password"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="1234567890:AAH... (from @BotFather)"
              autoComplete="off"
              className="flex-1 rounded-lg border border-white/10 bg-[#08101E] px-3.5 py-2.5 font-mono text-sm text-white placeholder-slate-500 focus:border-[#14B8A6] focus:outline-none"
            />
            <button
              type="submit"
              disabled={connecting}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#14B8A6] px-5 py-2.5 text-sm font-semibold text-[#041219] hover:bg-[#2DD4BF] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {connecting && <Loader2 className="h-4 w-4 animate-spin" />}
              Connect live bot
            </button>
          </form>
        )}
      </section>

      {/* Real statistics strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total users', value: stats?.totalUsers ?? 0, sub: `${stats?.telegramUsers ?? 0} on Telegram` },
          { label: 'Active today', value: stats?.dailyUsers ?? 0, sub: `${stats?.activeUsers ?? 0} unblocked` },
          { label: 'Total translations', value: stats?.totalTranslations ?? 0, sub: `${stats?.favoritesCount ?? 0} favorites` },
          {
            label: 'Voice · Image · Doc',
            value: (stats?.byType.voice ?? 0) + (stats?.byType.image ?? 0) + (stats?.byType.document ?? 0),
            sub: `${stats?.byType.voice ?? 0}v / ${stats?.byType.image ?? 0}i / ${stats?.byType.document ?? 0}d`,
          },
        ].map((metric) => (
          <div key={metric.label} className="rounded-xl border border-white/[0.08] bg-[#0D1729] px-5 py-4">
            <p className="text-xs text-slate-400">{metric.label}</p>
            <p className="mt-1.5 font-display text-2xl font-semibold text-white tabular-nums">{metric.value}</p>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">{metric.sub}</p>
          </div>
        ))}
      </div>

      {/* Activity + Broadcast/Limits */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-xl border border-white/[0.08] bg-[#0D1729] p-5">
          <h3 className="text-sm font-semibold text-white mb-3">Live Bot Activity</h3>
          <div className="max-h-72 overflow-y-auto divide-y divide-white/[0.06]">
            {!stats || stats.botActivity.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">
                No Telegram bot events yet. Connect your bot and send a message to watch activity live.
              </p>
            ) : (
              stats.botActivity.map((ev) => (
                <div key={ev.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <span className="font-mono text-slate-400">{ev.direction === 'in' ? 'IN ' : ev.direction === 'out' ? 'OUT' : 'SYS'}</span>
                    <span className="mx-1.5 text-slate-600">·</span>
                    <span className="font-medium text-slate-200">{ev.userLabel}</span>
                    <span className="mx-1.5 text-slate-600">·</span>
                    <span className="text-[#2DD4BF]">{ev.type}</span>
                    <p className="mt-0.5 text-slate-400 truncate">{ev.summary}</p>
                  </div>
                  <span className="shrink-0 tabular-nums text-slate-500">
                    {new Date(ev.createdAt).toLocaleTimeString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="space-y-5">
          <form onSubmit={(e) => void handleBroadcast(e)} className="rounded-xl border border-white/[0.08] bg-[#0D1729] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white">Broadcast to Telegram Users</h3>
            <textarea
              value={broadcastText}
              onChange={(e) => setBroadcastText(e.target.value)}
              rows={2}
              placeholder="Write an announcement for all unblocked Telegram users..."
              className="w-full rounded-lg border border-white/10 bg-[#08101E] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-[#14B8A6] focus:outline-none resize-none"
            />
            <button
              type="submit"
              disabled={broadcasting || !status?.connected}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-4 py-2 text-xs font-semibold text-[#041219] hover:bg-[#2DD4BF] disabled:opacity-40 transition-colors"
            >
              <Send className="h-3.5 w-3.5" />
              {broadcasting ? 'Sending...' : 'Send broadcast'}
            </button>
          </form>

          <form onSubmit={(e) => void handleSaveLimits(e)} className="rounded-xl border border-white/[0.08] bg-[#0D1729] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white">Usage Limits</h3>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-slate-400">
                Daily limit / user
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={dailyLimit}
                  onChange={(e) => setDailyLimit(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#08101E] px-3 py-2 font-mono text-sm text-white tabular-nums focus:border-[#14B8A6] focus:outline-none"
                />
              </label>
              <label className="text-xs text-slate-400">
                Max file size (MB)
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={maxFileMb}
                  onChange={(e) => setMaxFileMb(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#08101E] px-3 py-2 font-mono text-sm text-white tabular-nums focus:border-[#14B8A6] focus:outline-none"
                />
              </label>
            </div>
            <button
              type="submit"
              className="rounded-lg border border-white/10 bg-[#111E35] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#162642] transition-colors"
            >
              Save limits
            </button>
          </form>
        </section>
      </div>

      {/* Users table */}
      <section className="rounded-xl border border-white/[0.08] bg-[#0D1729] overflow-hidden">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-white/[0.08] px-5 py-3.5">
          <h3 className="text-sm font-semibold text-white">Registered Users</h3>
          <input
            type="text"
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            placeholder="Search username or ID..."
            className="w-full sm:w-64 rounded-lg border border-white/10 bg-[#08101E] px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-[#14B8A6] focus:outline-none"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.06] text-slate-400">
                <th className="px-5 py-2.5">User</th>
                <th className="px-5 py-2.5">Telegram ID</th>
                <th className="px-5 py-2.5">Target Lang</th>
                <th className="px-5 py-2.5 text-right">Translations</th>
                <th className="px-5 py-2.5">Status</th>
                <th className="px-5 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-white/[0.02]">
                  <td className="px-5 py-3 text-white font-medium">
                    {u.firstName} <span className="text-slate-400 font-normal">@{u.username}</span>
                  </td>
                  <td className="px-5 py-3 font-mono text-slate-300 tabular-nums">{u.telegramId ?? 'Web Studio'}</td>
                  <td className="px-5 py-3 font-mono text-slate-300 uppercase">{u.settings.targetLang}</td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-200">{u.translationCount}</td>
                  <td className="px-5 py-3">
                    <span className={u.isBlocked ? 'text-red-300' : 'text-[#2DD4BF]'}>
                      {u.isBlocked ? 'Blocked' : 'Active'}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    {u.telegramId !== null ? (
                      <button
                        onClick={() => void handleToggleBlock(u)}
                        className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        {u.isBlocked ? 'Unblock' : 'Block'}
                      </button>
                    ) : (
                      <span className="text-slate-600">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Error logs */}
      {stats && stats.errorLogs.length > 0 && (
        <section className="rounded-xl border border-white/[0.08] bg-[#0D1729] p-5">
          <h3 className="text-sm font-semibold text-white mb-3">Recent Error Logs</h3>
          <div className="space-y-2 max-h-48 overflow-y-auto font-mono text-xs">
            {stats.errorLogs.map((log) => (
              <div key={log.id} className="text-slate-400">
                <span className="text-slate-500 tabular-nums">{new Date(log.createdAt).toLocaleTimeString()}</span>
                <span className="mx-2 text-red-400">{log.source}</span>
                <span className="text-slate-300">{log.message}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
