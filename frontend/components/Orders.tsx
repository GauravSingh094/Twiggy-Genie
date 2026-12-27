"use client";
import { useEffect, useState } from "react";
import { STAGES, api, rupees, type Order } from "@/lib/api";
import { Failed, Loading } from "./ui";

export default function Orders() {
  const [list, setList] = useState<Order[] | null>(null);
  const [error, setError] = useState("");
  const load = () => { setError(""); api<Order[]>("GET", "/orders").then(setList).catch(e => setError(e.message)); };
  useEffect(load, []);
  return (
    <div className="w pg">
      <h1>Your orders</h1>
      {error ? <Failed text={error} retry={load} />
        : !list ? <Loading text="Loading your orders…" />
        : !list.length ? <div className="box"><h2>No orders yet</h2><p className="soft gap">Your orders and live tracking will show here.</p><a className="btn" href="#home">Find food</a></div>
        : list.map(o => (
          <a className="box row sp order-row" key={o.order_id} href={"#track-" + o.order_id}>
            <div><h3>{o.restaurant}</h3><p className="soft">Order {o.order_id}, {o.items.map(i => `${i.quantity} × ${i.name}`).join(", ")}</p></div>
            <div className="end"><b>{rupees(o.total)}</b><p>{o.status === "CANCELLED" ? "Cancelled" : STAGES.find(([k]) => k === o.status)?.[1] ?? o.status}</p></div>
          </a>))}
    </div>
  );
}
