import React from 'react';
import { getResolvedText, getResultCssClass } from '../../utils/labelMapping';

const ResolutionAlert = ({ isResolved, resolutionResult, market }) => {
  if (!isResolved) return null;

  return (
    <div
      role='status'
      className='mb-4 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-white/70'
    >
      <div className='flex items-center'>
        <svg
          className='mr-3 h-5 w-5 shrink-0 text-white/70'
          aria-hidden='true'
          fill='none'
          viewBox='0 0 24 24'
          stroke='currentColor'
        >
          <path
            strokeLinecap='round'
            strokeLinejoin='round'
            strokeWidth={2}
            d='M4 21V4m0 0h11l-1.5 4L15 12H4'
          />
        </svg>
        <div>
          <p className='text-sm font-semibold text-white'>Market Resolved</p>
          <p className='text-sm'>
            This market has been resolved as{' '}
            <strong className='text-white'>
              {market ? getResolvedText(resolutionResult, market).replace('Resolved ', '') : resolutionResult}
            </strong>
          </p>
        </div>
      </div>
    </div>
  );
};

export default ResolutionAlert;
