import React, { useState, useEffect } from 'react';
import { ChevronDown } from "lucide-react";
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../helpers/AuthContent';
import { displayAnswerLabel } from '../../helpers/answerLabels';
import Navbar from '../../components/navbar/Navbar';
import Footer from '../../components/footer/Footer';
import { TopGlow } from '../../components/ui/BlueGlow';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import LoadingSpinner from '../../components/loaders/LoadingSpinner';
import { groupLifecycleMarketRows } from '../../components/layouts/profile/MarketLifecycleTable';
import {
  Button,
  DecisionActions,
  EmptyText,
  ErrorText,
  FIELD_CLASS,
  Hint,
  PaginationBar,
  ReviewMarketList,
  RowList,
  SearchInput,
  SuccessText,
  Tabs,
  Toggle,
  formatReviewDate,
} from '../../components/layouts/admin/reviewUi';
import MarkdownLite from '../../components/markdown/MarkdownLite';
import MarketTagChips, { MARKET_TAG_COLOR_OPTIONS } from '../../components/markets/MarketTagChips';
import { listAdminLifecycleMarkets } from '../../api/lifecycleMarketsApi';
import {
  approveProposedMarket,
  approveProposedMarketGroup,
  rejectProposedMarket,
  rejectProposedMarketGroup,
  reassignMarketSteward,
  reassignMarketGroupSteward,
  reviewMarketGroupAnswerAddition,
  listAdminMarketGroupAnswerAdditions,
  updateMarketGroupTags,
  updateMarketTags,
} from '../../api/moderationApi';
import { listAdminUsers } from '../../api/adminUsersApi';
import {
  createAdminMarketTag,
  listAdminMarketTags,
  updateAdminMarketTag,
} from '../../api/marketTagsApi';
import {
  getMarketGovernanceSettings,
  listAdminMarketDescriptionAmendments,
  reviewGroupedMarketDescriptionAmendments,
  reviewMarketDescriptionAmendment,
  updateMarketGovernanceSettings,
} from '../../api/marketDescriptionAmendmentsApi';
import {
  clearPendingAdminReviewCountsCache,
  emptyPendingAdminReviewCounts,
  getPendingAdminReviewCounts,
} from '../../api/adminReviewCountsApi';

// ─── constants ────────────────────────────────────────────────────────────────

const PAGE_SIZE = 20;
const RETRY_DELAY_MS = 1200;

const TAB_KEYS = {
  pendingReview: 'pendingReview',
  published: 'published',
  rejected: 'rejected',
  stewardship: 'stewardship',
  descriptionAmendments: 'descriptionAmendments',
  answerAdditions: 'answerAdditions',
  tags: 'tags',
};

const decisionTabs = (t) => ['pending', 'approved', 'rejected'].map((key) => ({ key, label: t(`adminReview.decisions.${key}`) }));

const policyOptionKeys = [
  { value: 'auto', titleKey: 'governance.policyAutoTitle', descKey: 'governance.policyAutoDesc' },
  { value: 'moderator', titleKey: 'governance.policyModeratorTitle', descKey: 'governance.policyModeratorDesc' },
  { value: 'admin', titleKey: 'governance.policyAdminTitle', descKey: 'governance.policyAdminDesc' },
];

const maxMarketTagsPerMarket = 5;

// Refreshes the pending counts right after a decision.
const REVIEW_DECIDED_EVENT = 'socialpredict:admin-review-decided';
const notifyDecision = () => {
  clearPendingAdminReviewCountsCache();
  window.dispatchEvent(new Event(REVIEW_DECIDED_EVENT));
};

// ─── helpers ──────────────────────────────────────────────────────────────────

const wait = (ms) => new Promise((resolve) => { window.setTimeout(resolve, ms); });
const isRateLimitError = (err) => err?.status === 429 || err?.reason === 'RATE_LIMITED';

const withRetry = async (request, retries = 1) => {
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await request();
    } catch (err) {
      if (!isRateLimitError(err) || attempt === retries) throw err;
      await wait(RETRY_DELAY_MS);
    }
  }
  return null;
};

const rowKey = (market) => (
  market?.rowKey || (market?.isMarketGroup ? `group:${market.marketGroup.id}` : `market:${market.id}`)
);

const tagSlugs = (market) => (market.tags || []).map((t) => t.slug).filter(Boolean).sort();
const sameSlugs = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

const tagTargetIds = (market) => {
  if (market?.isMarketGroup) return Array.from(new Set((market.childMarkets || []).map((c) => c.id).filter(Boolean)));
  return market?.id ? [market.id] : [];
};

const normalizePolicy = (value, legacyAuto = false) => {
  const v = String(value || '').trim().toLowerCase();
  if (v === 'auto' || v === 'admin' || v === 'moderator') return v;
  return legacyAuto ? 'auto' : 'moderator';
};

const amendKey = (a) => (
  a?.rowKey || (a?.isMarketGroupAmendment
    ? `group:${a.marketGroup.id}:${a.body}:${a.createdBy}:${a.submitReason || ''}:${a.status}`
    : `amendment:${a.id}`)
);

const isActiveMod = (u) => u?.usertype === 'MODERATOR' && (u.moderatorStatus || 'active') === 'active';

// ─── GovernanceAutoApprovalSetting ────────────────────────────────────────────

const GovernanceAutoApprovalSetting = ({ settingKey, title, description, savedMessage }) => {
  const { t } = useTranslation();
  const { token } = useAuth();
  const [settings, setSettings] = useState({ autoApproveDescriptionAmendments: false, autoApproveMarketProposals: false, autoApproveMarketGroupAnswers: false, marketGroupAnswerAdditionApprovalPolicy: 'moderator', version: 0 });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) return;
    let ignore = false;
    (async () => {
      setLoading(true);
      try {
        const data = await getMarketGovernanceSettings({ token });
        if (!ignore) { setSettings({ ...data, marketGroupAnswerAdditionApprovalPolicy: normalizePolicy(data.marketGroupAnswerAdditionApprovalPolicy, data.autoApproveMarketGroupAnswers) }); }
      } catch (err) { if (!ignore) setError(err.message || 'Unable to load settings.'); }
      finally { if (!ignore) setLoading(false); }
    })();
    return () => { ignore = true; };
  }, [token, settingKey]);

  const save = async (enabled) => {
    setSaving(true); setError(''); setMessage('');
    try {
      const saved = await updateMarketGovernanceSettings({ token, autoApproveDescriptionAmendments: Boolean(settings.autoApproveDescriptionAmendments), autoApproveMarketProposals: Boolean(settings.autoApproveMarketProposals), autoApproveMarketGroupAnswers: Boolean(settings.autoApproveMarketGroupAnswers), marketGroupAnswerAdditionApprovalPolicy: normalizePolicy(settings.marketGroupAnswerAdditionApprovalPolicy, settings.autoApproveMarketGroupAnswers), version: settings.version, [settingKey]: enabled });
      setSettings({ ...saved, marketGroupAnswerAdditionApprovalPolicy: normalizePolicy(saved.marketGroupAnswerAdditionApprovalPolicy, saved.autoApproveMarketGroupAnswers) });
      setMessage(savedMessage);
    } catch (err) { setError(err.message || 'Unable to save settings.'); }
    finally { setSaving(false); }
  };

  return (
    <div className="grid gap-2">
      <Toggle title={title} description={description} checked={Boolean(settings[settingKey])} disabled={loading || saving} onChange={save} />
      <ErrorText msg={error} />
      <SuccessText msg={message} />
    </div>
  );
};

// ─── AnswerAdditionApprovalPolicySetting ──────────────────────────────────────

const AnswerAdditionApprovalPolicySetting = () => {
  const { t } = useTranslation();
  const { token } = useAuth();
  const [settings, setSettings] = useState({ autoApproveDescriptionAmendments: false, autoApproveMarketProposals: false, autoApproveMarketGroupAnswers: false, marketGroupAnswerAdditionApprovalPolicy: 'moderator', version: 0 });
  const [draft, setDraft] = useState('moderator');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) return undefined;
    let ignore = false;
    (async () => {
      setLoading(true);
      try {
        const data = await getMarketGovernanceSettings({ token });
        if (!ignore) { const p = normalizePolicy(data.marketGroupAnswerAdditionApprovalPolicy, data.autoApproveMarketGroupAnswers); setSettings({ ...data, marketGroupAnswerAdditionApprovalPolicy: p }); setDraft(p); }
      } catch (err) { if (!ignore) setError(err.message || 'Unable to load settings.'); }
      finally { if (!ignore) setLoading(false); }
    })();
    return () => { ignore = true; };
  }, [token]);

  const save = async () => {
    setSaving(true); setError(''); setMessage('');
    try {
      const saved = await updateMarketGovernanceSettings({ token, autoApproveDescriptionAmendments: Boolean(settings.autoApproveDescriptionAmendments), autoApproveMarketProposals: Boolean(settings.autoApproveMarketProposals), autoApproveMarketGroupAnswers: draft === 'auto', marketGroupAnswerAdditionApprovalPolicy: draft, version: settings.version });
      const p = normalizePolicy(saved.marketGroupAnswerAdditionApprovalPolicy, saved.autoApproveMarketGroupAnswers);
      setSettings({ ...saved, marketGroupAnswerAdditionApprovalPolicy: p });
      setDraft(p);
      setMessage(t('adminReview.governance.saved'));
    } catch (err) { setError(err.message || 'Unable to save policy.'); }
    finally { setSaving(false); }
  };

  const changed = draft !== normalizePolicy(settings.marketGroupAnswerAdditionApprovalPolicy, settings.autoApproveMarketGroupAnswers);

  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1 text-base font-medium text-white">{t('adminReview.governance.answerOptionApprovalPolicy')}</legend>
      <Hint>{t('adminReview.governance.answerOptionApprovalNote')}</Hint>
      {policyOptionKeys.map((opt) => (
        <label key={opt.value} className="flex cursor-pointer items-start gap-3 text-base">
          <input type="radio" name="answerPolicy" value={opt.value} checked={draft === opt.value} disabled={loading || saving} onChange={(e) => setDraft(e.target.value)} className="mt-1 h-4 w-4 accent-[#4f9ae0]" />
          <span>
            <span className="block text-white/85">{t(`adminReview.${opt.titleKey}`)}</span>
            <span className="mt-0.5 block text-[15px] text-white/60">{t(`adminReview.${opt.descKey}`)}</span>
          </span>
        </label>
      ))}
      {changed && (
        <Button variant="primary" className="justify-self-start" disabled={loading || saving} onClick={save}>
          {saving ? t('adminReview.common.saving') : t('adminReview.common.save')}
        </Button>
      )}
      <ErrorText msg={error} />
      <SuccessText msg={message} />
    </fieldset>
  );
};

// ─── AdminMarketQueue ─────────────────────────────────────────────────────────

const AdminMarketQueue = ({ status }) => {
  const { t } = useTranslation();
  const { token } = useAuth();
  const [markets, setMarkets] = useState([]);
  const [activeTags, setActiveTags] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [rejectionReasons, setRejectionReasons] = useState({});
  const [tagForms, setTagForms] = useState({});
  const [openTagsKey, setOpenTagsKey] = useState(null);
  const [busyKey, setBusyKey] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const tagEditingEnabled = status === 'proposed' || status === 'published';

  const load = async ({ query = searchQuery, pageNumber = page } = {}) => {
    setLoading(true); setError('');
    try {
      const data = await withRetry(() => listAdminLifecycleMarkets({ token, status, query, limit: PAGE_SIZE, offset: pageNumber * PAGE_SIZE }));
      setMarkets(data.markets || []);
      setTotal(Number(data.total || 0));
    } catch (err) { setError(err.message || 'Unable to load markets.'); setMarkets([]); setTotal(0); }
    finally { setLoading(false); }
  };

  useEffect(() => { setPage(0); }, [status, searchQuery]);
  useEffect(() => {
    const t = window.setTimeout(() => load({ query: searchQuery, pageNumber: page }), 300);
    return () => window.clearTimeout(t);
  }, [status, token, searchQuery, page]);

  useEffect(() => {
    if (!token || !tagEditingEnabled) return;
    let ignore = false;
    withRetry(() => listAdminMarketTags({ token, includeInactive: false }))
      .then((r) => { if (!ignore) setActiveTags(r.tags || []); })
      .catch(() => {});
    return () => { ignore = true; };
  }, [token, tagEditingEnabled]);

  const approveMarket = async (market) => {
    const k = rowKey(market); setBusyKey(k); setError(''); setSuccess('');
    try {
      if (market?.isMarketGroup) await approveProposedMarketGroup({ groupId: market.marketGroup.id, token });
      else await approveProposedMarket({ marketId: market.id, token });
      notifyDecision();
      await load({ query: searchQuery, pageNumber: page });
    } catch (err) { setError(err.message || 'Unable to approve market.'); }
    finally { setBusyKey(null); }
  };

  const rejectMarket = async (market) => {
    const k = rowKey(market); const reason = rejectionReasons[k];
    setBusyKey(k); setError(''); setSuccess('');
    try {
      if (market?.isMarketGroup) await rejectProposedMarketGroup({ groupId: market.marketGroup.id, token, reason });
      else await rejectProposedMarket({ marketId: market.id, token, reason });
      setRejectionReasons((c) => ({ ...c, [k]: '' }));
      notifyDecision();
      await load({ query: searchQuery, pageNumber: page });
    } catch (err) { setError(err.message || 'Unable to reject market.'); }
    finally { setBusyKey(null); }
  };

  const saveMarketTags = async (market) => {
    const k = rowKey(market); const slugs = tagForms[k] || tagSlugs(market);
    setBusyKey(k); setError(''); setSuccess('');
    try {
      if (market.isMarketGroup) {
        const groupId = market.marketGroup?.id || market.id;
        const updated = await updateMarketGroupTags({ groupId, token, tagSlugs: slugs });
        setMarkets((c) => c.map((r) => rowKey(r) === k ? { ...r, ...updated } : r));
      } else {
        const updated = await updateMarketTags({ marketId: market.id, token, tagSlugs: slugs });
        setMarkets((c) => c.map((m) => m.id === updated.id ? { ...m, ...updated } : m));
      }
      setTagForms((c) => { const n = { ...c }; delete n[k]; return n; });
      setOpenTagsKey(null);
      setSuccess(t('adminReview.marketQueue.updatedTags', { title: market.questionTitle }));
    } catch (err) { setError(err.message || 'Unable to update tags.'); }
    finally { setBusyKey(null); }
  };

  const toggleTag = (market, slug) => {
    const k = rowKey(market);
    setTagForms((c) => {
      const selected = c[k] || tagSlugs(market);
      const next = selected.includes(slug) ? selected.filter((s) => s !== slug) : [...selected, slug].sort();
      return { ...c, [k]: next };
    });
  };

  const renderTagEditor = (market) => {
    if (!tagEditingEnabled) return null;
    const activeBySlug = new Map(activeTags.map((t) => [t.slug, t]));
    const choices = [...activeTags, ...(market.tags || []).filter((t) => t.slug && !activeBySlug.has(t.slug))];
    const k = rowKey(market);
    const selected = tagForms[k] || tagSlugs(market);
    const original = tagSlugs(market);
    const changed = !sameSlugs(selected, original);
    const atLimit = selected.length >= maxMarketTagsPerMarket;
    if (!choices.length) return <Hint>{t('adminReview.marketQueue.createTagsFirst')}</Hint>;
    return (
      <div className="grid gap-3">
        <div className="flex flex-wrap gap-2">
          {choices.map((tag) => {
            const sel = selected.includes(tag.slug);
            const disabled = !sel && (atLimit || !tag.isActive);
            return (
              <button key={tag.slug} type="button" aria-pressed={sel} disabled={disabled || busyKey === k} onClick={() => toggleTag(market, tag.slug)} className={`rounded-lg border px-3 py-1.5 text-[15px] font-medium transition-colors disabled:opacity-40 ${sel ? 'border-white/60 bg-white/10 text-white' : 'border-white/10 text-white/60 hover:border-white/30'}`}>
                {tag.displayName || tag.slug}{!tag.isActive ? ` ${t('adminReview.marketQueue.inactive')}` : ''}
              </button>
            );
          })}
        </div>
        <Button variant="primary" className="justify-self-start" disabled={busyKey === k || !changed} onClick={() => saveMarketTags(market)}>{t('adminReview.marketQueue.saveTags')}</Button>
      </div>
    );
  };

  const renderActions = (market) => {
    const k = rowKey(market);
    const tagsOpen = openTagsKey === k;
    const current = (market.tags || []).map((tag) => tag.displayName || tag.slug).join(', ');
    const tagsButton = (
      <button type="button" aria-expanded={tagsOpen} onClick={() => setOpenTagsKey(tagsOpen ? null : k)} className="flex items-start justify-between gap-3 text-left text-[15px] leading-6 text-white/60 hover:text-white">
        <span>{t('adminReview.tabs.tags')}{current ? <>: <span className="text-white/90">{current}</span></> : null}</span>
        <ChevronDown size={18} className={`mt-1 shrink-0 transition-transform ${tagsOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
    );
    return (
      <div className="grid gap-4">
        {status === 'proposed' && (
          <DecisionActions
            id={k}
            busy={busyKey === k}
            reason={rejectionReasons[k]}
            onReason={(value) => setRejectionReasons((c) => ({ ...c, [k]: value }))}
            onApprove={() => approveMarket(market)}
            onReject={() => rejectMarket(market)}
            approveLabel={t('adminReview.common.approve')}
            rejectLabel={t('adminReview.common.rejectAndRefund')}
            placeholder={t('adminReview.common.reasonForRejection')}
          />
        )}
        {tagsButton}
        {tagsOpen && renderTagEditor(market)}
      </div>
    );
  };

  if (loading && !markets.length) return <LoadingSpinner />;

  return (
    <div className="grid gap-6">
      {status === 'proposed' && (
        <GovernanceAutoApprovalSetting settingKey="autoApproveMarketProposals" title={t('adminReview.governance.autoApproveProposals')} description={t('adminReview.governance.autoApproveProposalsDesc')} savedMessage={t('adminReview.governance.saved')} />
      )}
      {(total > 0 || searchQuery) && <SearchInput id={`mq-search-${status}`} label={t('adminReview.common.searchMarkets')} value={searchQuery} onChange={setSearchQuery} placeholder={t('adminReview.marketQueue.searchPlaceholder')} />}
      <ErrorText msg={error} />
      <SuccessText msg={success} />
      <ReviewMarketList markets={groupLifecycleMarketRows(markets)} emptyMessage={t('adminReview.marketQueue.noMarketsFound')} actions={tagEditingEnabled ? renderActions : null} />
      <PaginationBar page={page} pageSize={PAGE_SIZE} visibleCount={markets.length} total={total} onPage={setPage} loading={loading} />
    </div>
  );
};

// ─── DescriptionAmendmentStatusQueue ─────────────────────────────────────────

const DescriptionAmendmentStatusQueue = ({ status }) => {
  const { t, i18n } = useTranslation();
  const { token } = useAuth();
  const [amendments, setAmendments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyKey, setBusyKey] = useState(null);
  const [reasonById, setReasonById] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const canReview = status === 'pending';

  const load = async ({ query = searchQuery, pageNumber = page } = {}) => {
    setLoading(true); setError('');
    try {
      const data = await withRetry(() => listAdminMarketDescriptionAmendments({ token, status, query, limit: PAGE_SIZE, offset: pageNumber * PAGE_SIZE }));
      setAmendments(data.amendments || []); setTotal(Number(data.total || 0));
    } catch (err) { setError(err.message || 'Unable to load amendments.'); setAmendments([]); setTotal(0); }
    finally { setLoading(false); }
  };

  useEffect(() => { if (!token) return; const t = window.setTimeout(() => load({ query: searchQuery, pageNumber: page }), 300); return () => window.clearTimeout(t); }, [token, status, searchQuery, page]);
  useEffect(() => { setPage(0); }, [status, searchQuery]);

  const review = async (amendment, nextStatus) => {
    const k = amendKey(amendment); const reason = String(reasonById[k] || '').trim();
    const children = amendment.isMarketGroupAmendment ? amendment.childAmendments || [] : [amendment];
    setBusyKey(k); setError(''); setSuccess('');
    try {
      if (amendment.isMarketGroupAmendment) await reviewGroupedMarketDescriptionAmendments({ token, amendmentIds: children.map((c) => c.id), status: nextStatus, reason });
      else await reviewMarketDescriptionAmendment({ token, amendmentId: amendment.id, status: nextStatus, reason });
      setReasonById((c) => ({ ...c, [k]: '' }));
      setSuccess(t(`adminReview.done.${nextStatus}`));
      notifyDecision();
      await load({ query: searchQuery, pageNumber: page });
    } catch (err) { setError(err.message || 'Unable to review amendment.'); }
    finally { setBusyKey(null); }
  };

  if (loading && !amendments.length) return <LoadingSpinner />;

  return (
    <div className="grid gap-6">
      {(total > 0 || searchQuery) && <SearchInput id={`amend-search-${status}`} label={t('adminReview.amendments.searchLabel')} value={searchQuery} onChange={setSearchQuery} placeholder={t('adminReview.amendments.searchPlaceholder')} />}
      <ErrorText msg={error} />
      <SuccessText msg={success} />
      {total === 0 ? <EmptyText>{t('adminReview.amendments.noAmendmentsFound')}</EmptyText> : (
        <RowList>
          {amendments.map((amendment) => {
            const k = amendKey(amendment);
            const children = amendment.isMarketGroupAmendment ? amendment.childAmendments || [] : [amendment];
            const previous = Array.isArray(amendment.previousApprovedAmendments) ? amendment.previousApprovedAmendments : [];
            const primaryId = children[0]?.marketId || amendment.marketId;
            return (
              <li key={k} className="grid gap-4 py-6">
                <div>
                  <h2 className="text-xl font-semibold text-white">
                    <Link to={`/markets/${primaryId}`} className="hover:underline">{amendment.marketTitle || `#${amendment.marketId}`}</Link>
                  </h2>
                  <p className="mt-1 text-[15px] text-white/60">
                    @{amendment.createdBy} · {formatReviewDate(amendment.createdAt, i18n.language)}
                    {amendment.isMarketGroupAmendment && ` · ${children.map((c) => displayAnswerLabel(c.marketGroup?.answerLabel) || `#${c.marketId}`).join(', ')}`}
                  </p>
                  {amendment.submitReason && <p className="mt-2 text-[15px] text-white/70">{t('adminReview.common.submitReason')} {amendment.submitReason}</p>}
                </div>
                <div className="grid gap-5 text-[15px] leading-7 md:grid-cols-2">
                  <div className="min-w-0">
                    <h3 className="mb-1 font-medium text-white/60">{t('adminReview.amendments.description')}</h3>
                    <p className="whitespace-pre-wrap break-words text-white/60">{amendment.marketDescription || t('adminReview.amendments.noDescription')}</p>
                    {previous.map((prev) => (
                      <div key={prev.id || prev.version} className="mt-3 break-words text-white/60"><MarkdownLite>{prev.body}</MarkdownLite></div>
                    ))}
                  </div>
                  <div className="min-w-0 break-words text-white">
                    <h3 className="mb-1 font-medium text-white/60">{t('adminReview.amendments.proposedAmendment')}</h3>
                    <MarkdownLite>{amendment.body}</MarkdownLite>
                  </div>
                </div>
                {status === 'rejected' && amendment.rejectionReason && <p className="text-[15px] text-white/70">{t('adminReview.common.rejectionReason', { reason: amendment.rejectionReason })}</p>}
                {canReview && (
                  <DecisionActions
                    id={k}
                    reasonForBoth
                    busy={busyKey === k}
                    reason={reasonById[k]}
                    onReason={(value) => setReasonById((c) => ({ ...c, [k]: value }))}
                    onApprove={() => review(amendment, 'approved')}
                    onReject={() => review(amendment, 'rejected')}
                    approveLabel={t('adminReview.common.approve')}
                    rejectLabel={t('adminReview.common.reject')}
                    placeholder={t('adminReview.common.decisionReasonRequired')}
                  />
                )}
              </li>
            );
          })}
        </RowList>
      )}
      <PaginationBar page={page} pageSize={PAGE_SIZE} visibleCount={amendments.length} total={total} onPage={setPage} loading={loading} />
    </div>
  );
};

const DescriptionAmendmentQueue = () => {
  const { t } = useTranslation();
  const [status, setStatus] = useState('pending');
  return (
    <div className="grid gap-6">
      <Hint>{t('adminReview.amendments.infoBanner')}</Hint>
      <GovernanceAutoApprovalSetting settingKey="autoApproveDescriptionAmendments" title={t('adminReview.governance.autoApproveAmendments')} description={t('adminReview.governance.autoApproveAmendmentsDesc')} savedMessage={t('adminReview.governance.saved')} />
      <Tabs level="sub" tabs={decisionTabs(t)} active={status} onChange={setStatus} />
      <DescriptionAmendmentStatusQueue key={status} status={status} />
    </div>
  );
};

// ─── MarketGroupAnswerAdditionStatusQueue ─────────────────────────────────────

const MarketGroupAnswerAdditionStatusQueue = ({ status }) => {
  const { t, i18n } = useTranslation();
  const { token } = useAuth();
  const [additions, setAdditions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [reasonById, setReasonById] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const canReview = status === 'pending';

  const load = async ({ query = searchQuery, pageNumber = page } = {}) => {
    setLoading(true); setError('');
    try {
      const data = await withRetry(() => listAdminMarketGroupAnswerAdditions({ token, status, query, limit: PAGE_SIZE, offset: pageNumber * PAGE_SIZE }));
      setAdditions(data.additions || []); setTotal(Number(data.total || 0));
    } catch (err) { setError(err.message || 'Unable to load answer additions.'); setAdditions([]); setTotal(0); }
    finally { setLoading(false); }
  };

  useEffect(() => { if (!token) return; const t = window.setTimeout(() => load({ query: searchQuery, pageNumber: page }), 300); return () => window.clearTimeout(t); }, [token, status, searchQuery, page]);
  useEffect(() => { setPage(0); }, [status, searchQuery]);

  const review = async (addition, nextStatus) => {
    const reason = String(reasonById[addition.id] || '').trim();
    if (nextStatus === 'rejected' && !reason) { setError(t('adminReview.common.rejectionReasonRequired')); return; }
    setBusyId(addition.id); setError(''); setSuccess('');
    try {
      await reviewMarketGroupAnswerAddition({ token, additionId: addition.id, status: nextStatus, reason, confirm: nextStatus === 'approved' });
      setReasonById((c) => ({ ...c, [addition.id]: '' }));
      setSuccess(t(`adminReview.done.${nextStatus}`));
      notifyDecision();
      await load({ query: searchQuery, pageNumber: page });
    } catch (err) { setError(err.message || 'Unable to review addition.'); }
    finally { setBusyId(null); }
  };

  if (loading && !additions.length) return <LoadingSpinner />;

  return (
    <div className="grid gap-6">
      {(total > 0 || searchQuery) && <SearchInput id={`aa-search-${status}`} label={t('adminReview.answerAdditions.searchLabel')} value={searchQuery} onChange={setSearchQuery} placeholder={t('adminReview.answerAdditions.searchPlaceholder')} />}
      <ErrorText msg={error} />
      <SuccessText msg={success} />
      {total === 0 ? <EmptyText>{t('adminReview.answerAdditions.noAdditionsFound')}</EmptyText> : (
        <RowList>
          {additions.map((addition) => {
            const group = addition.marketGroup || {};
            const title = group.questionTitle || addition.groupTitle || `#${addition.groupId}`;
            return (
              <li key={addition.id} className="grid gap-4 py-5">
                <div>
                  <h2 className="text-xl font-semibold text-white">{displayAnswerLabel(addition.answerLabel)}</h2>
                  <p className="mt-1 text-[15px] text-white/60">
                    {addition.marketId ? <Link to={`/markets/${addition.marketId}`} className="text-white/70 hover:text-white">{title}</Link> : title}
                    {' · '}<Link to={`/users/${addition.proposedBy}`} className="text-white/70 hover:text-white">@{addition.proposedBy}</Link>
                    {' · '}{formatReviewDate(addition.createdAt, i18n.language)}
                    {' · '}{t('adminReview.answerAdditions.addAnswerCost', { cost: addition.additionCost })}
                  </p>
                  {addition.status === 'approved' && <p className="mt-2 text-[15px] text-white/60">{t('adminReview.row.approved', { user: addition.reviewedBy || 'admin', date: formatReviewDate(addition.reviewedAt, i18n.language) })}</p>}
                  {addition.status === 'rejected' && addition.rejectionReason && <p className="mt-2 text-[15px] text-white/70">{t('adminReview.common.rejectionReason', { reason: addition.rejectionReason })}</p>}
                </div>
                {canReview && (
                  <DecisionActions
                    id={addition.id}
                    busy={busyId === addition.id}
                    reason={reasonById[addition.id]}
                    onReason={(value) => setReasonById((c) => ({ ...c, [addition.id]: value }))}
                    onApprove={() => review(addition, 'approved')}
                    onReject={() => review(addition, 'rejected')}
                    approveLabel={t('adminReview.common.approve')}
                    rejectLabel={t('adminReview.common.reject')}
                    placeholder={t('adminReview.common.reasonForRejection')}
                  />
                )}
              </li>
            );
          })}
        </RowList>
      )}
      <PaginationBar page={page} pageSize={PAGE_SIZE} visibleCount={additions.length} total={total} onPage={setPage} loading={loading} />
    </div>
  );
};

const MarketGroupAnswerAdditionQueue = () => {
  const { t } = useTranslation();
  const [status, setStatus] = useState('pending');
  return (
    <div className="grid gap-6">
      <AnswerAdditionApprovalPolicySetting />
      <Tabs level="sub" tabs={decisionTabs(t)} active={status} onChange={setStatus} />
      <MarketGroupAnswerAdditionStatusQueue key={status} status={status} />
    </div>
  );
};

// ─── MarketStewardshipQueue ───────────────────────────────────────────────────

const MarketStewardshipQueue = () => {
  const { t } = useTranslation();
  const { token } = useAuth();
  const [markets, setMarkets] = useState([]);
  const [moderators, setModerators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modsLoading, setModsLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyKey, setBusyKey] = useState(null);
  const [stewardForms, setStewardForms] = useState({});
  const [openKey, setOpenKey] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);

  useEffect(() => { setPage(0); }, [searchQuery]);

  useEffect(() => {
    if (!token) return;
    let ignore = false;
    (async () => {
      setModsLoading(true);
      try { const r = await listAdminUsers({ token, limit: 250 }); if (!ignore) setModerators((r.users || []).filter(isActiveMod)); }
      catch (err) { if (!ignore) setError(err.message || 'Unable to load moderators.'); }
      finally { if (!ignore) setModsLoading(false); }
    })();
    return () => { ignore = true; };
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let ignore = false;
    const t = window.setTimeout(async () => {
      setLoading(true); setError('');
      try {
        const r = await listAdminLifecycleMarkets({ token, status: 'all', query: searchQuery, limit: PAGE_SIZE, offset: page * PAGE_SIZE });
        if (!ignore) { setMarkets(r.markets || []); setTotal(Number(r.total || 0)); }
      } catch (err) { if (!ignore) { setError(err.message || 'Unable to load markets.'); setMarkets([]); setTotal(0); } }
      finally { if (!ignore) setLoading(false); }
    }, 300);
    return () => { ignore = true; window.clearTimeout(t); };
  }, [token, searchQuery, page]);

  const formFor = (market) => {
    const k = rowKey(market);
    return { stewardUsername: market.stewardUsername || market.creatorUsername || '', reason: '', ...(stewardForms[k] || {}) };
  };

  const updateForm = (k, updates) => setStewardForms((c) => ({ ...c, [k]: { ...(c[k] || {}), ...updates } }));

  const reassign = async (market) => {
    const k = rowKey(market); const form = formFor(market);
    setBusyKey(k); setError(''); setSuccess('');
    try {
      const updated = market.isMarketGroup
        ? await reassignMarketGroupSteward({ groupId: market.marketGroup.id, token, stewardUsername: form.stewardUsername, reason: form.reason })
        : await reassignMarketSteward({ marketId: market.id, token, stewardUsername: form.stewardUsername, reason: form.reason });
      setMarkets((c) => {
        if (market.isMarketGroup) {
          const gid = market.marketGroup?.id || updated.id;
          return c.map((m) => m.marketGroup?.id === gid ? { ...m, stewardUsername: updated.stewardUsername, marketGroup: { ...(m.marketGroup || {}), stewardUsername: updated.stewardUsername } } : m);
        }
        return c.map((m) => m.id === updated.id ? { ...m, ...updated } : m);
      });
      setStewardForms((c) => ({ ...c, [k]: { stewardUsername: updated.stewardUsername || form.stewardUsername, reason: '' } }));
      setOpenKey(null);
      setSuccess(t('adminReview.stewardship.reassignedSuccess', { title: market.questionTitle, username: updated.stewardUsername }));
    } catch (err) { setError(err.message || 'Unable to reassign steward.'); }
    finally { setBusyKey(null); }
  };

  const renderActions = (market) => {
    const k = rowKey(market); const form = formFor(market);
    if (openKey !== k) return <Button className="w-full" onClick={() => { setOpenKey(k); updateForm(k, { stewardUsername: '' }); }}>{t('adminReview.stewardship.reassign')}</Button>;
    const currentSteward = market.stewardUsername || market.creatorUsername || '';
    const selected = String(form.stewardUsername || '').trim();
    const canSubmit = selected && String(form.reason || '').trim() && selected !== currentSteward;
    const options = moderators.filter((m) => m.username !== currentSteward);
    if (!modsLoading && !options.length) {
      return (
        <div className="grid gap-3">
          <Hint>{t('adminReview.stewardship.noOtherModerators', { user: currentSteward })}</Hint>
          <Link to="/admin/users" className="text-[15px] font-semibold text-white hover:underline">{t('adminReview.stewardship.goToUsers')}</Link>
        </div>
      );
    }
    return (
      <div className="grid max-w-xl gap-3">
        <select aria-label={t('adminReview.stewardship.newSteward')} value={form.stewardUsername} onChange={(e) => updateForm(k, { stewardUsername: e.target.value })} className={FIELD_CLASS} style={{ colorScheme: 'dark' }}>
          <option value="" className="bg-[#0b0f1a]">{t('adminReview.stewardship.newSteward')}</option>
          {options.map((m) => <option key={m.username} value={m.username} className="bg-[#0b0f1a]">@{m.username}</option>)}
        </select>
        <textarea aria-label={t('adminReview.stewardship.reasonPlaceholder')} value={form.reason} onChange={(e) => updateForm(k, { reason: e.target.value })} rows={2} placeholder={t('adminReview.stewardship.reasonPlaceholder')} className={`${FIELD_CLASS} resize-y`} />
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={busyKey === k || !canSubmit} onClick={() => reassign(market)}>{t('adminReview.common.save')}</Button>
          <Button disabled={busyKey === k} onClick={() => setOpenKey(null)}>{t('adminReview.common.cancel')}</Button>
        </div>
      </div>
    );
  };

  if (loading && !markets.length) return <LoadingSpinner />;

  return (
    <div className="grid gap-6">
      <Hint>{t('adminReview.stewardship.infoBanner')}</Hint>
      <SearchInput id="stewardship-search" label={t('adminReview.stewardship.searchLabel')} value={searchQuery} onChange={setSearchQuery} placeholder={t('adminReview.marketQueue.searchPlaceholder')} />
      <ErrorText msg={error} />
      <SuccessText msg={success} />
      <ReviewMarketList markets={groupLifecycleMarketRows(markets)} emptyMessage={t('adminReview.marketQueue.noMarketsFound')} showStatus actions={renderActions} />
      <PaginationBar page={page} pageSize={PAGE_SIZE} visibleCount={markets.length} total={total} onPage={setPage} loading={loading} />
    </div>
  );
};

// ─── ColorKeyPicker ───────────────────────────────────────────────────────────

const ColorKeyPicker = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const selectedOption = MARKET_TAG_COLOR_OPTIONS.find((o) => o.key === value) || MARKET_TAG_COLOR_OPTIONS[0];
  const previewTag = (o) => ({ slug: o.key, displayName: o.label, colorKey: o.key, description: o.label });
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} className={`${FIELD_CLASS} flex items-center justify-between gap-3`}>
        <MarketTagChips tags={[previewTag(selectedOption)]} />
        <ChevronDown size={14} className="shrink-0 text-gray-400" aria-hidden="true" />
      </button>
      {open && (
        <div className="absolute z-30 mt-2 max-h-72 w-full overflow-y-auto rounded-lg border border-white/10 bg-[#0b0f1a] p-1 shadow-xl">
          {MARKET_TAG_COLOR_OPTIONS.map((opt) => (
            <button key={opt.key} type="button" onClick={() => { onChange(opt.key); setOpen(false); }} className={`flex w-full rounded-md px-3 py-2 text-left transition hover:bg-white/5 ${opt.key === selectedOption.key ? 'bg-white/[0.08]' : ''}`}>
              <MarketTagChips tags={[previewTag(opt)]} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ─── MarketTaxonomyAdmin ──────────────────────────────────────────────────────

const emptyTagForm = { slug: '', displayName: '', description: '', colorKey: 'slate', sortOrder: 0 };

const MarketTaxonomyAdmin = () => {
  const { t } = useTranslation();
  const { token } = useAuth();
  const [confirm, confirmDialog] = useConfirm();
  const [creating, setCreating] = useState(false);
  const [tags, setTags] = useState([]);
  const [form, setForm] = useState(emptyTagForm);
  const [loading, setLoading] = useState(true);
  const [busySlug, setBusySlug] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadTags = async () => {
    if (!token) return;
    setLoading(true); setError('');
    try { const r = await listAdminMarketTags({ token, includeInactive: true }); setTags(r.tags || []); }
    catch (err) { setError(err.message || 'Unable to load tags.'); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadTags(); }, [token]);

  const updateForm = (updates) => setForm((c) => ({ ...c, ...updates }));

  const createTag = async (e) => {
    e.preventDefault(); setError(''); setSuccess('');
    try {
      const created = await createAdminMarketTag({ token, tag: form });
      setTags((c) => [...c, created].sort((a, b) => (a.sortOrder - b.sortOrder) || String(a.displayName).localeCompare(String(b.displayName))));
      setForm(emptyTagForm);
      setCreating(false);
      setSuccess(t('adminReview.tags.createdTag', { name: created.displayName }));
    } catch (err) { setError(err.message || 'Unable to create tag.'); }
  };

  const setTagActive = async (tag, isActive) => {
    if (!isActive && !(await confirm({
      title: t('adminReview.tags.deactivateTitle', { name: tag.displayName }),
      body: t('adminReview.tags.deactivateNote'),
      confirmLabel: t('adminReview.tags.deactivate'),
      destructive: true,
    }))) return;
    setBusySlug(tag.slug); setError(''); setSuccess('');
    try {
      const updated = await updateAdminMarketTag({ token, slug: tag.slug, tag: { displayName: tag.displayName, description: tag.description || '', colorKey: tag.colorKey || 'slate', sortOrder: tag.sortOrder || 0, isActive, confirmDeactivate: !isActive } });
      setTags((c) => c.map((t) => t.slug === updated.slug ? updated : t));
      setSuccess(t(updated.isActive ? 'adminReview.tags.reactivated' : 'adminReview.tags.deactivated', { name: updated.displayName }));
    } catch (err) { setError(err.message || 'Unable to update tag.'); }
    finally { setBusySlug(''); }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="grid gap-6">
      {confirmDialog}
      <ErrorText msg={error} />
      <SuccessText msg={success} />
      {!creating ? (
        <Button variant="primary" className="justify-self-start" onClick={() => setCreating(true)}>{t('adminReview.tags.createTag')}</Button>
      ) : (
        <form onSubmit={createTag} className="grid max-w-2xl gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-1.5 text-[15px] text-white/60">{t('adminReview.tags.displayName')}<input value={form.displayName} onChange={(e) => updateForm({ displayName: e.target.value })} required autoFocus maxLength={120} className={FIELD_CLASS} /></label>
            <label className="grid gap-1.5 text-[15px] text-white/60">{t('adminReview.tags.slug')}<input value={form.slug} onChange={(e) => updateForm({ slug: e.target.value })} placeholder={t('adminReview.tags.autoGenerated')} maxLength={64} className={FIELD_CLASS} /></label>
          </div>
          <label className="grid gap-1.5 text-[15px] text-white/60">{t('adminReview.tags.tagDescription')}<textarea value={form.description} onChange={(e) => updateForm({ description: e.target.value })} rows={2} maxLength={500} className={`${FIELD_CLASS} resize-y`} /></label>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="grid gap-1.5 text-[15px] text-white/60">{t('adminReview.tags.colorKey')}<ColorKeyPicker value={form.colorKey} onChange={(k) => updateForm({ colorKey: k })} /></div>
            <label className="grid gap-1.5 text-[15px] text-white/60">{t('adminReview.tags.sortOrder')}<input type="number" value={form.sortOrder} onChange={(e) => updateForm({ sortOrder: Number(e.target.value || 0) })} className={FIELD_CLASS} /></label>
          </div>
          <div className="flex gap-2">
            <Button variant="primary" type="submit">{t('adminReview.common.save')}</Button>
            <Button onClick={() => setCreating(false)}>{t('adminReview.common.cancel')}</Button>
          </div>
        </form>
      )}
      {!tags.length ? <EmptyText>{t('adminReview.tags.noTags')}</EmptyText> : (
        <RowList>
          {tags.map((tag) => (
            <li key={tag.slug} className="flex items-center justify-between gap-4 py-4">
              <div className="min-w-0">
                <MarketTagChips tags={[tag]} />
                {(tag.description || !tag.isActive) && (
                  <p className="mt-2 text-[15px] text-white/60">{[!tag.isActive && t('adminReview.tags.inactive'), tag.description].filter(Boolean).join(' · ')}</p>
                )}
              </div>
              <Button disabled={busySlug === tag.slug} onClick={() => setTagActive(tag, !tag.isActive)}>
                {tag.isActive ? t('adminReview.tags.deactivate') : t('adminReview.tags.reactivate')}
              </Button>
            </li>
          ))}
        </RowList>
      )}
    </div>
  );
};

// ─── Pending counts ─────────────────────────────────────────────────────

const useReviewWorkCounts = () => {
  const { token } = useAuth();
  const [counts, setCounts] = useState(emptyPendingAdminReviewCounts);
  useEffect(() => {
    if (!token) { setCounts(emptyPendingAdminReviewCounts); return undefined; }
    let ignore = false;
    const loadCounts = async () => {
      try {
        const next = await getPendingAdminReviewCounts({ token });
        if (ignore) return;
        setCounts(next);
        window.dispatchEvent(new CustomEvent('socialpredict:admin-review-counts', { detail: next }));
      } catch { if (!ignore) { setCounts(emptyPendingAdminReviewCounts); window.dispatchEvent(new CustomEvent('socialpredict:admin-review-counts', { detail: emptyPendingAdminReviewCounts })); } }
    };
    const timeoutId = window.setTimeout(loadCounts, 1500);
    const intervalId = window.setInterval(loadCounts, 60000);
    window.addEventListener(REVIEW_DECIDED_EVENT, loadCounts);
    return () => { ignore = true; window.removeEventListener(REVIEW_DECIDED_EVENT, loadCounts); window.clearTimeout(timeoutId); window.clearInterval(intervalId); };
  }, [token]);
  return counts;
};

// ─── Main page ────────────────────────────────────────────────────────────────

const TestAdminMarketsReview = () => {
  const { t } = useTranslation();
  const counts = useReviewWorkCounts();
  const [activeTab, setActiveTab] = useState(TAB_KEYS.pendingReview);

  useEffect(() => { document.title = t('adminReview.pageTitle'); }, [t]);

  const tabs = [
    { key: TAB_KEYS.pendingReview, count: counts.pendingMarkets, content: <AdminMarketQueue key="proposed" status="proposed" /> },
    { key: TAB_KEYS.published, content: <AdminMarketQueue key="published" status="published" /> },
    { key: TAB_KEYS.rejected, content: <AdminMarketQueue key="rejected" status="rejected" /> },
    { key: TAB_KEYS.descriptionAmendments, count: counts.pendingAmendments, content: <DescriptionAmendmentQueue /> },
    { key: TAB_KEYS.answerAdditions, count: counts.pendingAnswers, content: <MarketGroupAnswerAdditionQueue /> },
    { key: TAB_KEYS.stewardship, content: <MarketStewardshipQueue /> },
    { key: TAB_KEYS.tags, content: <MarketTaxonomyAdmin /> },
  ].map((tab) => ({ ...tab, label: t(`adminReview.tabs.${tab.key}`) }));

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#050811]">
      <div className="relative">
        <TopGlow />
        <Navbar />
        <main className="relative z-10 mx-auto min-h-screen max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
          <h1 className="mb-6 text-3xl font-bold text-white">{t('adminReview.heading')}</h1>
          <Tabs tabs={tabs} active={activeTab} onChange={setActiveTab} />
          <div className="pt-6">{tabs.find((tab) => tab.key === activeTab)?.content}</div>
        </main>
      </div>
      <Footer />
    </div>
  );
};

export default TestAdminMarketsReview;
