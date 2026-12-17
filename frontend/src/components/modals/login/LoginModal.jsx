import React, { useState } from "react";
import ReactDOM from "react-dom";
import { useTranslation } from "react-i18next";
import { useHistory } from "react-router-dom";
import { Button } from "../../ui/Button";
import { Input }  from "../../ui/Input";
import { useAuth } from "../../../helpers/AuthContent";
import { estableAuth, estableErrorKey } from "../../../api/estableAuth";

const imgLogo            = "/guardiansPredictionLogo.svg";
const imgIconClose       = "/icons/icon-close.svg";
const imgIconGoogle      = "/icons/icon-google.svg";
const imgIconFacebook    = "/icons/icon-facebook.svg";
const imgIconBinance     = "/icons/icon-binance.svg";
const imgIconGuardiansID = "/icons/icon-guardiansid.svg";

const SSO_PROVIDERS = [
  { icon: imgIconGuardiansID, alt: "Guardians ID" },
  { icon: imgIconBinance,     alt: "Binance"      },
  { icon: imgIconFacebook,    alt: "Facebook"     },
  { icon: imgIconGoogle,      alt: "Google"       },
];

const LoginModal = ({ isOpen, onClose, onLogin, redirectAfterLogin, onSwitchToRegister, onForgotPassword }) => {
  const { t } = useTranslation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError]       = useState("");
  const [loading, setLoading]   = useState(false);
  const [twoFa, setTwoFa]       = useState(null); // { sessionToken, expiresAt }
  const [code, setCode]         = useState("");
  const { loginWithGuardians }  = useAuth();
  const history = useHistory();

  const currentPath = () => history.location.pathname + history.location.search;

  const getPostLoginDestination = (mustChangePassword) => {
    if (mustChangePassword) return "/changepassword";
    const target = redirectAfterLogin || currentPath();
    const isInternal = typeof target === "string" && target.startsWith("/") && !target.startsWith("//");
    return isInternal ? target : "/new-markets";
  };

  const finish = (result) => {
    if (!result?.success) return;
    setTwoFa(null); setCode(""); setPassword("");
    onClose();
    const destination = getPostLoginDestination(result.mustChangePassword);
    if (destination !== currentPath()) history.push(destination);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const id = username.trim();
    try {
      if (twoFa) {
        if (Date.now() > twoFa.expiresAt) {
          setTwoFa(null); setCode("");
          setError(t('auth.errors.TWO_FA_EXPIRED'));
          return;
        }
        const { accessToken } = await estableAuth.login2fa(id, twoFa.sessionToken, code.trim());
        finish(await loginWithGuardians(accessToken));
      } else if (id.includes("@")) {
        // Email -> Guardians ID (Estable) account.
        const res = await estableAuth.login(id, password);
        if (res.twoFa) { setTwoFa(res.twoFa); return; }
        finish(await loginWithGuardians(res.accessToken));
      } else {
        // Plain username -> legacy local account (admin / test users).
        finish(await onLogin(id, password));
      }
    } catch (err) {
      setError(err.code ? t(estableErrorKey(err)) : (err.message || t('auth.login.loginError')));
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return ReactDOM.createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#618FC7]/10 backdrop-blur-md">
      {/* Card */}
      <div className="relative flex flex-col gap-5 w-[516px] max-w-[95vw] rounded-[28px] border border-white/30 bg-white/20 px-6 py-8 sm:rounded-[41px] sm:px-14 sm:py-12 shadow-2xl backdrop-blur-xl">

        {/* Close */}
        <button
          onClick={onClose}
          className="absolute right-5 top-5 opacity-70 hover:opacity-100 transition-opacity"
          aria-label="Close"
        >
          <img src={imgIconClose} alt="close" className="h-[18px] w-[18px]" />
        </button>

        {/* Logo */}
        <div className="flex justify-center mb-2">
          <img src={imgLogo} alt="Guardians Predictions" className="h-16 w-auto" />
        </div>

        {/* Form – wrapping fields + button so Enter submits */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {twoFa ? (
            <div className="flex flex-col gap-3">
              <p className="text-center text-white/90 text-sm">{t('auth.login.twoFaPrompt')}</p>
              <Input
                type="text"
                inputMode="numeric"
                placeholder={t('auth.login.twoFaPlaceholder')}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                autoComplete="one-time-code"
                autoFocus
              />
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <Input
                type="text"
                placeholder={t('auth.login.emailPlaceholder')}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
              />
              <Input
                type="password"
                placeholder={t('auth.login.passwordPlaceholder')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>
          )}

          {/* Error */}
          {error && <p className="text-center text-sm text-red-300">{error}</p>}

          {/* Next */}
          <div className="flex justify-end">
            <Button type="submit" variant="primary" loading={loading} withArrow>
              {t('auth.login.next')}
            </Button>
          </div>
        </form>

        {/* Separator */}
        <div className="flex items-center gap-3">
          <div className="flex-1 border-t border-white/40" />
          <span className="text-white/50 text-[20px]">{t('auth.login.or')}</span>
          <div className="flex-1 border-t border-white/40" />
        </div>

        {/* SSO */}
        <div className="flex justify-center gap-4">
          {SSO_PROVIDERS.map(({ icon, alt }) => (
            <Button
              key={alt}
              variant="glass"
              disabled
              title={t('auth.login.comingSoon', { provider: alt })}
              className="h-[52px] w-[104px] rounded-[16px]"
            >
              {icon && <img src={icon} alt={alt} className="h-[30px] w-[30px] object-contain" />}
            </Button>
          ))}
        </div>

        {/* Sign up */}
        <Button
          variant="glass"
          onClick={onSwitchToRegister}
          className="h-[58px] w-full"
        >
          {t('auth.login.signUp')}
        </Button>

        {/* Forgot password */}
        <div className="flex justify-center">
          <button
            onClick={onForgotPassword}
            className="text-white/95 text-[16px] underline hover:text-white transition-colors"
          >
            {t('auth.login.forgotPassword')}
          </button>
        </div>

      </div>
    </div>,
    document.getElementById("modal-root")
  );
};

export default LoginModal;
