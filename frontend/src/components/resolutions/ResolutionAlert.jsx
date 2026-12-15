import React from 'react';
import { Flag } from "lucide-react";
import { getResolvedText, getResultCssClass } from '../../utils/labelMapping';

const ResolutionAlert = ({ isResolved, resolutionResult, market }) => {
  if (!isResolved) return null;

  return (
    <div
      role='status'
      className='mb-4 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-white/70'
    >
      <div className='flex items-center'>
        <Flag className='mr-3 h-5 w-5 shrink-0 text-white/70' aria-hidden='true' />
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
