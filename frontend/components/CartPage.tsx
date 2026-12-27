"use client";
import { useEffect, useState } from "react";
import { ALLERGENS, ApiError, DIETS, api, rupees, type Cart, type Preview } from "@/lib/api";
import CartBox from "./CartBox";
import { useStore } from "./store";
import { Loading } from "./ui";

// Review and confirm. No AI here: preview, one confirm click, and a separate second click when the server asks for one.
export default function CartPage() {
  const { me, cart, setCart, genie, go } = useStore();
  const [p, setP] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [second, setSecond] = useState<{ total: number; reasons: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const key = JSON.stringify(cart?.items);

  useEffect(() => {
    setP(null); setError(""); setSecond(null);
    if (!cart?.items.length) return;
    genie.forget();                                   // a new preview replaces the chat's one
    api<Preview>("POST", "/orders/preview").then(setP).catch(e => setError(e.message));
  }, [key]);  // eslint-disable-line react-hooks/exhaustive-deps

  const place = async (again: boolean) => {
    if (!p) return;
    setBusy(true); setError("");
    try {
      const r = await api("POST", "/orders", { confirmation_id: p.confirmation_id, second_confirmation: again });
      setCart(await api<Cart>("GET", "/cart"));
      go("track-" + r.order_id);
    } catch (e) {
      const err = e as ApiError;
      // only a new click on the second question sends second_confirmation: never automatically
      if (err.code === "SECOND_CONFIRMATION_REQUIRED") setSecond({ total: Number(err.data?.total), reasons: (err.data?.reasons as string[]) ?? [] });
      else setError(err.message);
      setBusy(false);
    }
  };

  if (!cart) return <div className="w pg"><Loading text="Loading your cart…" /></div>;
  if (!cart.items.length) return (
    <div className="w pg"><h1>Review your order</h1>
      <div className="box"><h2>Your cart is empty</h2><p className="soft gap">Pick a restaurant or ask Genie.</p><a className="btn" href="#home">Find food</a></div>
    </div>);

  const rules = [DIETS[me.diet], ...me.allergens.map(a => "no " + (ALLERGENS[a] || a).toLowerCase())].join(", ");
  return (
    <div className="w pg">
      <h1>Review your order</h1>
      <div className="two">
        <div className="box"><CartBox /></div>
        <div className="box">
          {!p && !error ? <Loading text="Checking your order…" /> : p && <>
            <h3>Deliver to</h3><p className="gap">{p.address || "No address yet. Add one in your profile."}</p>
            <h3>Arrives in</h3><p className="gap">About {p.eta_minutes} minutes</p>
            <h3>Food check</h3><p className="gap">{rules}. Every dish passed.</p>
          </>}
          {error && <p className="warn" role="alert">{error}</p>}
          {p && (second ? <>
              <p className="warn">{rupees(second.total)} is above {second.reasons.map(r => r === "ABOVE_2000" ? "the ₹2,000 safety limit" : `your ${rupees(me.budget ?? 0)} budget`).join(" and ")}. Do you still want to order?</p>
              <button className="btn wide" disabled={busy} onClick={() => place(true)}>Yes, order for {rupees(second.total)}</button>
              <button className="txt wide" onClick={() => setSecond(null)}>Go back</button>
            </> : <>
              <button className="btn wide" disabled={busy} onClick={() => place(false)}>{busy ? "Placing your order…" : `Confirm order for ${rupees(p.total)}`}</button>
              <p className="soft small center-text">Nothing is ordered until you confirm.</p>
            </>)}
        </div>
      </div>
    </div>
  );
}
