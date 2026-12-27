"use client";
import { useEffect, useRef, useState } from "react";
import { api, baseName, type CardDish, type Search } from "@/lib/api";
import { useStore } from "./store";
import { DishCard, Failed, HeroPicture, Loading, Photo, Rate } from "./ui";

const IDEAS = ["Kuch teekha, 300 ke andar", "Dinner in 20 minutes", "Kuch meetha dikhao"];
const SORTS = [["rating", "Top rated"], ["fast", "Fastest"], ["price", "Lowest price"]] as const;

// safe dishes from a normal search, one per base name, best rated first
const cards = (r: Search, n: number) => {
  const seen = new Set<string>(), out: CardDish[] = [];
  for (const d of (r.restaurants ?? []).flatMap(s => s.dishes.map(x => ({ ...x, restaurant_id: s.restaurant_id, restaurant: s.name }))).sort((a, b) => b.rating - a.rating))
    if (!seen.has(baseName(d.name)) && out.length < n) { seen.add(baseName(d.name)); out.push(d); }
  return out;
};

export default function Home({ q }: { q: string }) {
  const { me, city, genie } = useStore();
  const [cuisine, setCuisine] = useState("");
  const [sort, setSort] = useState<(typeof SORTS)[number][0]>("rating");
  const [fast, setFast] = useState<CardDish[] | null | "error">(null);
  const box = useRef<HTMLInputElement>(null);

  const loadFast = () => { setFast(null); api<Search>("GET", "/restaurants?limit=50&max_eta_minutes=30").then(r => setFast(cards(r, 8))).catch(() => setFast("error")); };
  useEffect(loadFast, [me]);   // eslint-disable-line react-hooks/exhaustive-deps

  if (q.trim()) return <Results q={q.trim()} />;

  const shops = city?.restaurants ?? [];
  const cuisines = [...new Map(shops.map(s => [s.cuisine, s.photo_dish])).entries()].sort();
  const list = shops.filter(s => !cuisine || s.cuisine === cuisine).sort((a, b) =>
    sort === "rating" ? b.rating - a.rating : sort === "fast" ? a.fastest_minutes - b.fastest_minutes : a.lowest_price - b.lowest_price);

  return (
    <>
      <section className="hero">
        <div className="w">
          <div className="hero-text">
            <h1>Tell Genie what you feel like eating</h1>
            <p>{city ? `${city.safe_dishes} of ${city.total_dishes} dishes in ${city.city} fit your food rules right now.` : " "}</p>
            <form className="ask-box" onSubmit={e => { e.preventDefault(); const t = box.current!.value.trim(); box.current!.value = ""; genie.open(t); }}>
              <input ref={box} aria-label="Ask Genie" placeholder="Something spicy under 300" autoComplete="off" maxLength={1000} />
              <button className="btn gold">Ask Genie</button>
            </form>
            {/* an idea only fills the box: no AI request until Ask Genie is pressed */}
            <div className="ideas">{IDEAS.map(i => <button key={i} type="button" onClick={() => { box.current!.value = i; box.current!.focus(); }}>{i}</button>)}</div>
          </div>
          <div className="hero-pic"><HeroPicture alt="Crisp masala dosa with chutney" /></div>
        </div>
      </section>

      <div className="w">
        <section className="s">
          <h2>Pick a cuisine</h2>
          {!city ? <Loading text="Loading cuisines…" /> : (
            <div className="cui">
              {cuisines.map(([c, dish]) => (
                <button key={c} aria-pressed={cuisine === c} onClick={() => { setCuisine(cuisine === c ? "" : c); document.getElementById("rs")?.scrollIntoView({ behavior: "smooth" }); }}>
                  <Photo name={dish} /><b>{c}</b>
                </button>))}
            </div>)}
        </section>

        <section className="s">
          <h2>At your door in 30 minutes</h2>
          {fast === "error" ? <Failed text="These dishes did not load." retry={loadFast} />
            : !fast ? <Loading text="Finding fast dishes…" />
            : !fast.length ? <p className="soft">Nothing safe arrives in 30 minutes right now. Try the restaurants below.</p>
            : <div className="strip">{fast.map(d => <DishCard key={d.id} d={d} />)}</div>}
        </section>

        <section className="s" id="rs">
          <div className="row sp head">
            <h2>{city ? `${list.length} ${cuisine || "open"} restaurants` : "Restaurants"}</h2>
            <div className="fil" role="group" aria-label="Sort">
              {SORTS.map(([k, t]) => <button key={k} aria-pressed={sort === k} onClick={() => setSort(k)}>{t}</button>)}
              {cuisine && <button onClick={() => setCuisine("")}>Show all cuisines</button>}
            </div>
          </div>
          {!city ? <Loading text="Loading restaurants…" />
            : !list.length ? <p className="soft">No open restaurant has dishes that fit your rules. Edit your food rules or ask Genie.</p>
            : <div className="shops">{list.map(s => (
              <a className="shop" key={s.restaurant_id} href={"#r-" + s.restaurant_id}>
                <Photo name={s.photo_dish} />
                <div className="row sp"><h3>{s.name}</h3><Rate value={s.rating} /></div>
                <p>{s.cuisine}, from ₹{s.lowest_price}</p>
                <p className="soft">Fastest dish {s.fastest_minutes} min, {s.safe_dishes} of {s.total_dishes} dishes safe for you</p>
              </a>))}</div>}
        </section>
      </div>
    </>
  );
}

// Search uses the normal API, never the AI
function Results({ q }: { q: string }) {
  const [r, setR] = useState<CardDish[] | null | "error">(null);
  const load = () => {
    setR(null);
    const t = setTimeout(() => api<Search>("GET", "/restaurants?limit=50&query=" + encodeURIComponent(q))
      .then(x => setR((x.restaurants ?? []).flatMap(s => s.dishes.map(d => ({ ...d, restaurant_id: s.restaurant_id, restaurant: s.name }))).slice(0, 24)))
      .catch(() => setR("error")), 250);
    return () => clearTimeout(t);
  };
  useEffect(load, [q]);  // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="w">
      <section className="s">
        {r === "error" ? <Failed text="Search did not work." retry={load} />
          : !r ? <Loading text="Searching…" />
          : <>
            <h2 className="head">{r.length ? `${r.length} safe dishes for “${q}”` : `No safe dish found for “${q}”`}</h2>
            {r.length ? <div className="grid">{r.map(d => <DishCard key={d.id} d={d} />)}</div>
              : <p className="soft">It may not be sold here, or it may not fit your food rules. Ask Genie for something similar.</p>}
          </>}
      </section>
    </div>
  );
}
