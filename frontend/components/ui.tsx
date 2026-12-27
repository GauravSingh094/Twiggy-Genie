"use client";
import { useState } from "react";
import { rupees, slug, vegWord, type CardDish } from "@/lib/api";
import { useStore } from "./store";

// A dish photo found by its base name. A missing photo shows a plain block, never another dish's photo.
export function Photo({ name, className = "", eager = false }: { name: string; className?: string; eager?: boolean }) {
  const [missing, setMissing] = useState(false);
  if (missing) return <div className={"photo none " + className} aria-hidden="true" />;
  return <div className={"photo " + className}><img src={`/food/${slug(name)}.webp`} alt="" width={480} height={480}
    loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setMissing(true)} /></div>;
}

export const VegMark = ({ type }: { type: string }) => <i className={"mark " + type} role="img" aria-label={vegWord(type)} />;
export const Rate = ({ value }: { value: number }) => <span className="rate" aria-label={`Rated ${value.toFixed(1)} of 5`}>{value.toFixed(1)}</span>;

// "Add", then minus, number, plus once the dish is in the cart
export function AddButton({ id, name }: { id: string; name: string }) {
  const { cart, add, change } = useStore();
  const line = cart?.items.find(i => i.dish_id === id);
  if (!line) return <button className="add" onClick={() => add(id, name)} aria-label={"Add " + name}>Add</button>;
  return (
    <span className="qty">
      <button onClick={() => change(id, line.quantity - 1)} aria-label={"One less " + name}>−</button>
      <b aria-label={`${line.quantity} in cart`}>{line.quantity}</b>
      <button onClick={() => change(id, line.quantity + 1)} aria-label={"One more " + name}>+</button>
    </span>
  );
}

export function DishCard({ d }: { d: CardDish }) {
  return (
    <article className="dish" data-id={d.id}>
      <Photo name={d.name} />
      <h3><VegMark type={d.veg_type} /> {d.name}</h3>
      <p className="soft">{d.restaurant}</p>
      <p className="row"><Rate value={d.rating} />{d.eta_minutes} min</p>
      <div className="row sp"><span className="pr">{rupees(d.price)}</span><AddButton id={d.id} name={d.name} /></div>
    </article>
  );
}

// the dosa picture: a small one on phones, never both
export const HeroPicture = ({ alt = "" }: { alt?: string }) => (
  <picture>
    <source media="(max-width: 700px)" srcSet="/food/hero-phone.webp" />
    <img src="/food/hero.webp" alt={alt} width={442} height={424} fetchPriority="high" />
  </picture>
);

export const Loading = ({ text }: { text: string }) => <p className="soft state" aria-busy="true">{text}</p>;
export const Failed = ({ text, retry }: { text: string; retry: () => void }) =>
  <p className="state" role="alert">{text} <button className="txt" onClick={retry}>Try again</button></p>;
