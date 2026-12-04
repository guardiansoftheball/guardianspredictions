import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";
import { Input } from "../../ui/Input";
import AuthCard, { AuthError, AuthNote, AuthLink } from "../AuthCard";
import {
  estableAuth, estableErrorKey, isValidEstablePassword, isValidEstableName,
} from "../../../api/estableAuth";

const RESEND_LOCK_SECONDS = 180;

// Registers a Guardians ID (Estable) account: details -> email code -> done.
// The predict user is created on the first login.
const RegisterModal = ({ isOpen, onClose, onSwitchToLogin }) => {
  const { t } = useTranslation();
  const [step, setStep]           = useState("form"); // form | code | done
  const [email, setEmail]         = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName]   = useState("");
  const [password, setPassword]   = useState("");
  const [confirm, setConfirm]     = useState("");
  const [accepted, setAccepted]   = useState(false);
  const [code, setCode]           = useState("");
  const [error, setError]         = useState("");
  const [info, setInfo]           = useState("");
  const [loading, setLoading]     = useState(false);
  const [resendAt, setResendAt]   = useState(0);

  if (!isOpen) return null;

  const reset = () => {
    setStep("form"); setPassword(""); setConfirm(""); setCode("");
    setError(""); setInfo(""); setAccepted(false);
  };
  const close = () => { reset(); onClose(); };
  const toLogin = () => { reset(); onSwitchToLogin(); };

  const run = async (fn) => {
    setError(""); setInfo(""); setLoading(true);
    try { await fn(); }
    catch (err) { setError(t(estableErrorKey(err))); }
    finally { setLoading(false); }
  };

  const validateForm = () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return t("auth.register.invalidEmail");
    if (!isValidEstableName(firstName) || !isValidEstableName(lastName)) return t("auth.register.invalidName");
    if (!isValidEstablePassword(password)) return t("auth.register.passwordRules");
    if (password !== confirm) return t("auth.register.passwordMismatch");
    if (!accepted) return t("auth.register.mustAccept");
    return "";
  };

  const submitForm = (e) => {
    e.preventDefault();
    const invalid = validateForm();
    if (invalid) { setError(invalid); return; }
    run(async () => {
      await estableAuth.register(email.trim(), password, firstName.trim(), lastName.trim());
      setResendAt(Date.now() + RESEND_LOCK_SECONDS * 1000);
      setStep("code");
    });
  };

  const submitCode = (e) => {
    e.preventDefault();
    run(async () => {
      await estableAuth.confirmEmail(email.trim(), code);
      setStep("done");
    });
  };

  const resend = () => {
    const wait = Math.ceil((resendAt - Date.now()) / 1000);
    if (wait > 0) { setError(t("auth.register.resendWait", { seconds: wait })); return; }
    run(async () => {
      await estableAuth.resendConfirmation(email.trim());
      setResendAt(Date.now() + RESEND_LOCK_SECONDS * 1000);
      setInfo(t("auth.register.codeResent"));
    });
  };

  return (
    <AuthCard onClose={close} closeLabel={t("auth.register.close")}>
      {step === "form" && (
        <form onSubmit={submitForm} className="flex flex-col gap-5">
          <div className="flex flex-col gap-3">
            <Input type="email" placeholder={t("auth.register.emailPlaceholder")} value={email}
              onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            <div className="flex gap-3">
              <Input type="text" placeholder={t("auth.register.firstNamePlaceholder")} value={firstName}
                onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" />
              <Input type="text" placeholder={t("auth.register.lastNamePlaceholder")} value={lastName}
                onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" />
            </div>
            <Input type="password" placeholder={t("auth.register.passwordPlaceholder")} value={password}
              onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
            <Input type="password" placeholder={t("auth.register.confirmPasswordPlaceholder")} value={confirm}
              onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
            <p className="text-white/70 text-xs px-1">{t("auth.register.passwordRules")}</p>
            <label className="flex items-start gap-2 text-white/90 text-sm px-1 cursor-pointer">
              <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-1" />
              <span>
                {t("auth.register.acceptPrefix")}{" "}
                <a href="https://guardiansid.io/terms" target="_blank" rel="noreferrer" className="underline">{t("auth.register.terms")}</a>
                {" "}{t("auth.register.and")}{" "}
                <a href="https://guardiansid.io/privacy" target="_blank" rel="noreferrer" className="underline">{t("auth.register.privacy")}</a>
              </span>
            </label>
          </div>
          <AuthError>{error}</AuthError>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" loading={loading} withArrow>
              {t("auth.register.signUpBtn")}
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

      {step === "done" && (
        <div className="flex flex-col gap-5">
          <AuthNote>{t("auth.register.success")}</AuthNote>
          <div className="flex justify-end">
            <Button variant="primary" onClick={toLogin} withArrow>{t("auth.register.goToLogin")}</Button>
          </div>
        </div>
      )}

      {step !== "done" && (
        <AuthLink onClick={toLogin}>{t("auth.register.alreadyHaveAccount")}</AuthLink>
      )}
    </AuthCard>
  );
};

export default RegisterModal;
