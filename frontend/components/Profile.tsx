"use client";
import { useState } from "react";
import { api, type Me } from "@/lib/api";
import ProfileFields, { readProfile } from "./ProfileFields";
import { useStore } from "./store";

export default function Profile() {
  const { me, setMe, logout, toast } = useStore();
  const [error, setError] = useState("");
  const [token, setToken] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setError(""); setBusy(true);
    try { setMe(await api<Me>("PUT", "/me", readProfile(e.currentTarget))); toast("Food rules saved"); } catch (err) { setError((err as Error).message); }
    setBusy(false);
  };
  const make = async () => { setNote(""); try { setToken((await api("POST", "/me/token")).token); } catch (e) { setNote((e as Error).message); } };
  const cancel = async () => { setToken(""); try { const r = await api("DELETE", "/me/token"); setNote(`${r.cancelled} tokens cancelled.`); } catch (e) { setNote((e as Error).message); } };
  const copy = async () => { try { await navigator.clipboard.writeText(token); setNote("Copied."); } catch { setNote("Copy failed. Select the token and copy it."); } };

  return (
    <div className="w pg">
      <h1>Your profile</h1>
      <div className="two">
        <form className="box stack" onSubmit={save}>
          <h2>Food rules</h2>
          <p className="soft">Signed in as {me.email}</p>
          <ProfileFields me={me} key={JSON.stringify(me)} />
          <p className="error" role="alert">{error}</p>
          <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save food rules"}</button>
        </form>
        <div className="box">
          <h2>Use Genie in Claude or Cursor</h2>
          <p className="gap">Create a private token, then paste it into the app as a bearer token. You’ll see it once.</p>
          <div className="row wrap"><button className="btn line" onClick={make}>Create token</button><button className="btn line" onClick={cancel}>Cancel all tokens</button></div>
          {token && <div className="token"><code>{token}</code><button className="btn line" onClick={copy}>Copy</button></div>}
          <p className="soft small" role="status">{note}</p>
          <hr />
          <button className="btn line wide" onClick={logout}>Log out</button>
        </div>
      </div>
    </div>
  );
}
