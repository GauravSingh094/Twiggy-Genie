"use client";
import { useEffect, useState } from "react";
import { STAGES, api, rupees, type Order } from "@/lib/api";
import { Failed, Loading } from "./ui";

const TITLE: Record<string, string> = { PLACED: "Your order is placed", ACCEPTED: "The restaurant accepted your order", PREPARING: "Your food is being cooked",
  OUT_FOR_DELIVERY: "Your food is on the way", DELIVERED: "Delivered. Enjoy your food!", CANCELLED: "Order cancelled" };

// Live steps: the server sends a new status over /events and ends the stream when the order is delivered or cancelled.
export default function Track({ id }: { id: number }) {
  const [o, setO] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const load = () => { setError(""); api("GET", `/orders/${id}`).then(r => setO(r.orders[0])).catch(e => setError(e.message)); };
  useEffect(load, [id]);  // eslint-disable-line react-hooks/exhaustive-deps
  const live = !!o && !["DELIVERED", "CANCELLED"].includes(o.status);
  useEffect(() => {
    if (!live) return;
    const es = new EventSource(`/api/orders/${id}/events`);
    es.addEventListener("status", e => setO(JSON.parse((e as MessageEvent).data)));
    es.onerror = () => { if (es.readyState === EventSource.CLOSED) setNote("Live updates stopped. Reload to refresh."); };
    return () => es.close();
  }, [id, live]);

  if (error) return <div className="w pg"><Failed text={error} retry={load} /><a href="#orders" className="b">All orders</a></div>;
  if (!o) return <div className="w pg"><Loading text={`Loading order ${id}…`} /></div>;
  const done = o.timeline.map(t => t.status);
  const cancel = async () => { setNote(""); try { setO((await api("POST", `/orders/${id}/cancel`)).orders[0]); } catch (e) { setNote((e as Error).message); } };
  return (
    <div className="w pg">
      <h1 aria-live="polite">{TITLE[o.status] ?? o.status}</h1>
      <div className="two">
        <div className="box">
          {o.status === "CANCELLED" ? <p>This order was cancelled. You were not charged.</p> :
            <ol aria-label="Order progress">{STAGES.map(([k, v]) =>
              <li key={k} className={"st" + (done.includes(k) ? " ok" : "")} aria-current={o.status === k ? "step" : undefined}><b>{v}</b></li>)}</ol>}
          <p className="soft small" role="status">{note}</p>
        </div>
        <div className="box">
          <h2>Order {o.order_id}</h2>
          <p className="soft">{o.restaurant}, about {o.eta_minutes} minutes</p>
          {o.items.map(i => <div className="ci" key={i.dish_id}><div>{i.quantity} × {i.name}</div><b>{rupees(i.price * i.quantity)}</b></div>)}
          <div className="tot"><span>Total</span><span>{rupees(o.total)}</span></div>
          {o.status === "PLACED" || o.status === "ACCEPTED"
            ? <button className="btn line wide" onClick={cancel}>Cancel order</button>
            : <a className="btn line wide" href="#home">Order something else</a>}
        </div>
      </div>
    </div>
  );
}
