"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { login, register } from "../../lib/services/auth";
import { useI18n } from "../../lib/i18n/I18nProvider";
import { apiUrl } from "../../lib/config/api";

type AuthMode = "login" | "register";

export default function LoginPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    const oauthError = new URLSearchParams(window.location.search).get("oauth_error");
    if (oauthError === "cancelled") setError(t("oauthCancelled"));
    if (oauthError === "account_conflict") setError(t("oauthAccountConflict"));
  }, [t]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setIsSubmitting(true);

    try {
      if (mode === "register") {
        await register({ email, password });
        setSuccess(t("accountCreated"));
        setMode("login");
        setPassword("");
      } else {
        await login({ email, password });
        router.push("/");
      }
    } catch (submissionError) {
      const message = submissionError instanceof Error ? submissionError.message : "";
      if (message.includes("already registered")) setError(t("emailRegistered"));
      else if (message.includes("Invalid email")) setError(t("invalidCredentials"));
      else if (message === "API unavailable." || submissionError instanceof TypeError) setError(t("apiUnavailable"));
      else setError(t("genericError"));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <Link className="auth-brand" href="/">foco.</Link>
        <p className="eyebrow">{t("studyRoutine")}</p>
        <h1 id="auth-title">{mode === "login" ? t("welcomeBack") : t("createAccount")}</h1>
        <p className="auth-description">
          {mode === "login" ? t("continueStudy") : t("createStudy")}
        </p>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label htmlFor="auth-email">{t("email")}</label>
          <input id="auth-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
          <label htmlFor="auth-password">{t("password")}</label>
          <input id="auth-password" type="password" minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"} required value={password} onChange={(event) => setPassword(event.target.value)} />
          <button className="primary-action auth-submit" disabled={isSubmitting} type="submit">
            {isSubmitting ? t("wait") : mode === "login" ? t("login") : t("create")}
          </button>
        </form>

        <div className="auth-divider"><span>{t("or")}</span></div>
        <a className="google-auth-button" href={apiUrl("/auth/google/login")}>
          <span className="google-mark" aria-hidden="true">G</span>
          {t("continueGoogle")}
        </a>

        {error && <p className="auth-feedback error" role="alert">{error}</p>}
        {success && <p className="auth-feedback success" role="status">{success}</p>}
        <button className="auth-switch" type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(null); setSuccess(null); }}>
          {mode === "login" ? t("noAccountYet") : t("alreadyHaveAccount")}
        </button>
      </section>
    </main>
  );
}
