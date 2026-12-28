import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useHistory } from 'react-router-dom';
import { useAuth } from '../../helpers/AuthContent';
import { getEndofDayDateTime } from '../../components/utils/dateTimeTools/FormDateTimeTools';
import DatetimeSelector from '../../components/datetimeSelector/DatetimeSelector';
import EmojiPickerInput from '../../components/inputs/EmojiPicker';
import { USER_CREDIT_REFRESH_EVENT } from '../../components/utils/userFinanceTools/FetchUserCredit';
import { apiRequest, authenticatedApiRequest } from '../../api/httpClient';
import { listMarketTags } from '../../api/marketTagsApi';
import { createMarketGroup } from '../../api/marketsApi';
import { LPF_CLUBS, getFlag } from '../../helpers/countryFlags';
import MarketTagChips from '../../components/markets/MarketTagChips';
import Navbar from '../../components/navbar/Navbar';
import Footer from '../../components/footer/Footer';
import { TopGlow } from '../../components/ui/BlueGlow';

const GlassCard = ({ children, className = '' }) => (
  <section className={`border-t border-white/[0.06] pt-6 ${className}`}>
    {children}
  </section>
);

const INPUT_CLASS =
  'w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-[15px] text-white placeholder-white/30 focus:border-white/25 focus:outline-none';

const ErrorBanner = ({ msg }) => msg ? (
  <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{msg}</div>
) : null;

const SuccessBanner = ({ msg }) => msg ? (
  <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">{msg}</div>
) : null;

const TeamSelect = ({ id, label, placeholder, value, onChange, exclude }) => {
  const crest = getFlag(value);
  return (
    <div>
      <label htmlFor={id} className="block text-[13px] font-medium text-white/70 mb-2">{label}</label>
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center">
          {crest
            ? <img src={crest} alt="" className="h-10 w-10 object-contain" />
            : <span className="h-9 w-9 rounded-full border border-dashed border-white/15" />}
        </span>
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={INPUT_CLASS}
          style={{ colorScheme: 'dark' }}
        >
          <option value="" className="bg-[#0b0f1a]">{placeholder}</option>
          {LPF_CLUBS.filter((club) => club !== exclude).map((club) => (
            <option key={club} value={club} className="bg-[#0b0f1a]">{club}</option>
          ))}
        </select>
      </div>
    </div>
  );
};

function TestAdminCreate() {
  const { t } = useTranslation();
  const [questionTitle, setQuestionTitle] = useState('');
  const [description, setDescription] = useState('');
  const [resolutionDateTime, setResolutionDateTime] = useState(getEndofDayDateTime());
  const [yesLabel, setYesLabel] = useState('');
  const [noLabel, setNoLabel] = useState('');
  const [marketType, setMarketType] = useState('binary');
  const [answerLabels, setAnswerLabels] = useState(['', '']);
  const [homeTeam, setHomeTeam] = useState('');
  const [awayTeam, setAwayTeam] = useState('');
  const [autoApproveAnswerAdditions, setAutoApproveAnswerAdditions] = useState(false);
  const [error, setError] = useState('');
  const [createdMarket, setCreatedMarket] = useState(null);
  const [marketCreationCost, setMarketCreationCost] = useState(null);
  const [multipleChoicePolicy, setMultipleChoicePolicy] = useState({
    addAnswerCost: 2,
    softAnswerReviewThreshold: 12,
    hardAnswerSafetyCap: 50,
  });
  const [marketTags, setMarketTags] = useState([]);
  const [selectedTagSlugs, setSelectedTagSlugs] = useState([]);
  const { username } = useAuth();
  const history = useHistory();

  const createMarketReasonMessages = {
    USER_NOT_APPROVED: t('createMarket.errors.USER_NOT_APPROVED'),
    AUTHORIZATION_DENIED: t('createMarket.errors.AUTHORIZATION_DENIED'),
    INSUFFICIENT_BALANCE: t('createMarket.errors.INSUFFICIENT_BALANCE'),
    VALIDATION_FAILED: t('createMarket.errors.VALIDATION_FAILED'),
    INVALID_REQUEST: t('createMarket.errors.INVALID_REQUEST'),
  };

  useEffect(() => {
    document.title = t('createMarket.pageTitle');
    let ignore = false;
    const loadSetup = async () => {
      try {
        const setup = await apiRequest('/v0/setup');
        const cost = setup?.marketincentives?.createMarketCost;
        if (!ignore && cost !== undefined && cost !== null) setMarketCreationCost(cost);
        const groupPolicy = setup?.marketincentives?.multipleChoiceBinary;
        if (!ignore && groupPolicy) setMultipleChoicePolicy((c) => ({ ...c, ...groupPolicy }));
      } catch {}
    };
    loadSetup();
    return () => { ignore = true; };
  }, []);

  useEffect(() => {
    let ignore = false;
    const loadTags = async () => {
      try {
        const data = await listMarketTags();
        if (!ignore) setMarketTags(data.tags || []);
      } catch {
        if (!ignore) setMarketTags([]);
      }
    };
    loadTags();
    return () => { ignore = true; };
  }, []);

  const toggleTagSlug = (slug) => {
    setSelectedTagSlugs((current) => {
      if (current.includes(slug)) return current.filter((v) => v !== slug);
      if (current.length >= 5) { setError(t('createMarket.maxTagsError')); return current; }
      setError('');
      return [...current, slug];
    });
  };

  const updateAnswerLabel = (index, value) => {
    setAnswerLabels((current) => current.map((label, i) => (i === index ? value : label)));
  };

  const addAnswerLabel = () => {
    setAnswerLabels((current) => {
      const hardCap = multipleChoicePolicy.hardAnswerSafetyCap || 50;
      if (current.length >= hardCap) { setError(t('createMarket.maxAnswersError', { max: hardCap })); return current; }
      setError('');
      return [...current, ''];
    });
  };

  const removeAnswerLabel = (index) => {
    setAnswerLabels((current) => current.length <= 2 ? current : current.filter((_, i) => i !== index));
  };

  const validateAnswerLabels = () => {
    const trimmedLabels = answerLabels.map((l) => l.trim()).filter(Boolean);
    if (trimmedLabels.length < 2) return { error: t('createMarket.minAnswersError'), labels: [] };
    const hardCap = multipleChoicePolicy.hardAnswerSafetyCap || 50;
    if (trimmedLabels.length > hardCap) return { error: t('createMarket.maxAnswersError', { max: hardCap }), labels: [] };
    const seen = new Set();
    for (const label of trimmedLabels) {
      if (label.length > 160) return { error: t('createMarket.labelTooLong'), labels: [] };
      const key = label.toLowerCase();
      if (seen.has(key)) return { error: t('createMarket.labelsNotUnique'), labels: [] };
      seen.add(key);
    }
    return { error: '', labels: trimmedLabels };
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setCreatedMarket(null);

    const trimmedYesLabel = yesLabel.trim();
    const trimmedNoLabel = noLabel.trim();

    if (marketType === 'binary') {
      if (trimmedYesLabel && (trimmedYesLabel.length < 1 || trimmedYesLabel.length > 20)) { setError(t('createMarket.yesLabelError')); return; }
      if (trimmedNoLabel && (trimmedNoLabel.length < 1 || trimmedNoLabel.length > 20)) { setError(t('createMarket.noLabelError')); return; }
    }

    let isoDateTime = resolutionDateTime;
    if (resolutionDateTime) {
      const dateTime = new Date(resolutionDateTime);
      if (!isNaN(dateTime.getTime())) isoDateTime = dateTime.toISOString();
      else { setError(t('createMarket.invalidDateTime')); return; }
      if (dateTime.getTime() <= Date.now()) { setError(t('createMarket.dateInPast')); return; }
    }

    try {
      if (marketType === 'group' || marketType === 'match') {
        let groupData;
        if (marketType === 'match') {
          if (!homeTeam || !awayTeam) { setError(t('createMarket.teamsRequired')); return; }
          if (!isoDateTime) { setError(t('createMarket.invalidDateTime')); return; }
          // "Draw" is the stored label; the UI shows it translated.
          groupData = {
            questionTitle: `${homeTeam} vs ${awayTeam}`, description,
            resolutionDateTime: isoDateTime, startsAt: isoDateTime,
            answerLabels: [homeTeam, awayTeam, 'Draw'], tagSlugs: selectedTagSlugs,
          };
        } else {
          const validation = validateAnswerLabels();
          if (validation.error) { setError(validation.error); return; }
          groupData = {
            questionTitle, description, resolutionDateTime: isoDateTime,
            answerLabels: validation.labels, tagSlugs: selectedTagSlugs, autoApproveAnswerAdditions,
          };
        }
        const responseData = await createMarketGroup(groupData, {
          reasonMessages: createMarketReasonMessages,
          fallbackMessage: t('createMarket.creationFailed'),
        });
        window.dispatchEvent(new Event(USER_CREDIT_REFRESH_EVENT));
        const firstChildMarketId = responseData?.answers?.[0]?.marketId;
        if (firstChildMarketId) { history.push(`/markets/${firstChildMarketId}`); return; }
        setCreatedMarket(responseData?.group || responseData);
        return;
      }

      const marketData = {
        questionTitle, description, outcomeType: 'BINARY', resolutionDateTime: isoDateTime,
        initialProbability: 0.5, creatorUsername: username, isResolved: false,
        utcOffset: new Date().getTimezoneOffset(),
        yesLabel: trimmedYesLabel || 'YES', noLabel: trimmedNoLabel || 'NO',
        tagSlugs: selectedTagSlugs,
      };

      const responseData = await authenticatedApiRequest('/v0/markets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(marketData),
        reasonMessages: createMarketReasonMessages,
        fallbackMessage: t('createMarket.creationFailed'),
      });

      window.dispatchEvent(new Event(USER_CREDIT_REFRESH_EVENT));
      if (String(responseData.status || '').toLowerCase() === 'proposed') {
        const proposalCost = responseData.proposalCost ?? marketCreationCost;
        setCreatedMarket(responseData);
        history.push('/profile?tab=Proposed%20Markets', { proposedMarket: responseData, marketCreationCost: proposalCost });
        return;
      }
      history.push(`/markets/${responseData.id}`);
    } catch (err) {
      setError(err.message || t('createMarket.creationFailed'));
    }
  };

  return (
    <div className="min-h-screen bg-[#050811] relative overflow-x-hidden">
      {/* Light coming down from the top edge */}
      <div className="relative">
      <TopGlow />
      <Navbar />

      <div className="relative z-10 max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8 min-h-screen">
        {/* Header */}
        <div className="mb-8">
          <p className="text-[13px] font-medium text-white/50 mb-2">{t('createMarket.eyebrow')}</p>
          <h1 className="text-3xl sm:text-4xl font-bold text-white">{t('createMarket.heading')}</h1>
          <p className="mt-2 text-[15px] text-white/55 max-w-2xl">{t('createMarket.description')}</p>
        </div>

        {/* Proposal cost */}
        <GlassCard className="mb-8 border-t-0 pt-0">
          <p className="text-[13px] font-medium text-white/70">{t('createMarket.proposalCost')}</p>
          <p className="mt-1 text-2xl font-bold text-white">
            {marketCreationCost === null ? t('createMarket.loading') : t('createMarket.credits', { cost: marketCreationCost })}
          </p>
          <p className="mt-2 text-sm text-gray-400">
            {t('createMarket.proposalCostDesc')}
          </p>
          {marketType === 'group' && (
            <p className="mt-2 text-sm text-gray-400">
              {t('createMarket.groupCostDesc', { cost: multipleChoicePolicy.addAnswerCost ?? 0 })}
            </p>
          )}
        </GlassCard>

        <form onSubmit={handleSubmit} className="flex flex-col gap-8">
          {/* Market type */}
          <GlassCard>
            <p className="text-sm font-semibold text-white">{t('createMarket.marketType')}</p>
            <p className="mt-1 text-xs text-gray-400">
              {t('createMarket.marketTypeDesc')}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setMarketType('match')}
                className={`flex flex-col justify-start rounded-xl border p-4 text-left transition ${
                  marketType === 'match'
                    ? 'border-white/40 bg-white/[0.06] text-white'
                    : 'border-white/[0.08] text-white/70 hover:border-white/20'
                }`}
              >
                <span className="block text-sm font-semibold">{t('createMarket.match')}</span>
                <span className="mt-1 block text-xs text-gray-400">{t('createMarket.matchDesc')}</span>
              </button>
              <button
                type="button"
                onClick={() => setMarketType('binary')}
                className={`flex flex-col justify-start rounded-xl border p-4 text-left transition ${
                  marketType === 'binary'
                    ? 'border-white/40 bg-white/[0.06] text-white'
                    : 'border-white/[0.08] text-white/70 hover:border-white/20'
                }`}
              >
                <span className="block text-sm font-semibold">{t('createMarket.binaryMarket')}</span>
                <span className="mt-1 block text-xs text-gray-400">{t('createMarket.binaryMarketDesc')}</span>
              </button>
              <button
                type="button"
                onClick={() => setMarketType('group')}
                className={`flex flex-col justify-start rounded-xl border p-4 text-left transition ${
                  marketType === 'group'
                    ? 'border-white/40 bg-white/[0.06] text-white'
                    : 'border-white/[0.08] text-white/70 hover:border-white/20'
                }`}
              >
                <span className="block text-sm font-semibold">{t('createMarket.multipleChoiceGroup')}</span>
                <span className="mt-1 block text-xs text-gray-400">
                  {t('createMarket.multipleChoiceGroupDesc')}
                </span>
              </button>
            </div>
          </GlassCard>

          {/* Question title: a match builds its own from the teams */}
          {marketType === 'match' ? (
            <GlassCard>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TeamSelect
                  id="match-home-team"
                  label={t('createMarket.homeTeam')}
                  placeholder={t('createMarket.chooseTeam')}
                  value={homeTeam}
                  onChange={setHomeTeam}
                  exclude={awayTeam}
                />
                <TeamSelect
                  id="match-away-team"
                  label={t('createMarket.awayTeam')}
                  placeholder={t('createMarket.chooseTeam')}
                  value={awayTeam}
                  onChange={setAwayTeam}
                  exclude={homeTeam}
                />
              </div>
            </GlassCard>
          ) : (
          <GlassCard>
            <label htmlFor="market-question-title" className="block text-[13px] font-medium text-white/70 mb-2">
              {t('createMarket.questionTitle')}
            </label>
            <EmojiPickerInput
              id="market-question-title"
              type="text"
              value={questionTitle}
              onChange={(e) => setQuestionTitle(e.target.value)}
              placeholder={t('createMarket.questionPlaceholder')}
              className={INPUT_CLASS}
            />
          </GlassCard>
          )}

          {/* Description */}
          <GlassCard>
            <label htmlFor="market-description" className="block text-[13px] font-medium text-white/70 mb-2">
              {t('createMarket.descriptionLabel')}
            </label>
            <EmojiPickerInput
              id="market-description"
              type="textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('createMarket.descriptionPlaceholder')}
              className={`${INPUT_CLASS} h-32 resize-y`}
            />
          </GlassCard>

          {/* Market tags */}
          {marketTags.length > 0 && (
            <GlassCard>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-white">{t('createMarket.marketTags')}</p>
                  <p className="mt-1 text-xs text-gray-400">
                    {t('createMarket.marketTagsDesc')}
                  </p>
                </div>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-gray-300">
                  {t('createMarket.tagsSelected', { count: selectedTagSlugs.length })}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {marketTags.map((tag) => {
                  const selected = selectedTagSlugs.includes(tag.slug);
                  return (
                    <button
                      key={tag.slug}
                      type="button"
                      onClick={() => toggleTagSlug(tag.slug)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                        selected
                          ? 'border-white/60 bg-white/10 text-white'
                          : 'border-white/[0.12] text-white/70 hover:border-white/30'
                      }`}
                    >
                      {selected ? '\u2713 ' : ''}{tag.displayName || tag.slug}
                    </button>
                  );
                })}
              </div>
              <MarketTagChips
                tags={marketTags.filter((tag) => selectedTagSlugs.includes(tag.slug))}
                className="mt-3"
              />
            </GlassCard>
          )}

          {/* Binary labels / Group answers */}
          {marketType === 'match' ? null : marketType === 'binary' ? (
            <>
              <GlassCard>
                <p className="text-[13px] font-medium text-white/70 mb-3">{t('createMarket.outcomeLabels')}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="market-yes-label" className="block text-sm font-medium text-gray-300 mb-1">{t('createMarket.yesLabel')}</label>
                    <EmojiPickerInput
                      id="market-yes-label"
                      type="text"
                      value={yesLabel}
                      onChange={(e) => setYesLabel(e.target.value)}
                      placeholder={t('createMarket.yesPlaceholder')}
                      maxLength={20}
                      className={INPUT_CLASS}
                    />
                    <p className="text-xs text-gray-500 mt-1">{t('createMarket.yesLabelDesc')}</p>
                  </div>
                  <div>
                    <label htmlFor="market-no-label" className="block text-sm font-medium text-gray-300 mb-1">{t('createMarket.noLabel')}</label>
                    <EmojiPickerInput
                      id="market-no-label"
                      type="text"
                      value={noLabel}
                      onChange={(e) => setNoLabel(e.target.value)}
                      placeholder={t('createMarket.noPlaceholder')}
                      maxLength={20}
                      className={INPUT_CLASS}
                    />
                    <p className="text-xs text-gray-500 mt-1">{t('createMarket.noLabelDesc')}</p>
                  </div>
                </div>
                {(yesLabel.trim() || noLabel.trim()) && (
                  <div className="mt-4 rounded-lg border border-white/10 bg-white/5 p-3">
                    <p className="text-[13px] font-medium text-white/70 mb-2">{t('createMarket.preview')}</p>
                    <div className="flex items-center gap-3">
                      <span className="rounded-lg bg-emerald-500/20 border border-emerald-500/30 px-3 py-1 text-sm font-semibold text-emerald-300">
                        {yesLabel.trim() || 'YES'}
                      </span>
                      <span className="text-gray-500 text-sm">{t('createMarket.vs')}</span>
                      <span className="rounded-lg bg-rose-500/20 border border-rose-500/30 px-3 py-1 text-sm font-semibold text-rose-300">
                        {noLabel.trim() || 'NO'}
                      </span>
                    </div>
                  </div>
                )}
              </GlassCard>
            </>
          ) : (
            <GlassCard>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-white">{t('createMarket.answerOptions')}</p>
                  <p className="mt-1 text-xs text-gray-400">
                    {t('createMarket.answerOptionsDesc')}
                  </p>
                </div>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-gray-300">
                  {t('createMarket.answersCount', { count: answerLabels.length, max: multipleChoicePolicy.hardAnswerSafetyCap || 50 })}
                </span>
              </div>
              {answerLabels.length >= (multipleChoicePolicy.softAnswerReviewThreshold || 12) && (
                <div className="mb-3 rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  {t('createMarket.largeAnswerWarning')}
                </div>
              )}
              <div className="flex flex-col gap-3">
                {answerLabels.map((answerLabel, index) => (
                  <div key={`answer-${index}`} className="flex gap-2">
                    <EmojiPickerInput
                      id={`market-answer-label-${index}`}
                      type="text"
                      value={answerLabel}
                      onChange={(e) => updateAnswerLabel(index, e.target.value)}
                      placeholder={t('createMarket.answerPlaceholder', { number: index + 1 })}
                      maxLength={160}
                      className={INPUT_CLASS}
                    />
                    <button
                      type="button"
                      onClick={() => removeAnswerLabel(index)}
                      disabled={answerLabels.length <= 2}
                      className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm font-semibold text-gray-300 transition hover:border-rose-400/50 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {t('createMarket.remove')}
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={addAnswerLabel}
                className="mt-3 rounded-full border border-white/15 px-4 py-2 text-sm font-medium text-white/85 transition hover:border-white/30"
              >
                {t('createMarket.addAnswer')}
              </button>
              <div className="mt-4 flex flex-col gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-emerald-200">{t('createMarket.autoApproveTitle')}</p>
                  <p className="mt-1 text-xs text-emerald-200/70">
                    {t('createMarket.autoApproveDesc')}
                  </p>
                </div>
                <button
                  type="button"
                  aria-pressed={autoApproveAnswerAdditions}
                  onClick={() => setAutoApproveAnswerAdditions((c) => !c)}
                  className={`relative inline-flex h-8 w-16 shrink-0 items-center rounded-full border transition ${
                    autoApproveAnswerAdditions
                      ? 'border-emerald-400 bg-emerald-600'
                      : 'border-white/20 bg-white/10'
                  }`}
                >
                  <span
                    className={`inline-block h-6 w-6 transform rounded-full bg-white transition ${
                      autoApproveAnswerAdditions ? 'translate-x-8' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </GlassCard>
          )}

          {/* Resolution date */}
          <GlassCard>
            <DatetimeSelector
              id="market-resolution-date-time"
              variant="dark"
              label={t(marketType === 'match' ? 'createMarket.startsAt' : 'createMarket.resolutionDateTime')}
              value={resolutionDateTime}
              onChange={(e) => setResolutionDateTime(e.target.value)}
              className="w-full"
            />
          </GlassCard>

          {/* Error / Success */}
          <ErrorBanner msg={error} />

          {createdMarket && (
            <GlassCard>
              <p className="text-[13px] font-medium text-white/70">{t('createMarket.proposedMarketCreated')}</p>
              <h2 className="mt-2 text-lg font-semibold text-white">{createdMarket.questionTitle}</h2>
              <div className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                <p><span className="text-gray-400">{t('createMarket.marketId')}</span> <span className="font-mono text-white">{createdMarket.id}</span></p>
                <p><span className="text-gray-400">{t('createMarket.status')}</span> <span className="font-mono text-white">{createdMarket.status}</span></p>
              </div>
              <p className="mt-3 text-sm text-gray-400">
                {t('createMarket.proposedNotTradable')}
              </p>
            </GlassCard>
          )}

          {/* Submit */}
          <button
            type="submit"
            className="h-12 w-full rounded-full bg-white text-[15px] font-medium text-[#0b0f1a] transition-transform hover:scale-[1.01]"
          >
            {t(marketType === 'group' ? 'createMarket.createMarketGroup' : marketType === 'match' ? 'createMarket.createMatch' : 'createMarket.createMarketBtn')}
          </button>
        </form>
      </div>
      </div>

      <Footer />
    </div>
  );
}

export default TestAdminCreate;
