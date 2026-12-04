import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";
import { Input } from "../../ui/Input";
import AuthCard, { AuthError, AuthNote, AuthLink } from "../AuthCard";
import {
  establePasswordReset, estableErrorKey, isValidEstablePassword,
} from "../../../api/estableAuth";

const RESEND_LOCK_SECONDS = 180;

// Guardians ID (Estable) password reset: email -> code -> new password -> done.
const ForgotPasswordModal = ({ isOpen, onClose, onSwitchToLogin }) => {
  const { t } = useTranslation();
  const [step, setStep]         = useState("email"); // email | code | password | done
  const [email, setEmail]       = useState("");
  const [code, setCode]         = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm]   = useState("");
  const [error, setError]       = useState("");
  const [info, setInfo]         = useState("");
  const [loading, setLoading]   = useState(false);
  const [resendAt, setResendAt] = useState(0);

  if (!isOpen) return null;

  const reset = () => {
    setStep("email"); setCode(""); setPassword(""); setConfirm(""); setError(""); setInfo("");
  };
  const close = () => { reset(); onClose(); };
  const toLogin = () => { reset(); onSwitchToLogin(); };

  const run = async (fn) => {
    setError(""); setInfo(""); setLoading(true);
    try { await fn(); }
    catch (err) { setError(t(estableErrorKey(err))); }
    finally { setLoading(false); }
  };

  const sendCode = () => run(async () => {
    await establePasswordReset.requestCode(email.trim());
    setResendAt(Date.now() + RESEND_LOCK_SECONDS * 1000);
    setStep("code");
  });

  const submitEmail = (e) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setError(t("auth.register.invalidEmail")); return; }
    sendCode();
  };

  const submitCode = (e) => {
    e.preventDefault();
    run(async () => {
      await establePasswordReset.validateCode(email.trim(), code);
      setStep("password");
    });
  };

  const resend = () => {
    const wait = Math.ceil((resendAt - Date.now()) / 1000);
    if (wait > 0) { setError(t("auth.register.resendWait", { seconds: wait })); return; }
    run(async () => {
      await establePasswordReset.requestCode(email.trim());
      setResendAt(Date.now() + RESEND_LOCK_SECONDS * 1000);
      setInfo(t("auth.register.codeResent"));
    });
  };

  const submitPassword = (e) => {
    e.preventDefault();
    if (!isValidEstablePassword(password)) { setError(t("auth.register.passwordRules")); return; }
    if (password !== confirm) { setError(t("auth.register.passwordMismatch")); return; }
    run(async () => {
      await establePasswordReset.reset(email.trim(), code, password);
      setStep("done");
    });
  };

  return (
    <AuthCard onClose={close} closeLabel={t("auth.forgotPassword.close")}>
      {step === "email" && (
        <form onSubmit={submitEmail} className="flex flex-col gap-5">
          <AuthNote>{t("auth.forgotPassword.instructions")}</AuthNote>
          <Input type="email" placeholder={t("auth.forgotPassword.emailPlaceholder")} value={email}
            onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          <AuthError>{error}</AuthError>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" loading={loading} withArrow>
              {t("auth.forgotPassword.send")}
            </Button>
          </div>
        </form>
      )}

      {step === "code" && (
        <form onSubmit={submitCode} className="flex flex-col gap-5">
          <AuthNote>{t("auth.register.codeSent", { email: email.trim() })}</AuthNote>
          <Input type="text" inputMode="numeric" placeholder={t("auth.register.codePlaceholder")} value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 5))}
            autoComplete="one-time-code" autoFocus />
          <AuthError>{error}</AuthError>
          {info && <p className="text-center text-sm text-green-300">{info}</p>}
          <div className="flex justify-end">
            <Button type="submit" variant="primary" loading={loading} disabled={code.length !== 5} withArrow>
              {t("auth.register.confirmBtn")}
            </Button>
          </div>
          <AuthLink onClick={resend}>{t("auth.register.resendCode")}</AuthLink>
        </form>
      )}

      {step === "password" && (
        <form onSubmit={submitPassword} className="flex flex-col gap-5">
          <AuthNote>{t("auth.forgotPassword.newPasswordTitle")}</AuthNote>
          <div className="flex flex-col gap-3">
            <Input type="password" placeholder={t("auth.forgotPassword.newPasswordPlaceholder")} value={password}
              onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" autoFocus />
            <Input type="password" placeholder={t("auth.register.confirmPasswordPlaceholder")} value={confirm}
              onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
            <p className="text-white/70 text-xs px-1">{t("auth.register.passwordRules")}</p>
          </div>
          <AuthError>{error}</AuthError>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" loading={loading} withArrow>
              {t("auth.forgotPassword.save")}
            </Button>
          </div>
        </form>
      )}

      {step === "done" && (
        <div className="flex flex-col gap-5">
          <AuthNote>{t("auth.forgotPassword.success")}</AuthNote>
          <div className="flex justify-end">
            <Button variant="primary" onClick={toLogin} withArrow>{t("auth.register.goToLogin")}</Button>
          </div>
        </div>
      )}

      {step !== "done" && (
        <AuthLink onClick={toLogin}>{t("auth.forgotPassword.backToLogin")}</AuthLink>
      )}
    </AuthCard>
  );
};

export default ForgotPasswordModal;
