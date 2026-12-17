import React from "react";
import ReactDOM from "react-dom";

// Shared glass card used by the auth modals.
const AuthCard = ({ onClose, closeLabel = "Close", children }) =>
  ReactDOM.createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#618FC7]/10 backdrop-blur-md">
      <div className="relative flex flex-col gap-5 w-[516px] max-w-[95vw] max-h-[95vh] overflow-y-auto rounded-[28px] border border-white/30 bg-white/20 px-6 py-8 sm:rounded-[41px] sm:px-14 sm:py-12 shadow-2xl backdrop-blur-xl">
        <button
          onClick={onClose}
          className="absolute right-5 top-5 opacity-70 hover:opacity-100 transition-opacity"
          aria-label={closeLabel}
        >
          <img src="/icons/icon-close.svg" alt={closeLabel} className="h-[18px] w-[18px]" />
        </button>
        <div className="flex justify-center mb-2">
          <img src="/guardiansPredictionLogo.svg" alt="Guardians Predictions" className="h-16 w-auto" />
        </div>
        {children}
      </div>
    </div>,
    document.getElementById("modal-root")
  );

export const AuthError = ({ children }) =>
  children ? <p className="text-center text-sm text-red-300">{children}</p> : null;

export const AuthNote = ({ children }) => (
  <p className="text-center text-white/90 text-[16px]">{children}</p>
);

export const AuthLink = ({ onClick, children }) => (
  <div className="flex justify-center">
    <button
      type="button"
      onClick={onClick}
      className="text-white/95 text-[16px] underline hover:text-white transition-colors"
    >
      {children}
    </button>
  </div>
);

export default AuthCard;
