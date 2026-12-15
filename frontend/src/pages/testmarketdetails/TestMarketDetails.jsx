import React, { useEffect } from 'react';
import { House, Search, SearchX } from "lucide-react";
import { Link, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMarketDetails } from '../../hooks/useMarketDetails';
import { useAuth } from '../../helpers/AuthContent';
import Navbar from '../../components/navbar/Navbar';
import Footer from '../../components/footer/Footer';
import TestMarketDetailsLayout from '../../components/testmarketdetails/TestMarketDetailsLayout';

const TestMarketDetails = () => {
  const { t } = useTranslation();
  const { username, usertype, moderatorStatus } = useAuth();
  const { details, error, isLoggedIn, token, refetchData, currentProbability } = useMarketDetails();
  const { marketId } = useParams();
  const location = useLocation();
  const statePreview = location.state?.preview;
  const preview = statePreview && String(statePreview.id) === String(marketId) ? statePreview : null;

  useEffect(() => {
    if (error) {
      document.title = `${t('notFound.marketNotFound', 'Market not found')} | Guardians Predictions`;
    } else if (details?.market?.questionTitle) {
      document.title = `${details.market.questionTitle} | Guardians Predictions`;
    }
  }, [details?.market?.questionTitle, error, t]);

  if (error) return (
    <div className="bg-primary-background min-h-screen pb-16">
      <Navbar />
      <div className="relative z-10 flex flex-col items-center justify-center px-6 py-32 text-center min-h-[60vh]">
        <h1
          className="text-[100px] sm:text-[130px] font-extrabold leading-none tracking-tight"
          style={{
            background: 'linear-gradient(135deg, rgba(156,201,241,0.9), rgba(81,173,246,0.5))',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}
        >
          404
        </h1>
        <div className="mt-4 mb-6">
          <SearchX size={48} className="text-white/30" />
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-white mb-3">
          {t('notFound.marketNotFound', 'Market not found')}
        </h2>
        <p className="text-white/50 text-base sm:text-lg max-w-md mb-10">
          {t('notFound.marketDescription', "This market doesn't exist or may have been removed.")}
        </p>
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <Link
            to="/"
            className="flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold text-white transition-all duration-200 hover:scale-105"
            style={{
              background: 'linear-gradient(135deg, #1d3a5f, #2a5298)',
              border: '1px solid rgba(156,201,241,0.3)',
            }}
          >
            <House size={16} />
            {t('notFound.goHome', 'Go Home')}
          </Link>
          <Link
            to="/new-markets"
            className="flex items-center gap-2 px-6 py-3 rounded-full border border-white/20 text-sm font-semibold text-white/70 hover:text-white hover:border-white/40 transition-all duration-200 hover:scale-105"
          >
            <Search size={16} />
            {t('notFound.browseMarkets', 'Browse Markets')}
          </Link>
        </div>
      </div>
      <Footer />
    </div>
  );

  // Render right away: the card's preview (when we came from one) fills the
  // header, skeletons cover the rest until the market loads.
  if (!details) {
    return (
      <TestMarketDetailsLayout
        skeleton
        marketId={marketId}
        preview={preview}
        username={username}
        isLoggedIn={isLoggedIn}
        token={token}
      />
    );
  }

  return (
    <TestMarketDetailsLayout
      preview={preview}
      market={details.market}
      creator={details.creator}
      numUsers={details.numUsers}
      totalVolume={details.totalVolume}
      currentProbability={currentProbability}
      probabilityChanges={details.probabilityChanges}
      marketId={details.market.id}
      username={username}
      usertype={usertype}
      moderatorStatus={moderatorStatus}
      isLoggedIn={isLoggedIn}
      token={token}
      refetchData={refetchData}
    />
  );
};

export default TestMarketDetails;
