"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { ALLERGENS, ApiError, DIETS, api, count, dishes, rupees, setLoggedOutHandler, type Cart, type City, type Me } from "@/lib/api";
import Auth from "./Auth";
import CartPage from "./CartPage";
import Chat, { type ChatBus } from "./Chat";
import Dialog from "./Dialog";
import Home from "./Home";
import Restaurant from "./Restaurant";
import { StoreContext, type Store } from "./store";

// loaded only when opened, so the first screen stays small
const Profile = dynamic(() => import("./Profile"), { ssr: false });
const Orders = dynamic(() => import("./Orders"), { ssr: false });
const Track = dynamic(() => import("./Track"), { ssr: false });

const route = () => location.hash.slice(1) || "home";

export default function App() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);   // undefined = still loading
  const [cart, setCart] = useState<Cart | null>(null);
  const [city, setCity] = useState<City | null>(null);
  const [page, setPage] = useState("home");
  const [q, setQ] = useState("");
  const [genieOpen, setGenieOpen] = useState(false);
  const [ask, setAsk] = useState<{ id: string; name: string } | null>(null);
  const [note, setNote] = useState({ text: "", n: 0 });
  const [offline, setOffline] = useState("");
  const chat = useRef<ChatBus>({ send() {}, forget() {} });

  const loadCity = useCallback(() => { api<City>("GET", "/city").then(setCity).catch(() => setCity(null)); }, []);
  const start = useCallback(async () => {
    setOffline("");
    try {
      const r = await fetch("/api/me");
      if (r.status === 401) return setMe(null);
      if (!r.ok) throw new Error();
      setMe(await r.json());
      setCart(await api<Cart>("GET", "/cart"));
      loadCity();
    } catch { setOffline("Twiggy is not answering. Check your connection and try again."); }
  }, [loadCity]);

  useEffect(() => {
    setLoggedOutHandler(() => setMe(null));
    const on = () => { setPage(route()); scrollTo(0, 0); if (innerWidth < 1000) setGenieOpen(false); };
    on(); addEventListener("hashchange", on); start();
    return () => removeEventListener("hashchange", on);
  }, [start]);

  const toast = useCallback((text: string) => setNote(n => ({ text, n: n.n + 1 })), []);
  useEffect(() => {
    if (!note.text) return;
    const t = setTimeout(() => setNote(n => ({ ...n, text: "" })), 2200);
    return () => clearTimeout(t);
  }, [note.n]);  // eslint-disable-line react-hooks/exhaustive-deps

  // Every cart change forgets the chat's preview, so a bare "yes" can never order an old one.
  // Returns true when saved, false when the cart has another restaurant, null for any other refusal (shown as a message).
  const write = async (body: object) => {
    chat.current.forget();
    try { await api("POST", "/cart/items", body); return true; }
    catch (e) {
      const err = e as ApiError;
      if (err.code === "DIFFERENT_RESTAURANT") return false;
      toast(err.message); return null;
    } finally { api<Cart>("GET", "/cart").then(setCart).catch(() => {}); }
  };
  const add = async (dish_id: string, name: string, replace = false) => {
    const ok = await write({ dish_id, quantity: 1, mode: "add", replace_cart: replace });
    if (ok === false) setAsk({ id: dish_id, name });
    if (ok) toast(name + " added to your cart");
  };
  const change = (dish_id: string, quantity: number) => { write({ dish_id, quantity: Math.max(0, quantity), mode: "set" }); };
  const logout = async () => { await api("POST", "/auth/logout").catch(() => {}); setMe(null); setCart(null); location.hash = ""; };

  if (offline) return <main className="center"><p role="alert">{offline}</p><button className="btn" onClick={start}>Try again</button></main>;
  if (!me) return <Auth onIn={start} checking={me === undefined} />;   // one component, so the picture stays while the login check runs

  const store: Store = {
    me, setMe: m => { setMe(m); chat.current.forget(); loadCity(); }, cart, setCart, city, add, change, toast, logout,
    go: h => { location.hash = h; },
    genie: { open: text => { setGenieOpen(true); if (text) chat.current.send(text); }, forget: () => chat.current.forget() },
  };
  const n = count(cart), [name, ...rest] = page.split("-"), arg = rest.join("-");
  const bar = n > 0 && <a className="btn bar-btn" href="#cart"><span>{dishes(n)}, {rupees(cart!.total)}</span><span>Review order</span></a>;
  const search = (v: string) => { setQ(v); if (name !== "home") location.hash = "home"; };
  const here = (...names: string[]) => (names.includes(name) ? "page" as const : undefined);

  return (
    <StoreContext.Provider value={store}>
      <div className={"app" + (genieOpen ? " go" : "")}>
        <header id="top">
          <div className="w">
            <a className="logo" href="#home">Genie</a>
            <a className="loc" href="#profile"><b>{me.address || "Add your address"}</b><span className="soft">{me.city}</span></a>
            <label className="find">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="9" cy="9" r="6.3" /><path d="M14 14l4 4" /></svg>
              <input type="search" value={q} onChange={e => search(e.target.value)} aria-label="Search dishes or restaurants" placeholder="Search dishes or restaurants" />
            </label>
            <nav aria-label="Main">
              <a href="#orders" aria-current={here("orders", "track")}>Orders</a>
              <a href="#profile" aria-current={here("profile")}>Profile</a>
              <a href="#cart" aria-current={here("cart")}>Cart <span className="n" key={n}>{n}</span></a>
            </nav>
          </div>
        </header>
        <div id="rules" aria-label="Your food rules">
          <div className="w">
            <span><i className={"mark " + (me.diet === "nonveg" ? "nonveg" : me.diet === "eggetarian" ? "egg" : "veg")} aria-hidden="true" />{DIETS[me.diet]}</span>
            {me.allergens.map(a => <span key={a}>No {(ALLERGENS[a] || a).toLowerCase()}</span>)}
            {me.budget ? <span>{rupees(me.budget)} budget</span> : null}
            <a className="txt" href="#profile">Edit food rules</a>
            <span className="soft quiet">Unsafe dishes are already hidden</span>
          </div>
        </div>

        <main id="v" key={page}>
          {name === "r" ? <Restaurant id={arg} />
            : name === "cart" ? <CartPage />
            : name === "track" ? <Track id={Number(arg)} />
            : name === "orders" ? <Orders />
            : name === "profile" ? <Profile />
            : <Home q={q} />}
        </main>
        <footer><div className="w">Photos are for illustration. Unsafe dishes are hidden by Twiggy's server, not by the AI.</div></footer>

        {!genieOpen && <button className="fab" onClick={() => setGenieOpen(true)}>Ask Genie</button>}
        {(name === "home" || name === "r") && bar && <div className="cart-bar">{bar}</div>}
        <nav className="tabs" aria-label="Main">
          <a href="#home" aria-current={here("home")}><svg viewBox="0 0 24 24"><path d="M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" /></svg>Home</a>
          <button onClick={() => setGenieOpen(true)}><svg viewBox="0 0 24 24"><path d="M4 5h16v11H11l-5 4v-4H4z" /></svg>Genie</button>
          <a href="#cart" aria-current={here("cart")}><svg viewBox="0 0 24 24"><path d="M5 8h14l-1 13H6zM9 8V6a3 3 0 016 0v2" /></svg>Cart<span className="n" key={n}>{n}</span></a>
          <a href="#orders" aria-current={here("orders", "track")}><svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" /></svg>Orders</a>
          <a href="#profile" aria-current={here("profile")}><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21c1-5 4-7 8-7s7 2 8 7" /></svg>Profile</a>
        </nav>

        <aside className="genie" hidden={!genieOpen} aria-label="Chat with Genie">
          <div className="gh"><h2>Genie</h2><button className="txt" onClick={() => setGenieOpen(false)}>Close</button></div>
          <Chat bus={chat} />
          {bar && <div className="gb">{bar}</div>}
        </aside>

        <div className={"toast" + (note.text ? " on" : "")} role="status">{note.text}</div>
        {ask && (
          <Dialog label="Start a new cart?" onClose={() => setAsk(null)} className="ask">
            <h2>Start a new cart?</h2>
            <p>Your cart has dishes from another restaurant. One order can come from one restaurant only.</p>
            <div className="row">
              <button className="btn line" onClick={() => setAsk(null)}>Keep my cart</button>
              <button className="btn" onClick={() => { const a = ask; setAsk(null); add(a.id, a.name, true); }}>Start new</button>
            </div>
          </Dialog>
        )}
      </div>
    </StoreContext.Provider>
  );
}
