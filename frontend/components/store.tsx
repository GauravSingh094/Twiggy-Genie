"use client";
import { createContext, useContext } from "react";
import type { Cart, City, Me } from "@/lib/api";

// What every page needs. App owns it; pages and the Genie panel read it with useStore().
export type Store = {
  me: Me;
  setMe: (m: Me) => void;
  cart: Cart | null;
  setCart: (c: Cart) => void;
  city: City | null;
  add: (dish_id: string, name: string) => void;          // asks "Start a new cart?" when the server says so
  change: (dish_id: string, quantity: number) => void;   // quantity 0 removes the dish
  go: (hash: string) => void;
  genie: { open: (text?: string) => void; forget: () => void };
  toast: (text: string) => void;
  logout: () => void;
};

export const StoreContext = createContext<Store | null>(null);
export const useStore = () => useContext(StoreContext)!;
