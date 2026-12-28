import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import { displayAnswerLabel, isDrawLabel } from '../../../helpers/answerLabels';
import { getFlag } from '../../../helpers/countryFlags';

// Shared pieces of the admin review page: flat rows split by hairlines.

export const FIELD_CLASS = 'w-full rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-[15px] text-white placeholder-white/40 focus:border-white/30 focus:outline-none';

const BUTTON_VARIANTS = {
  primary: 'bg-white text-[#0b0f1a] hover:bg-white/90',
  secondary: 'border border-white/15 text-white/80 hover:border-white/30 hover:text-white',
  danger: 'border border-white/15 text-[#fb8b96] hover:border-[#fb8b96]/50',
};

export const Button = ({ variant = 'secondary', type = 'button', className = '', ...props }) => (
  <button
    type={type}
    className={`h-11 shrink-0 rounded-lg px-5 text-[15px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${BUTTON_VARIANTS[variant]} ${className}`}
    {...props}
  />
);

export const ErrorText = ({ msg }) => (msg ? <p role="alert" className="text-[15px] text-[#fb8b96]">{msg}</p> : null);

export const SuccessText = ({ msg }) => (msg ? <p role="status" className="text-[15px] text-white/75">{msg}</p> : null);

export const Hint = ({ children }) => <p className="max-w-2xl text-[15px] leading-6 text-white/60">{children}</p>;

export const EmptyText = ({ children }) => <p className="py-14 text-center text-base text-white/60">{children}</p>;

export const RowList = ({ children }) => <ul className="divide-y divide-white/[0.08] border-y border-white/[0.08]">{children}</ul>;

export const formatReviewDate = (value, locale) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

export const SearchInput = ({ id, label, value, onChange, placeholder }) => (
  <div className="relative">
    <label htmlFor={id} className="sr-only">{label}</label>
    <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/40" aria-hidden="true" />
    <input id={id} type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={`${FIELD_CLASS} h-12 pl-11`} />
  </div>
);

/** Only shown when there is more than one page. */
export const PaginationBar = ({ page, pageSize, visibleCount, total, onPage, loading }) => {
  const { t } = useTranslation();
  if (total <= pageSize) return null;
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[15px] tabular-nums text-white/60">
        {t('adminReview.common.showing', { start: page * pageSize + 1, end: page * pageSize + visibleCount, total })}
      </span>
      <div className="flex gap-2">
        <Button disabled={loading || page === 0} onClick={() => onPage(page - 1)}>{t('adminReview.common.previous')}</Button>
        <Button disabled={loading || (page + 1) * pageSize >= total} onClick={() => onPage(page + 1)}>{t('adminReview.common.next')}</Button>
      </div>
    </div>
  );
};

/** Text tabs. `level="sub"` is the smaller filter used inside a tab. */
export const Tabs = ({ tabs, active, onChange, level = 'main' }) => {
  const main = level === 'main';
  return (
    <div role="tablist" className={`flex overflow-x-auto [scrollbar-width:none] ${main ? 'gap-6 border-b border-white/[0.08]' : 'gap-4'}`}>
      {tabs.map((tab) => {
        const selected = tab.key === active;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.key)}
            className={`shrink-0 whitespace-nowrap transition-colors ${main ? 'border-b-2 pb-3 text-base font-semibold' : 'py-1 text-[15px] font-medium'} ${selected ? 'border-white text-white' : 'border-transparent text-white/60 hover:text-white/80'}`}
          >
            {tab.label}
            {tab.count > 0 && <span className="ml-1.5 tabular-nums text-white/60">{tab.count > 99 ? '99+' : tab.count}</span>}
          </button>
        );
      })}
    </div>
  );
};

export const Toggle = ({ checked, onChange, disabled, title, description }) => (
  <label className={`flex items-start justify-between gap-6 ${disabled ? '' : 'cursor-pointer'}`}>
    <span>
      <span className="block text-base font-medium text-white">{title}</span>
      <span className="mt-0.5 block max-w-xl text-[15px] leading-6 text-white/60">{description}</span>
    </span>
    <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
    <span aria-hidden="true" className="relative mt-0.5 h-6 w-10 shrink-0 rounded-full bg-white/15 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-[#4f9ae0] peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-white/50 peer-disabled:opacity-50" />
  </label>
);

/** Approve / reject. The reason opens on reject, or stays open when approving needs one too. */
export const DecisionActions = ({ id, reason, onReason, onApprove, onReject, busy, approveLabel, rejectLabel, placeholder, reasonForBoth = false }) => {
  const { t } = useTranslation();
  const [rejecting, setRejecting] = useState(false);
  const missingReason = !String(reason || '').trim();
  const reasonField = (
    <textarea
      id={`reason-${id}`}
      aria-label={placeholder}
      value={reason || ''}
      onChange={(e) => onReason(e.target.value)}
      rows={3}
      placeholder={placeholder}
      autoFocus={rejecting}
      className={`${FIELD_CLASS} resize-y`}
    />
  );

  if (rejecting) {
    return (
      <div key="rejecting" className="grid max-w-xl gap-3">
        {reasonField}
        <div className="flex flex-wrap gap-2">
          <Button variant="danger" disabled={busy || missingReason} onClick={onReject}>{rejectLabel}</Button>
          <Button disabled={busy} onClick={() => setRejecting(false)}>{t('adminReview.common.cancel')}</Button>
        </div>
      </div>
    );
  }
  return (
    <div key="deciding" className="grid max-w-xl gap-3">
      {reasonForBoth && <div className="max-w-xl">{reasonField}</div>}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" className="flex-1" disabled={busy || (reasonForBoth && missingReason)} onClick={onApprove}>{approveLabel}</Button>
        <Button variant="danger" className="flex-1" disabled={busy || (reasonForBoth && missingReason)} onClick={reasonForBoth ? onReject : () => setRejecting(true)}>{t('adminReview.common.reject')}</Button>
      </div>
    </div>
  );
};

const Description = ({ text }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const long = text.length > 160 || text.includes('\n');
  return (
    <div className="mt-2 max-w-2xl text-[15px] leading-6 text-white/65">
      <p className={open ? 'whitespace-pre-wrap break-words' : 'line-clamp-2 break-words'}>{text}</p>
      {long && (
        <button type="button" onClick={() => setOpen((v) => !v)} className="mt-1 font-medium text-white/80 hover:text-white">
          {t(open ? 'adminReview.common.showLess' : 'adminReview.common.showMore')}
        </button>
      )}
    </div>
  );
};

const answerNames = (market) => {
  if (market.isMarketGroup) {
    return (market.childMarkets || []).map((child) => child.marketGroup?.answerLabel || child.questionTitle || `#${child.id}`);
  }
  const labels = [market.yesLabel, market.noLabel].map((label) => String(label || '').trim());
  // Plain yes/no says nothing new.
  return labels.every((label) => !label || ['YES', 'NO'].includes(label.toUpperCase())) ? [] : labels;
};

/** Markets as rows. `actions(market)` goes under each one. */
export const ReviewMarketList = ({ markets, emptyMessage, showStatus = false, actions }) => {
  const { t, i18n } = useTranslation();
  if (!markets.length) return <EmptyText>{emptyMessage}</EmptyText>;
  const date = (value) => formatReviewDate(value, i18n.language);

  return (
    <RowList>
      {markets.map((market) => {
        const marketId = market.isMarketGroup ? market.childMarkets?.[0]?.id : market.id;
        const steward = market.stewardUsername || market.creatorUsername;
        const closesAt = market.marketGroup?.resolutionDateTime || market.resolutionDateTime;
        const status = market.lifecycleStatus || market.status;
        const names = answerNames(market);
        // A match already names both teams in its title: show their crests there.
        const teams = names.filter((name) => !isDrawLabel(name));
        const isMatch = names.length === 3 && teams.length === 2;
        return (
          <li key={market.rowKey || market.id} className="grid gap-5 py-6 md:grid-cols-[minmax(0,1fr)_280px] md:gap-8">
            <div className="min-w-0">
              <div className="flex items-center gap-3">
                {isMatch && teams.every(getFlag) && (
                  <span className="flex shrink-0 items-center gap-1.5">
                    {teams.map((name) => <img key={name} src={getFlag(name)} alt="" className="h-9 w-9 object-contain" />)}
                  </span>
                )}
                <h2 className="min-w-0 break-words text-xl font-semibold leading-7 text-white">
                  {marketId ? <Link to={`/markets/${marketId}`} className="hover:underline">{market.questionTitle}</Link> : market.questionTitle}
                </h2>
              </div>
              <p className="mt-2 text-[15px] leading-6 text-white/60">
                {showStatus && status && <><span className="text-white/90">{t(`adminReview.status.${status}`, status)}</span> · </>}
                {closesAt && <><span className="text-white/90">{t('adminReview.row.closes', { date: date(closesAt) })}</span> · </>}
                <Link to={`/users/${market.creatorUsername}`} className="hover:text-white">@{market.creatorUsername}</Link>
                {steward !== market.creatorUsername && <> · {t('adminReview.row.steward', { user: steward })}</>}
              </p>
              {market.createdAt && (
                <p className="text-[15px] leading-6 text-white/60">
                  {t(status === 'proposed' ? 'adminReview.row.submitted' : 'adminReview.row.created', { date: date(market.createdAt) })}
                </p>
              )}
              {!isMatch && names.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[15px] text-white/90">
                  {names.map((name) => {
                    const crest = getFlag(name);
                    return (
                      <span key={name} className="inline-flex items-center gap-2">
                        {crest && <img src={crest} alt="" className="h-6 w-6 object-contain" />}
                        {displayAnswerLabel(name)}
                      </span>
                    );
                  })}
                </div>
              )}
              {market.description && <Description text={market.description} />}
              {market.approvedBy && <p className="mt-2 text-[15px] text-white/60">{t('adminReview.row.approved', { user: market.approvedBy, date: date(market.approvedAt) })}</p>}
              {market.rejectedBy && <p className="mt-2 text-[15px] text-white/60">{t('adminReview.row.rejected', { user: market.rejectedBy, date: date(market.rejectedAt) })}</p>}
              {market.rejectionReason && <p className="mt-1 text-[15px] text-white/70">{t('adminReview.common.rejectionReason', { reason: market.rejectionReason })}</p>}
              {(market.stewardshipAudits || []).map((audit, index) => (
                <p key={audit.id || index} className="mt-2 text-[15px] text-white/60">
                  {t('adminReview.row.stewardChange', { from: audit.fromStewardUsername, to: audit.toStewardUsername, date: date(audit.createdAt) })}
                  {audit.reason ? ` · ${audit.reason}` : ''}
                </p>
              ))}
            </div>
            {actions && <div>{actions(market)}</div>}
          </li>
        );
      })}
    </RowList>
  );
};
