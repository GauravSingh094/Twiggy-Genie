"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import ProfileFields, { readProfile } from "./ProfileFields";
import { HeroPicture } from "./ui";

const Brand = () => (
  <div className="L">
    <span className="logo gold-text">Genie</span>
    <h1>Food that fits<br />your rules.</h1>
    <HeroPicture />
  </div>
);

export default function Auth({ onIn, checking }: { onIn: () => void; checking?: boolean }) {
  const [signingUp, setSigningUp] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget, login = { email: (f.email as HTMLInputElement).value, password: (f.password as HTMLInputElement).value };
    setError(""); setBusy(true);
    try {
      await api("POST", signingUp ? "/auth/signup" : "/auth/login", signingUp ? { ...login, ...readProfile(f) } : login);
      scrollTo(0, 0);                                  // home starts at the top, not where the long sign-up form was
      onIn();
    } catch (err) { setError((err as Error).message); setBusy(false); }
  };

  return (
    <main className="log">
      <Brand />
      {checking ? <p className="soft state" aria-busy="true">Opening Twiggy…</p> :
      <form onSubmit={submit}>
        <h2>{signingUp ? "Create your account" : "Welcome back"}</h2>
        <p className="soft">{signingUp ? "Tell us what you can eat once. Genie only shows dishes that fit." : "Tell Genie what you feel like. It finds safe dishes and asks before it orders."}</p>
        <label className="fld">Email <input name="email" type="email" autoComplete="email" required /></label>
        <label className="fld">Password <input name="password" type="password" minLength={8} required autoComplete={signingUp ? "new-password" : "current-password"} /></label>
        {signingUp && <ProfileFields />}
        <p className="error" role="alert">{error}</p>
        <button className="btn" disabled={busy}>{busy ? "Please wait…" : signingUp ? "Create account" : "Log in"}</button>
        <button type="button" className="txt" onClick={() => { setSigningUp(!signingUp); setError(""); }}>
          {signingUp ? "I already have an account" : "New here? Create an account"}
        </button>
      </form>}
    </main>
  );
}
