"use client";
import { useEffect, useState } from "react";
import { SPICE, allergenWords, api, baseName, rupees, vegWord, type Dish } from "@/lib/api";
import CartBox from "./CartBox";
import { useStore } from "./store";
import { AddButton, Failed, Loading, Photo, Rate, VegMark } from "./ui";

type Menu = { restaurant_id: string; name: string; cuisine: string; open_hours: string; dishes: Dish[]; hidden: Record<string, number> };

export default function Restaurant({ id }: { id: string }) {
  const { me, city } = useStore();
  const [m, setM] = useState<Menu | null | string>(null);
  const load = () => { setM(null); api<Menu>("GET", `/restaurants/${encodeURIComponent(id)}/menu`).then(setM).catch(e => setM(e.message)); };
  useEffect(load, [id, me]);  // eslint-disable-line react-hooks/exhaustive-deps

  if (typeof m === "string") return <div className="w pg"><a href="#home" className="b">All restaurants</a><Failed text={m} retry={load} /></div>;
  if (!m) return <div className="w pg"><Loading text="Loading the menu…" /></div>;

  const shop = city?.restaurants.find(s => s.restaurant_id === id);
  const hidden = Object.values(m.hidden).reduce((a, b) => a + b, 0);
  const groups = [...new Set(m.dishes.map(d => baseName(d.name)))].sort();
  return (
    <div className="w menu">
      <div>
        <a href="#home" className="b">All restaurants</a>
        <div className="sh">
          <h1>{m.name}</h1>
          <p>{m.cuisine} restaurant in {me.city}</p>
          <dl>
            {shop && <div><dt>Rating</dt><dd><Rate value={shop.rating} /></dd></div>}
            {m.dishes.length > 0 && <div><dt>Fastest dish</dt><dd>{Math.min(...m.dishes.map(d => d.eta_minutes))} min</dd></div>}
            <div><dt>Hours</dt><dd>{m.open_hours}</dd></div>
            <div><dt>Safe for you</dt><dd>{m.dishes.length} of {m.dishes.length + hidden} dishes</dd></div>
          </dl>
        </div>
        {!m.dishes.length && <p className="state soft">No dish here fits your food rules. Try another restaurant.</p>}
        {groups.map(g => (
          <section className="grp" key={g}>
            <Photo name={g} />
            <div>
              {m.dishes.filter(d => baseName(d.name) === g).sort((a, b) => b.rating - a.rating).map(d => (
                <div className="it" key={d.id} data-id={d.id}>
                  <div>
                    <h3><VegMark type={d.veg_type} /> {d.name}</h3>
                    <p>{vegWord(d.veg_type)}, {SPICE[d.spice_level].toLowerCase()}, {d.eta_minutes} min{d.jain_friendly ? ", Jain friendly" : ""}</p>
                    <p>{allergenWords(d.allergens)}</p>
                  </div>
                  <div className="it-end">
                    <span className="row"><Rate value={d.rating} /><span className="pr">{rupees(d.price)}</span></span>
                    <AddButton id={d.id} name={d.name} />
                  </div>
                </div>))}
            </div>
          </section>))}
      </div>
      <aside className="box side"><CartBox review /></aside>
    </div>
  );
}
