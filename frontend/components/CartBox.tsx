"use client";
import { rupees } from "@/lib/api";
import { useStore } from "./store";
import { AddButton } from "./ui";

export default function CartBox({ review = false }: { review?: boolean }) {
  const { cart } = useStore();
  if (!cart) return <p className="soft" aria-busy="true">Loading your cart…</p>;
  if (!cart.items.length) return <><h2>Your cart</h2><p className="soft">It’s empty. Add a dish to start.</p></>;
  return (
    <>
      <h2>Your cart</h2>
      {cart.items.map(i => (
        <div className="ci" key={i.dish_id}>
          <div><b>{i.name}</b><br />{rupees(i.price * i.quantity)}</div>
          <AddButton id={i.dish_id} name={i.name} />
        </div>))}
      <div className="tot"><span>Total</span><span>{rupees(cart.total)}</span></div>
      {cart.max_total != null && <p className="soft small">Price limit for this order: {rupees(cart.max_total)}</p>}
      {review && <a className="btn wide" href="#cart">Review order</a>}
    </>
  );
}
