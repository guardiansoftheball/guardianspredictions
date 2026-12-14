import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../helpers/AuthContent';
import { useToast } from '../../../hooks/useToast';
import { useConfirm } from '../../ui/ConfirmDialog';
import {
  fetchCommentModerationQueue,
  fetchCommentMutes,
  moderateComment,
  setCommentMute,
} from '../../../api/commentsApi';

const STATUS_FILTERS = [
  { value: '', key: 'all' },
  { value: 'reported', key: 'reported' },
  { value: 'hidden', key: 'hidden' },
  { value: 'muted', key: 'muted' },
];

const MUTE_OPTIONS = [1, 7, 30];

const Icon = ({ d, size = 15, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    {[].concat(d).map((path) => <path key={path} d={path} />)}
  </svg>
);

const ICONS = {
  check: 'M20 6L9 17l-5-5',
  eyeOff: ['M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94', 'M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19', 'M1 1l22 22', 'M14.12 14.12a3 3 0 1 1-4.24-4.24'],
  trash: ['M3 6h18', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2', 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6'],
  flag: 'M4 21V4m0 0h11l-1.5 4L15 12H4',
  mute: ['M11 5L6 9H2v6h4l5 4V5z', 'M23 9l-6 6', 'M17 9l6 6'],
  refresh: ['M23 4v6h-6', 'M20.49 15a9 9 0 1 1-2.12-9.36L23 10'],
  alert: ['M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z', 'M12 9v4', 'M12 17h.01'],
  inbox: ['M22 12h-6l-2 3h-4l-2-3H2', 'M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z'],
};

// Empty-state icon for each tab.
const EMPTY_ICONS = { all: ICONS.inbox, reported: ICONS.flag, hidden: ICONS.eyeOff, muted: ICONS.mute };

const actionClass = 'inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-[12px] font-semibold text-white/80 transition-colors hover:bg-white/[0.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-40';
const chipClass = 'inline-flex h-8 min-w-[40px] items-center justify-center rounded-lg border border-white/10 px-2 text-[12px] font-semibold tabular-nums text-white/70 transition-colors hover:bg-white/[0.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-40';

// Groups the raw reports by reason: [{ reason, count, users }].
const groupReports = (reports = []) => {
  const byReason = new Map();
  reports.forEach((report) => {
    const entry = byReason.get(report.reason) || { reason: report.reason, count: 0, users: [] };
    entry.count += 1;
    entry.users.push(report.username);
    byReason.set(report.reason, entry);
  });
  return [...byReason.values()].sort((a, b) => b.count - a.count);
};

const formatDate = (value, locale) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

const CommentModeration = () => {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const [confirm, confirmDialog] = useConfirm();
  const { token } = useAuth();
  const [status, setStatus] = useState('');
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [pendingId, setPendingId] = useState(null);
  const activeFilter = STATUS_FILTERS.find((f) => f.value === status)?.key || 'all';

  const load = useCallback(async () => {
    if (!token) return;
    setError('');
    setIsLoading(true);
    try {
      const result = status === 'muted'
        ? await fetchCommentMutes({ token })
        : await fetchCommentModerationQueue({ token, status });
      setItems(Array.isArray(result) ? result : []);
    } catch {
      setError(t('moderation.loadError'));
      setItems([]);
    } finally {
      setIsLoading(false);
    }
  }, [status, token, t]);

  useEffect(() => { load(); }, [load]);

  const runAction = async (item, action) => {
    if (action === 'delete' && !(await confirm({
      title: t('moderation.deleteTitle'),
      body: t('moderation.deleteConfirm'),
      confirmLabel: t('moderation.delete'),
      destructive: true,
    }))) return;
    setPendingId(item.id);
    try {
      await moderateComment({ commentId: item.id, token, action });
      setItems((current) => current.filter((row) => row.id !== item.id));
      toast.success(t(`moderation.done.${action}`));
    } catch {
      toast.error(t('moderation.actionError'));
    } finally {
      setPendingId(null);
    }
  };

  // days === 'perma' mutes with no end date; 0 lifts the mute.
  const mute = async (item, days) => {
    const permanent = days === 'perma';
    if (permanent && !(await confirm({
      title: t('moderation.permaTitle'),
      body: t('moderation.permaConfirm', { username: item.username }),
      confirmLabel: t('moderation.permaAction'),
      destructive: true,
    }))) return;
    const pendingKey = item.id ?? item.username;
    setPendingId(pendingKey);
    try {
      await setCommentMute({ username: item.username, token, days: permanent ? 0 : days, permanent });
      const muted = permanent || days > 0;
      if (status === 'muted') {
        setItems((current) => current.filter((row) => row.username !== item.username));
      } else {
        setItems((current) => current.map((row) => (
          row.username === item.username ? { ...row, authorMuted: muted } : row
        )));
      }
      toast.success(permanent
        ? t('moderation.mutedPerma', { username: item.username })
        : days > 0
          ? t('moderation.mutedFor', { username: item.username, count: days })
          : t('moderation.unmuted', { username: item.username }));
    } catch {
      toast.error(t('moderation.actionError'));
    } finally {
      setPendingId(null);
    }
  };

  return (
    <div className="grid gap-5">
      {confirmDialog}
      {/* Filters */}
      <div className="flex items-center gap-3">
        <div role="tablist" className="inline-flex rounded-xl border border-white/10 bg-white/[0.03] p-1">
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter.key}
              type="button"
              role="tab"
              aria-selected={status === filter.value}
              onClick={() => setStatus(filter.value)}
              className={`rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${status === filter.value ? 'bg-white text-[#0e121d]' : 'text-white/60 hover:text-white'}`}
            >
              {t(`moderation.filters.${filter.key}`)}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={load}
          disabled={isLoading}
          aria-label={t('moderation.refresh')}
          title={t('moderation.refresh')}
          className="ml-auto flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-white/60 transition-colors hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
        >
          <Icon d={ICONS.refresh} className={isLoading ? 'animate-spin' : ''} />
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/80">
          <Icon d={ICONS.alert} size={16} className="shrink-0" />
          {error}
        </div>
      )}

      {isLoading && items.length === 0 ? (
        <div className="grid gap-3" aria-busy="true">
          {[0, 1].map((n) => <div key={n} className="h-36 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03]" />)}
        </div>
      ) : items.length === 0 && !error ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.02] px-6 py-14 text-center">
          <Icon d={EMPTY_ICONS[activeFilter] || ICONS.inbox} size={28} className="text-white/40" />
          <p className="text-[15px] font-semibold text-white">{t(`moderation.empty.${activeFilter}.title`)}</p>
          <p className="text-sm text-white/45">{t(`moderation.empty.${activeFilter}.body`)}</p>
        </div>
      ) : status === 'muted' ? (
        <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03]">
          {items.map((row) => (
            <li key={row.username} className="flex flex-wrap items-center gap-3 px-5 py-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-[13px] font-bold uppercase text-white/80">
                {row.username?.[0] || '?'}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`/users/${row.username}`} className="text-[14px] font-semibold text-white hover:underline">@{row.username}</Link>
                  <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${row.permanent ? 'border-white/20 bg-white/[0.08] text-white' : 'border-white/10 text-white/60'}`}>
                    <Icon d={ICONS.mute} size={11} />
                    {row.permanent ? t('moderation.permanent') : t('moderation.until', { date: formatDate(row.mutedUntil, i18n.language) })}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[12px] text-white/45">
                  {t('moderation.mutedBy', { username: row.mutedBy, date: formatDate(row.mutedAt, i18n.language) })}
                  {row.reason ? ` · ${row.reason}` : ''}
                </p>
              </div>
              <button type="button" disabled={pendingId === row.username} onClick={() => mute(row, 0)} className={actionClass}>
                {t('moderation.unmute')}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="grid gap-3">
          {items.map((item) => {
            const busy = pendingId === item.id;
            const hidden = item.status === 'hidden';
            return (
              <li key={item.id} className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5">
                {/* Author + market */}
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-[13px] font-bold uppercase text-white/80">
                    {item.username?.[0] || '?'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Link to={`/users/${item.username}`} className="text-[14px] font-semibold text-white hover:underline">@{item.username}</Link>
                      {item.authorMuted && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/10 px-2 py-0.5 text-[11px] text-white/60">
                          <Icon d={ICONS.mute} size={11} /> {t('moderation.muted')}
                        </span>
                      )}
                      <span className="text-[12px] text-white/35">· {formatDate(item.createdAt, i18n.language)}</span>
                    </div>
                    <Link to={`/markets/${item.marketId}`} className="mt-0.5 block truncate text-[12px] text-white/45 hover:text-white/80">
                      {item.marketTitle || `#${item.marketId}`}
                    </Link>
                  </div>
                  <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${hidden ? 'border-white/20 bg-white/[0.08] text-white' : 'border-white/10 text-white/55'}`}>
                    {hidden && <Icon d={ICONS.eyeOff} size={11} />}
                    {t(hidden ? 'moderation.statusHidden' : 'moderation.statusVisible')}
                  </span>
                </div>

                {/* Body */}
                <p className="mt-4 whitespace-pre-wrap break-words rounded-xl bg-black/20 px-4 py-3 text-[14px] leading-relaxed text-white/90">{item.body}</p>

                {/* Reports */}
                {item.reports?.length > 0 && (
                  <div className="mt-3">
                    <p className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold text-white/55">
                      <Icon d={ICONS.flag} size={12} />
                      {t('moderation.reportCount', { count: item.reportCount })}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {groupReports(item.reports).map((group) => (
                        <span
                          key={group.reason}
                          title={group.users.map((u) => `@${u}`).join(', ')}
                          className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[12px] text-white/75"
                        >
                          {t(`activity.reportReasons.${group.reason}`, group.reason)}
                          {group.count > 1 && <span className="tabular-nums text-white/45">×{group.count}</span>}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Actions */}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-4">
                  <button type="button" disabled={busy} onClick={() => runAction(item, 'restore')} className={actionClass}>
                    <Icon d={ICONS.check} size={13} /> {t('moderation.keep')}
                  </button>
                  {!hidden && (
                    <button type="button" disabled={busy} onClick={() => runAction(item, 'hide')} className={actionClass}>
                      <Icon d={ICONS.eyeOff} size={13} /> {t('moderation.hide')}
                    </button>
                  )}
                  <button type="button" disabled={busy} onClick={() => runAction(item, 'delete')} className={`${actionClass} hover:border-[#fb8b96]/40 hover:text-[#fb8b96]`}>
                    <Icon d={ICONS.trash} size={13} /> {t('moderation.delete')}
                  </button>

                  <div className="ml-auto flex items-center gap-1.5">
                    <span className="mr-1 flex items-center gap-1 text-[12px] text-white/40">
                      <Icon d={ICONS.mute} size={12} /> {t('moderation.muteLabel')}
                    </span>
                    {item.authorMuted ? (
                      <button type="button" disabled={busy} onClick={() => mute(item, 0)} className={chipClass}>
                        {t('moderation.unmute')}
                      </button>
                    ) : (
                      <>
                        {MUTE_OPTIONS.map((days) => (
                          <button key={days} type="button" disabled={busy} onClick={() => mute(item, days)} className={chipClass} aria-label={t('moderation.muteDays', { count: days })}>
                            {t('moderation.daysShort', { count: days })}
                          </button>
                        ))}
                        <button type="button" disabled={busy} onClick={() => mute(item, 'perma')} className={`${chipClass} hover:border-[#fb8b96]/40 hover:text-[#fb8b96]`} aria-label={t('moderation.permaLabel')}>
                          {t('moderation.perma')}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default CommentModeration;
