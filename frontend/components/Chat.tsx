"use client";
import { useEffect, useRef, useState } from "react";
import { TOOLS, api, events, rupees, type Cart, type CardDish, type Preview } from "@/lib/api";
import { useStore } from "./store";
import { AddButton, Photo, Rate } from "./ui";

export type ChatBus = { send: (text: string) => void; forget: () => void };

type Item =
  | { k: "msg"; role: "user" | "assistant"; text: string }
  | { k: "how"; text: string }
  | { k: "warn"; text: string }
  | { k: "cards"; d: CardDish[] }
  | { k: "preview"; p: Preview & { second?: boolean } }
  | { k: "order"; id: number };

const HELLO = "Hi! Tell me what you feel like eating. I only show dishes that fit your food rules.";
const REFUSED = ["ALLERGEN_BLOCKED", "DIET_BLOCKED", "RESTAURANT_CLOSED", "OUT_OF_AREA", "MAX_TOTAL_EXCEEDED", "NOT_FOUND"];
// the server writes to the AI; say it to the person instead
const toUser = (m: string) => m.replace(/the user's/g, "your").replace(" Offer a safe dish.", " Pick a safe dish instead.");

// The Genie panel. Same stream rules as the old web/app.js, and the same last_seen_message_id rules.
export default function Chat({ bus }: { bus: React.RefObject<ChatBus> }) {
  const { setCart } = useStore();
  const [items, setItems] = useState<Item[]>([]);
  const [wait, setWait] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState<"no" | "yes" | "error">("no");
  const [speakOn, setSpeakOn] = useState(false);
  const [listening, setListening] = useState(false);
  const [hasMic, setHasMic] = useState(false);
  const text = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  // The preview the user saw. Empty after a reload, a cart change or a profile change, so a bare "yes" can never order an old one.
  const lastSeen = useRef<number | null>(null);
  const busyRef = useRef(false);

  const add = (...more: Item[]) => setItems(old => [...old, ...more]);
  const dropPreviews = () => setItems(old => old.filter(i => i.k !== "preview"));

  const load = async () => {
    setLoaded("no");
    try {
      const old: { role: "user" | "assistant"; text: string }[] = await api("GET", "/chat");
      lastSeen.current = null;
      setItems(old.length ? old.map(m => ({ k: "msg", role: m.role, text: m.text })) : [{ k: "msg", role: "assistant", text: HELLO }]);
      setLoaded("yes");
    } catch { setLoaded("error"); }
  };

  useEffect(() => { load(); setHasMic(!!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)); }, []);
  useEffect(() => { bus.current = { send, forget: () => { lastSeen.current = null; dropPreviews(); } }; });
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [items, wait]);

  async function send(raw: string) {
    const said = raw.trim();
    if (!said || busyRef.current) return;
    busyRef.current = true; setBusy(true); dropPreviews();
    add({ k: "msg", role: "user", text: said });
    if (text.current) text.current.value = "";
    setWait("Genie is thinking…");
    let reply = false, spoken = "", preview: Preview | null = null, finished = false, cards: CardDish[] = [];
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: said, last_seen_message_id: lastSeen.current }) });
      if (r.status === 401) { location.reload(); return; }
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || "Please try again.");
      lastSeen.current = null;
      for await (const [name, d] of events(r)) {
        if (name === "tool_start") setWait((TOOLS[d.tool] || d.tool) + "…");
        if (name === "tool_end") {
          reply = false;
          if (d.tool === "add_to_cart" && !d.ok && REFUSED.includes(d.code)) add({ k: "warn", text: "I can’t add that. " + toUser(d.message) });
          else add({ k: "how", text: (d.ok ? "✓ " : "• ") + (TOOLS[d.tool] || d.tool) + (d.tool === "search_restaurants" && d.ok ? ": " + d.message : "") });
        }
        if (name === "dishes") cards = d.slice(0, 3);
        if (name === "text") {
          spoken += d;
          if (!reply) { reply = true; add({ k: "msg", role: "assistant", text: d }); }
          else setItems(old => { const last = old[old.length - 1] as Extract<Item, { k: "msg" }>; return [...old.slice(0, -1), { ...last, text: last.text + d }]; });
        }
        if (name === "cart") api<Cart>("GET", "/cart").then(setCart).catch(() => {});
        if (name === "preview") preview = d;
        if (name === "order") add({ k: "order", id: d.order_id });
        if (name === "error") throw new Error(d.message);
        if (name === "done") {
          finished = true;
          if (cards.length) add({ k: "cards", d: cards });
          if (preview && d.waiting_for_yes) add({ k: "preview", p: preview });
          lastSeen.current = d.message_id;
        }
      }
      if (!finished) throw new Error("Connection lost. Your cart is saved. Please send your message again.");
      if (speakOn) speak(spoken);
    } catch (e) {
      add({ k: "msg", role: "assistant", text: (e as Error).message });
      api<Cart>("GET", "/cart").then(setCart).catch(() => {});
    } finally { setWait(""); setBusy(false); busyRef.current = false; }
  }

  const clear = async () => { try { await api("DELETE", "/chat"); } catch { /* the reload below shows the real state */ } load(); };
  const listen = async () => {
    const { startListening } = await import("@/lib/voice");      // voice code loads only when used
    window.speechSynthesis?.cancel();
    setListening(true);
    startListening(heard => { if (text.current) { text.current.value = heard; text.current.focus(); } },
      problem => add({ k: "msg", role: "assistant", text: problem }), () => setListening(false));
  };

  return (
    <>
      <div className="gl" ref={log} aria-live="polite" aria-relevant="additions">
        {loaded === "no" && <p className="how" aria-busy="true">Loading your chat…</p>}
        {loaded === "error" && <p className="warn" role="alert">Your chat did not load. <button className="txt" onClick={load}>Try again</button></p>}
        {items.map((it, n) =>
          it.k === "msg" ? <p key={n} className={it.role === "user" ? "me" : "bot"}>{it.text}</p>
          : it.k === "how" ? <p key={n} className="how">{it.text}</p>
          : it.k === "warn" ? <p key={n} className="warn">{it.text}</p>
          : it.k === "cards" ? <div key={n} className="gcards">{it.d.map(d => (
              <div className="gc" key={d.id} data-id={d.id}>
                <Photo name={d.name} />
                <div><b>{d.name}</b><p>{d.restaurant}, <Rate value={d.rating} /></p><p>{rupees(d.price)}, {d.eta_minutes} min</p></div>
                <AddButton id={d.id} name={d.name} />
              </div>))}</div>
          : it.k === "order" ? <div key={n} className="box order-note"><b>Order {it.id} placed.</b> <a className="txt" href={"#track-" + it.id}>Track it</a></div>
          : <PreviewCard key={n} p={it.p} onYes={() => send("yes")} onNo={() => send("no")} />)}
        {wait && <p className="how thinking">{wait}</p>}
      </div>
      <form className="gf" onSubmit={e => { e.preventDefault(); send(text.current?.value ?? ""); }}>
        {hasMic && <button type="button" className="btn line" onClick={listen} aria-label="Speak your order" disabled={listening}>{listening ? "…" : "Speak"}</button>}
        <input ref={text} maxLength={1000} placeholder="Something spicy under 300" aria-label="Message to Genie" autoComplete="off" />
        <button className="btn" disabled={busy}>Send</button>
      </form>
      <div className="gt">
        <label><input type="checkbox" checked={speakOn} onChange={e => { setSpeakOn(e.target.checked); if (!e.target.checked) window.speechSynthesis?.cancel(); }} /> Read replies aloud</label>
        <button className="txt" onClick={clear} disabled={busy}>Clear chat</button>
      </div>
    </>
  );
}

function PreviewCard({ p, onYes, onNo }: { p: Preview & { second?: boolean }; onYes: () => void; onNo: () => void }) {
  return (
    <div className="box preview">
      {p.second
        ? <p className="warn">Please confirm again. {p.reasons.map(r => r === "ABOVE_2000" ? "This is above ₹2,000." : "This is above your usual budget.").join(" ")}</p>
        : <>{p.items.map(i => <div className="ci" key={i.dish_id}><span>{i.quantity} × {i.name}</span><b>{rupees(i.price * i.quantity)}</b></div>)}
            <p className="soft small">About {p.eta_minutes} minutes to {p.address}</p></>}
      <div className="tot"><span>Total</span><span>{rupees(p.total)}</span></div>
      <div className="row">
        <button className="btn" onClick={onYes}>{p.second ? "Yes, order for " + rupees(p.total) : "Confirm order"}</button>
        <button className="btn line" onClick={onNo}>Not now</button>
      </div>
    </div>
  );
}

function speak(t: string) {
  if (!window.speechSynthesis || !t) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t); u.lang = "en-IN"; speechSynthesis.speak(u);
}
