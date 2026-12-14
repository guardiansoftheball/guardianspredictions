import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../../helpers/AuthContent';
import { COLOR } from '../../../../styles/darkTokens';
import { useConfirm } from '../../../ui/ConfirmDialog';
import {
    REPORT_REASONS,
    deleteComment,
    fetchMarketComments,
    postMarketComment,
    reportComment,
    toggleCommentLike,
} from '../../../../api/commentsApi';
import { Avatar, UserLink, EmptyState, OutcomePill, SkeletonRows, HAIRLINE, formatRelative, useOutcomeLabels } from './activityKit';
import { useLiveMarketPositions } from './useLiveMarketPositions';
import EmojiPickerButton from './EmojiPickerButton';

const MAX_LEN = 500;
const PAGE_SIZE = 50;

// Maps backend validation codes (details.code) to translated messages.
const errorMessage = (err, t) => {
    const code = err?.details?.code;
    if (code) {
        const key = `activity.commentErrors.${code}`;
        const translated = t(key);
        if (translated !== key) return translated;
    }
    return t('activity.commentErrors.GENERIC');
};

function HeartIcon({ filled }) {
    return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z" />
        </svg>
    );
}

function DotsIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" />
        </svg>
    );
}

function Composer({ me, onSubmit, locale, t }) {
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const ref = useRef(null);
    const trimmed = text.trim();

    const grow = (el) => {
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
    };

    // Inserts at the caret (or replaces the selection) and keeps focus there.
    const insertEmoji = (emoji) => {
        const el = ref.current;
        const start = el ? el.selectionStart : text.length;
        const end = el ? el.selectionEnd : text.length;
        const next = text.slice(0, start) + emoji + text.slice(end);
        if (next.length > MAX_LEN) return;
        setText(next);
        setError('');
        requestAnimationFrame(() => {
            if (!el) return;
            el.focus();
            el.setSelectionRange(start + emoji.length, start + emoji.length);
            grow(el);
        });
    };

    const submit = async () => {
        if (!trimmed || busy) return;
        setBusy(true);
        setError('');
        try {
            await onSubmit(trimmed);
            setText('');
            if (ref.current) ref.current.style.height = 'auto';
        } catch (err) {
            setError(errorMessage(err, t));
        } finally {
            setBusy(false);
        }
    };

    if (!me) {
        return (
            <div className="rounded-2xl border border-dashed border-white/10 px-4 py-4 text-center text-[13px] text-[#8ca0b6]">
                {t('activity.commentLoginPrompt')}
            </div>
        );
    }

    return (
        <div>
            <form
                onSubmit={(e) => { e.preventDefault(); submit(); }}
                className="flex gap-3 rounded-2xl border border-white/[0.09] bg-white/[0.03] p-3 transition-colors focus-within:border-white/25 focus-within:bg-white/[0.05]"
            >
                <Avatar name={me} />
                <div className="min-w-0 flex-1">
                    <label htmlFor="comment-input" className="sr-only">{t('activity.commentLabel')}</label>
                    <textarea
                        id="comment-input"
                        ref={ref}
                        rows={1}
                        value={text}
                        maxLength={MAX_LEN}
                        onChange={(e) => { setText(e.target.value); setError(''); grow(e.target); }}
                        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit(); }}
                        placeholder={t('activity.commentPlaceholder')}
                        aria-invalid={Boolean(error)}
                        aria-describedby={error ? 'comment-error' : undefined}
                        className="block w-full resize-none bg-transparent pt-1.5 text-[14px] leading-relaxed text-[#eaf0f7] placeholder:text-[#8ca0b6] focus:outline-none"
                    />
                    <div className="mt-2 flex items-center justify-end gap-2" style={{ minHeight: 36 }}>
                        {text.length > MAX_LEN * 0.8 && (
                            <span className="mr-1 text-[11px] text-[#8ca0b6]" aria-live="polite">{text.length}/{MAX_LEN}</span>
                        )}
                        <EmojiPickerButton onSelect={insertEmoji} locale={locale} t={t} />
                        <button
                            type="submit"
                            disabled={!trimmed || busy}
                            className="h-9 rounded-full bg-white px-4 text-[13px] font-bold text-[#0e121d] transition-all hover:bg-white/90 active:scale-[0.97] disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60"
                        >
                            {t('activity.publish')}
                        </button>
                    </div>
                </div>
            </form>
            {error && (
                <p id="comment-error" role="alert" className="mt-2 px-1 text-[12px] font-semibold" style={{ color: COLOR.noText }}>
                    {error}
                </p>
            )}
        </div>
    );
}

function CommunityRules({ t }) {
    const rules = t('communityRules.rules', { returnObjects: true });
    return (
        <details className="group mt-2 px-1 text-[12px] text-[#6b7f95]">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-semibold text-[#8ca0b6] hover:text-white [&::-webkit-details-marker]:hidden">
                {t('activity.commentRulesLink')}
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="transition-transform group-open:rotate-180">
                    <path d="M6 9l6 6 6-6" />
                </svg>
            </summary>
            <ul className="mt-2 list-disc space-y-1 pl-4 leading-relaxed">
                {Array.isArray(rules) && rules.map((rule) => <li key={rule}>{rule}</li>)}
            </ul>
        </details>
    );
}

function ReportPanel({ onSubmit, onCancel, t }) {
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const submit = async () => {
        if (!reason || busy) return;
        setBusy(true);
        setError('');
        try {
            await onSubmit(reason);
        } catch (err) {
            setError(errorMessage(err, t));
            setBusy(false);
        }
    };

    return (
        <div className="mt-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <p className="text-[12px] font-semibold text-[#c9d6e3]">{t('activity.reportTitle')}</p>
            <div role="radiogroup" aria-label={t('activity.reportTitle')} className="mt-2 flex flex-wrap gap-1.5">
                {REPORT_REASONS.map((key) => (
                    <button
                        key={key}
                        type="button"
                        role="radio"
                        aria-checked={reason === key}
                        onClick={() => setReason(key)}
                        className={`rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors ${reason === key ? 'bg-white text-[#0e121d]' : 'bg-white/[0.06] text-[#c9d6e3] hover:bg-white/10'}`}
                    >
                        {t(`activity.reportReasons.${key}`)}
                    </button>
                ))}
            </div>
            {error && <p role="alert" className="mt-2 text-[12px] font-semibold" style={{ color: COLOR.noText }}>{error}</p>}
            <div className="mt-3 flex justify-end gap-2">
                <button type="button" onClick={onCancel} className="h-8 rounded-full px-3 text-[12px] font-semibold text-[#8ca0b6] hover:text-white">
                    {t('activity.cancel')}
                </button>
                <button
                    type="button"
                    onClick={submit}
                    disabled={!reason || busy}
                    className="h-8 rounded-full bg-white px-3 text-[12px] font-bold text-[#0e121d] disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/35"
                >
                    {t('activity.reportSend')}
                </button>
            </div>
        </div>
    );
}

function CommentItem({ comment, index, me, isAdmin, position, labels, locale, onLike, onDelete, onReport, t }) {
    const [menuOpen, setMenuOpen] = useState(false);
    const [reporting, setReporting] = useState(false);
    const [notice, setNotice] = useState('');
    const menuRef = useRef(null);
    const [confirm, confirmDialog] = useConfirm();
    const created = new Date(comment.createdAt);
    const isMine = comment.username === me;
    const canDelete = isMine || isAdmin;
    const canReport = Boolean(me) && !isMine && !comment.reportedByMe;

    useEffect(() => {
        if (!menuOpen) return undefined;
        const close = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false); };
        const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false); };
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', close);
            document.removeEventListener('keydown', onKey);
        };
    }, [menuOpen]);

    const remove = async () => {
        setMenuOpen(false);
        const ok = await confirm({
            title: t('activity.deleteTitle'),
            body: t('activity.deleteConfirm'),
            confirmLabel: t('activity.delete'),
            destructive: true,
        });
        if (!ok) return;
        try {
            await onDelete(comment.id);
        } catch (err) {
            setNotice(errorMessage(err, t));
        }
    };

    const like = async () => {
        if (!me) { setNotice(t('activity.commentLoginPrompt')); return; }
        try {
            await onLike(comment.id);
        } catch (err) {
            setNotice(errorMessage(err, t));
        }
    };

    return (
        <li className="flex gap-3 py-4" style={{ borderTop: index ? `1px solid ${HAIRLINE}` : 'none' }}>
            <Avatar name={comment.username} />
            <div className="min-w-0 flex-1">
                <div className="flex items-start gap-2">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                        <UserLink username={comment.username} isYou={isMine} youLabel={t('activity.you')} />
                        {position && <OutcomePill outcome={position} labels={labels} />}
                        <time className="text-[12px] text-[#6b7f95]" dateTime={created.toISOString()} title={created.toLocaleString(locale)}>
                            {formatRelative(created, locale)}
                        </time>
                    </div>
                    {(canDelete || canReport) && (
                        <div ref={menuRef} className="relative shrink-0">
                            <button
                                type="button"
                                onClick={() => setMenuOpen((open) => !open)}
                                aria-label={t('activity.commentOptions')}
                                aria-haspopup="menu"
                                aria-expanded={menuOpen}
                                className="-mr-1 flex h-8 w-8 items-center justify-center rounded-full text-[#6b7f95] transition-colors hover:bg-white/[0.06] hover:text-white"
                            >
                                <DotsIcon />
                            </button>
                            {menuOpen && (
                                <div role="menu" className="absolute right-0 top-9 z-20 min-w-[150px] overflow-hidden rounded-xl border border-white/10 bg-[#161b27] py-1 shadow-xl">
                                    {canReport && (
                                        <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); setReporting(true); }} className="block w-full px-4 py-2 text-left text-[13px] text-[#c9d6e3] hover:bg-white/[0.06]">
                                            {t('activity.report')}
                                        </button>
                                    )}
                                    {canDelete && (
                                        <button type="button" role="menuitem" onClick={remove} className="block w-full px-4 py-2 text-left text-[13px] hover:bg-white/[0.06]" style={{ color: COLOR.noText }}>
                                            {t('activity.delete')}
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>
                <p className="mt-1.5 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-[#c9d6e3]">
                    {comment.body}
                </p>
                <button
                    type="button"
                    onClick={like}
                    aria-pressed={comment.likedByMe}
                    aria-label={t('activity.like')}
                    className="-ml-2 mt-1 inline-flex h-8 items-center gap-1.5 rounded-full px-2 text-[12px] font-semibold transition-colors hover:bg-white/[0.06]"
                    style={{ color: comment.likedByMe ? COLOR.noText : '#8ca0b6' }}
                >
                    <HeartIcon filled={comment.likedByMe} />
                    <span style={{ fontVariantNumeric: 'tabular-nums' }}>{comment.likes}</span>
                </button>
                {reporting && (
                    <ReportPanel
                        t={t}
                        onCancel={() => setReporting(false)}
                        onSubmit={async (reason) => {
                            await onReport(comment.id, reason);
                            setReporting(false);
                            setNotice(t('activity.reportThanks'));
                        }}
                    />
                )}
                {notice && <p role="status" className="mt-1 text-[12px] text-[#8ca0b6]">{notice}</p>}
            </div>
            {confirmDialog}
        </li>
    );
}

const DarkCommentsActivity = ({ marketId, market, refreshTrigger, liveTick }) => {
    const { t, i18n } = useTranslation();
    const locale = i18n.language || 'en';
    const { username: me, token, usertype } = useAuth();
    const isAdmin = usertype === 'ADMIN';
    const labels = useOutcomeLabels(market);
    const { positions } = useLiveMarketPositions(marketId, token, refreshTrigger, liveTick);
    const [sort, setSort] = useState('recent');
    const [comments, setComments] = useState([]);
    const [total, setTotal] = useState(0);
    const [status, setStatus] = useState('loading');
    const [loadingMore, setLoadingMore] = useState(false);

    const positionByUser = useMemo(() => {
        const map = {};
        positions.forEach((p) => {
            const yes = Number(p.yesSharesOwned) || 0;
            const no = Number(p.noSharesOwned) || 0;
            if (yes > no) map[p.username] = 'YES';
            else if (no > yes) map[p.username] = 'NO';
        });
        return map;
    }, [positions]);

    const load = useCallback(async ({ silent = false } = {}) => {
        if (!marketId) return;
        if (!silent) setStatus('loading');
        try {
            const result = await fetchMarketComments({ marketId, token, sort, limit: PAGE_SIZE });
            setComments(result?.comments || []);
            setTotal(result?.total || 0);
            setStatus('ready');
        } catch {
            if (!silent) setStatus('error');
        }
    }, [marketId, token, sort]);

    useEffect(() => { load(); }, [load]);

    const firstTick = useRef(true);
    useEffect(() => {
        if (firstTick.current) { firstTick.current = false; return; }
        load({ silent: true });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [liveTick]);

    const loadMore = async () => {
        setLoadingMore(true);
        try {
            const result = await fetchMarketComments({ marketId, token, sort, limit: PAGE_SIZE, offset: comments.length });
            setComments((prev) => [...prev, ...(result?.comments || []).filter((c) => !prev.some((p) => p.id === c.id))]);
            setTotal(result?.total || 0);
        } finally {
            setLoadingMore(false);
        }
    };

    const addComment = async (body) => {
        const created = await postMarketComment({ marketId, token, body });
        if (sort === 'recent') {
            setComments((prev) => [created, ...prev]);
            setTotal((n) => n + 1);
        } else {
            setSort('recent');
        }
    };

    const likeComment = async (id) => {
        const result = await toggleCommentLike({ commentId: id, token });
        setComments((prev) => prev.map((c) => (c.id === id ? { ...c, likedByMe: result.liked, likes: result.likes } : c)));
    };

    const removeComment = async (id) => {
        await deleteComment({ commentId: id, token });
        setComments((prev) => prev.filter((c) => c.id !== id));
        setTotal((n) => Math.max(0, n - 1));
    };

    const flagComment = async (id, reason) => {
        const result = await reportComment({ commentId: id, token, reason });
        setComments((prev) => (result?.hidden
            ? prev.filter((c) => c.id !== id)
            : prev.map((c) => (c.id === id ? { ...c, reportedByMe: true } : c))));
        if (result?.hidden) setTotal((n) => Math.max(0, n - 1));
    };

    const sortBtn = (key) =>
        `rounded-full px-3 py-1.5 text-[12px] font-bold transition-colors ${sort === key ? 'bg-white/10 text-white' : 'text-[#8ca0b6] hover:text-white'}`;

    let list;
    if (status === 'loading') {
        list = <div className="mt-4"><SkeletonRows count={3} /></div>;
    } else if (status === 'error') {
        list = <EmptyState title={t('activity.loadError')} hint={t('activity.loadErrorHint')} />;
    } else if (comments.length === 0) {
        list = <EmptyState title={t('activity.noComments')} hint={t('activity.noCommentsHint')} />;
    } else {
        list = (
            <>
                <div className="mt-5 flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-[#8ca0b6]">
                        {t('activity.commentCount', { count: total })}
                    </span>
                    <div role="group" aria-label={t('activity.sortComments')} className="flex gap-1">
                        <button type="button" aria-pressed={sort === 'recent'} onClick={() => setSort('recent')} className={sortBtn('recent')}>
                            {t('activity.sortRecent')}
                        </button>
                        <button type="button" aria-pressed={sort === 'top'} onClick={() => setSort('top')} className={sortBtn('top')}>
                            {t('activity.sortTop')}
                        </button>
                    </div>
                </div>
                <ul className="mt-1">
                    {comments.map((c, i) => (
                        <CommentItem
                            key={c.id}
                            comment={c}
                            index={i}
                            me={me}
                            isAdmin={isAdmin}
                            position={positionByUser[c.username]}
                            labels={labels}
                            locale={locale}
                            onLike={likeComment}
                            onDelete={removeComment}
                            onReport={flagComment}
                            t={t}
                        />
                    ))}
                </ul>
                {comments.length < total && (
                    <div className="mt-2 flex justify-center">
                        <button
                            type="button"
                            onClick={loadMore}
                            disabled={loadingMore}
                            className="h-9 rounded-full bg-white/[0.06] px-4 text-[13px] font-semibold text-[#c9d6e3] transition-colors hover:bg-white/10 disabled:opacity-50"
                        >
                            {t('activity.loadMoreComments')}
                        </button>
                    </div>
                )}
            </>
        );
    }

    return (
        <div>
            <Composer me={me} onSubmit={addComment} locale={locale} t={t} />
            <CommunityRules t={t} />
            {list}
        </div>
    );
};

export default DarkCommentsActivity;
