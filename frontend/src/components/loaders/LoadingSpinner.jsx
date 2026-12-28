import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import './LoadingSpinner.css';

// The three pieces of the Guardians mark (same paths as public/favicon.svg).
const PIECES = [
  'M223.996 397.207H0L113.733 182.477L433.326 0L223.996 397.207Z',
  'M428.741 466.194L65.02 700L275.69 296.462H518.537L428.741 466.194Z',
  'M552.454 670.388C596.949 670.388 633.018 634.176 633.018 589.506C633.018 544.835 596.949 508.623 552.454 508.623C507.96 508.623 471.89 544.835 471.89 589.506C471.89 634.176 507.96 670.388 552.454 670.388Z',
];

// Quick loads finish before this, so the logo does not flash.
const SHOW_AFTER_MS = 200;

/** Loading state: the logo lights up piece by piece. */
const LoadingSpinner = ({ size = 48, className = 'h-64' }) => {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => setVisible(true), SHOW_AFTER_MS);
    return () => window.clearTimeout(timeoutId);
  }, []);

  return (
    <div role="status" className={`logo-loader flex items-center justify-center ${className}`}>
      <svg viewBox="0 0 634 700" height={size} width={(size * 634) / 700} fill="#9CC9F1" aria-hidden="true" className={visible ? '' : 'invisible'}>
        {PIECES.map((path) => <path key={path} d={path} className="logo-loader__piece" />)}
      </svg>
      <span className="sr-only">{t('common.loading')}</span>
    </div>
  );
};

export default LoadingSpinner;
