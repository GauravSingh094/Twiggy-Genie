// All data comes from the FastAPI server. Nothing about dishes or restaurants lives in the frontend.

export const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
export const ALLERGENS: Record<string, string> = { dairy: "Dairy", gluten: "Gluten", soy: "Soy", peanut: "Peanut", tree_nut: "Tree nuts", egg: "Egg", shellfish: "Shellfish" };
export const DIETS: Record<string, string> = { veg: "Vegetarian", eggetarian: "Veg and egg", jain: "Jain", nonveg: "Non-veg" };
export const TOOLS: Record<string, string> = {
  search_restaurants: "Searching restaurants", get_menu: "Reading the menu", add_to_cart: "Updating your cart", view_cart: "Checking your cart",
  preview_order: "Preparing your order", place_order: "Placing the order", track_order: "Checking the order", cancel_order: "Cancelling the order",
};
export const STAGES: [string, string][] = [["PLACED", "Order placed"], ["ACCEPTED", "Accepted by the restaurant"], ["PREPARING", "Being cooked"], ["OUT_FOR_DELIVERY", "On the way"], ["DELIVERED", "Delivered"]];
export const SPICE = ["Not spicy", "Very mild", "Mild", "Medium", "Spicy", "Very spicy"];

export type Me = { email: string; city: string; address: string; diet: string; allergens: string[]; budget: number | null };
export type Profile = Omit<Me, "email">;
export type Line = { dish_id: string; name: string; price: number; quantity: number };
export type Cart = { items: Line[]; total: number; max_total: number | null; budget: number | null };
export type Dish = { id: string; name: string; price: number; veg_type: string; jain_friendly: boolean; spice_level: number; allergens: string[]; eta_minutes: number; rating: number };
export type Shop = { restaurant_id: string; name: string; cuisine: string; rating: number; open_hours: string; dishes: Dish[] };
export type ShopSummary = { restaurant_id: string; name: string; cuisine: string; rating: number; open_hours: string; total_dishes: number; safe_dishes: number; lowest_price: number; fastest_minutes: number; photo_dish: string };
export type City = { city: string; safe_dishes: number; total_dishes: number; restaurants: ShopSummary[] };
export type CardDish = Dish & { restaurant_id?: string; restaurant: string };
export type Search = { ok: boolean; code: string; message: string; restaurants?: Shop[]; hidden?: Record<string, number>; available_cuisines?: string[] };
export type Preview = { confirmation_id?: string; total: number; eta_minutes: number; address: string; items: Line[]; reasons: string[] };
export type Order = { order_id: number; status: string; restaurant: string; total: number; eta_minutes: number; address: string; timeline: { status: string }[]; items: Line[] };

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string, public data?: Record<string, unknown>) { super(message); }
}

let onLoggedOut = () => {};
export const setLoggedOutHandler = (fn: () => void) => { onLoggedOut = fn; };

export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch("/api" + path, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && !path.startsWith("/auth")) onLoggedOut();
  if (!r.ok) {
    const d = data.detail;
    throw new ApiError(data.message || (Array.isArray(d) ? d.map((x: { msg: string }) => x.msg).join(". ") : d) || "Something went wrong. Try again.", r.status, data.code, data);
  }
  return data;
}

// "Paneer Tikka (Large)" -> "Paneer Tikka". "Veg Thali (Coastal)" keeps its brackets: it is a base name.
export const baseName = (name: string) => name.replace(/ \((Combo|Large|Regular|Special)\)$/, "");
export const slug = (name: string) => baseName(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const vegWord = (t: string) => (t === "veg" ? "Veg" : t === "egg" ? "Egg" : "Non-veg");
export const allergenWords = (a: string[]) => (a.length ? "Contains " + a.map(x => (ALLERGENS[x] || x).toLowerCase()).join(", ") : "No listed allergens");
export const rupees = (n: number) => "₹" + n.toLocaleString("en-IN");

// Reads a server-sent event stream. Same rules as the old web/app.js: blocks are split on a blank line,
// the first line is "event: name" and the rest is "data: json".
export async function* events(r: Response): AsyncGenerator<[string, any]> {
  const reader = r.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += value;
    const parts = buffer.split("\n\n");
    buffer = parts.pop()!;
    for (const part of parts) {
      if (part.startsWith(":")) continue;                // keep-alive comment
      const [first, ...rest] = part.split("\n");
      yield [first.slice(7), JSON.parse(rest.join("\n").slice(6))];
    }
  }
}

export const count = (c: Cart | null) => c?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;
export const dishes = (n: number) => `${n} ${n === 1 ? "dish" : "dishes"}`;
