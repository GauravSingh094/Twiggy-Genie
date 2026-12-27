const $ = s => document.querySelector(s);
const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const ALLERGENS = { dairy: "Dairy", gluten: "Gluten", soy: "Soy", peanut: "Peanut", tree_nut: "Tree nuts", egg: "Egg", shellfish: "Shellfish" };
const DIETS = { veg: "Vegetarian", eggetarian: "Veg and egg", jain: "Jain", nonveg: "Non-veg" };
const TOOLS = { search_restaurants: "Searching restaurants", get_menu: "Reading the menu", add_to_cart: "Updating the cart", view_cart: "Checking the cart",
  preview_order: "Preparing your order", place_order: "Placing the order", track_order: "Checking the order", cancel_order: "Cancelling the order" };
const STAGES = { PLACED: "Placed", ACCEPTED: "Accepted", PREPARING: "Preparing", OUT_FOR_DELIVERY: "On the way", DELIVERED: "Delivered" };
let lastSeen = null, busy = false, signingUp = false;

// text is always set with textContent, so names or replies can never run as HTML
function el(tag, cls, text, ...children) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  e.append(...children);
  return e;
}
function button(text, onclick, cls) { const b = el("button", cls, text); b.type = "button"; b.onclick = onclick; return b; }

async function api(method, path, body) {
  const r = await fetch("/api" + path, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body && JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && !path.startsWith("/auth")) show(false);
  if (!r.ok) {
    const d = data.detail;
    throw new Error(data.message || (Array.isArray(d) ? d.map(x => x.msg).join(". ") : d) || "Something went wrong. Try again.");
  }
  return data;
}

// ---------- profile form (used for sign-up and for editing) ----------
function addFields(box) {
  box.append($("#fields").content.cloneNode(true));
  CITIES.forEach(c => box.querySelector("[name=city]").append(new Option(c)));
  for (const [k, v] of Object.entries(ALLERGENS)) {
    const i = el("input"); i.type = "checkbox"; i.name = "allergens"; i.value = k;
    box.querySelector(".checks").append(el("label", "", null, i, " " + v));
  }
}
function readFields(form) {
  const f = new FormData(form);
  return { city: f.get("city"), address: f.get("address"), diet: f.get("diet"), budget: Number(f.get("budget")) || null,
    allergens: [...f.getAll("allergens"), ...f.get("other").split(",").map(s => s.trim()).filter(Boolean)] };
}
function chips(me) {
  $("#chips").replaceChildren(...[me.city, DIETS[me.diet], ...me.allergens.map(a => "No " + (ALLERGENS[a] || a).toLowerCase()), me.budget && `₹${me.budget} budget`]
    .filter(Boolean).map(t => el("span", "", t)));
}
async function submit(form, fn) {
  const error = form.querySelector(".error"); error.textContent = "";
  try { await fn(); } catch (e) { error.textContent = e.message; }
}

// ---------- login ----------
function setSigningUp(on) {
  signingUp = on;
  $("#authTitle").textContent = on ? "Create your account" : "Order food by chatting";
  $("#authGo").textContent = on ? "Create account" : "Log in";
  $("#authSwitch").textContent = on ? "Have an account? Log in" : "New here? Create an account";
  $("#account").password.autocomplete = on ? "new-password" : "current-password";
  $("#signupFields").replaceChildren();
  if (on) addFields($("#signupFields"));
}
$("#authSwitch").onclick = () => setSigningUp(!signingUp);
$("#account").onsubmit = e => {
  e.preventDefault();
  const f = e.target, login = { email: f.email.value, password: f.password.value };
  submit(f, async () => { await api("POST", signingUp ? "/auth/signup" : "/auth/login", signingUp ? { ...login, ...readFields(f) } : login); f.password.value = ""; await start(); });
};
$("#logout").onclick = async () => { await api("POST", "/auth/logout"); location.reload(); };

function show(inside) { $("#auth").hidden = inside; $("#app").hidden = $("#nav").hidden = !inside; if (!inside) $("#chips").replaceChildren(); }

async function start() {
  const r = await fetch("/api/me");
  if (!r.ok) return show(false);
  show(true); chips(await r.json());
  $("#log").replaceChildren();
  const old = await api("GET", "/chat");
  old.forEach(m => bubble(m.role, m.text));
  lastSeen = null;                        // an old preview is not on screen after a reload, so "yes" must not order it
  if (!old.length) bubble("assistant", "Hi! What would you like to eat? You can say \"order something spicy under 300\" or \"kuch halka veg dikhao\".");
  drawCart(await api("GET", "/cart"));
  $("#text").focus();
}

// ---------- chat ----------
function add(node) { const log = $("#log"); log.append(node); log.scrollTop = log.scrollHeight; return node; }
function bubble(role, text) { return add(el("div", "msg " + role, text)); }

function trace(d) {
  const t = add(el("details", "trace", null, el("summary", "", (d.ok ? "✓ " : "• ") + (TOOLS[d.tool] || d.tool) + (d.tool === "search_restaurants" && d.ok ? ": " + d.message : ""))));
  t.append(el("pre", "", JSON.stringify(d.args, null, 1)));
}
function dropPreviews() { document.querySelectorAll(".preview").forEach(p => p.remove()); }

function drawPreview(p) {
  dropPreviews();
  const box = el("div", "panel preview" + (p.second ? " second" : ""));
  if (p.second) box.append(el("p", "", "Please confirm again. " + p.reasons.map(r => r === "ABOVE_2000" ? "This is above ₹2,000." : "This is above your usual budget.").join(" ")));
  else {
    p.items.forEach(i => box.append(el("div", "row", null, el("span", "", `${i.quantity} × ${i.name}`), el("span", "", "₹" + i.price * i.quantity))));
    box.append(el("p", "muted", `About ${p.eta_minutes} minutes to ${p.address}`));
  }
  box.append(el("p", "big", "₹" + p.total), button(p.second ? "Yes, order for ₹" + p.total : "Confirm order", () => send("yes"), "primary"), button("Not now", () => send("no")));
  add(box);
}

async function send(text) {
  text = text.trim();
  if (!text || busy) return;
  busy = true; $("#send").disabled = true; dropPreviews();
  bubble("user", text); $("#text").value = "";
  const wait = add(el("p", "muted", "Genie is thinking…"));
  let reply = null, said = "", preview = null;
  try {
    const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, last_seen_message_id: lastSeen }) });
    if (r.status === 401) { show(false); return; }
    if (!r.ok) throw new Error((await r.json()).detail || "Please try again.");
    lastSeen = null;
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "", finished = false;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const parts = buffer.split("\n\n"); buffer = parts.pop();
      for (const part of parts) {
        const [first, ...rest] = part.split("\n"), d = JSON.parse(rest.join("\n").slice(6));
        const name = first.slice(7);
        if (name === "tool_start") wait.textContent = (TOOLS[d.tool] || d.tool) + "…";
        if (name === "tool_end") { trace(d); reply = null; add(wait); }
        if (name === "text") { reply ||= bubble("assistant", ""); reply.textContent += d; said += d; $("#log").scrollTop = 1e9; }
        if (name === "cart") drawCart(d);
        if (name === "preview") preview = d;
        if (name === "order") follow(d.order_id);
        if (name === "error") throw new Error(d.message);
        if (name === "done") { finished = true; if (preview && d.waiting_for_yes) drawPreview(preview); lastSeen = d.message_id; }
      }
    }
    if (!finished) throw new Error("Connection lost. Your cart is saved. Please send your message again.");
    if ($("#speak").checked) speak(said);
  } catch (e) {
    bubble("assistant", e.message);
    api("GET", "/cart").then(drawCart).catch(() => {});
  } finally { wait.remove(); busy = false; $("#send").disabled = false; }
}
$("#composer").onsubmit = e => { e.preventDefault(); send($("#text").value); };
$("#clear").onclick = async () => { await api("DELETE", "/chat"); start(); };

// ---------- cart ----------
function drawCart(c) {
  const box = $("#cart"); box.replaceChildren(el("h2", "", "Your cart"));
  if (!c.items.length) return box.append(el("p", "muted", "Empty. Ask Genie for something tasty."));
  const change = (id, q) => async () => {
    if (busy) return;
    dropPreviews(); lastSeen = null;          // the shown preview is out of date
    try { await api("POST", "/cart/items", { dish_id: id, quantity: q }); } catch (e) { bubble("assistant", e.message); }
    drawCart(await api("GET", "/cart"));
  };
  for (const i of c.items) {
    const less = button("−", change(i.dish_id, i.quantity - 1)), more = button("+", change(i.dish_id, i.quantity + 1));
    less.ariaLabel = "One less " + i.name; more.ariaLabel = "One more " + i.name;
    box.append(el("div", "row", null, el("span", "", `${i.name}, ₹${i.price}`), el("span", "qty", null, less, String(i.quantity), more)));
  }
  box.append(el("div", "row total", null, el("span", "", "Total"), el("span", "", "₹" + c.total)));
  if (c.max_total) box.append(el("p", "muted", `Limit for this order: ₹${c.max_total}`));
  box.append(button("Review order", () => send("Show me the order preview")));
}

// ---------- orders ----------
function drawOrder(box, o) {
  const done = o.timeline.map(t => t.status);
  const steps = el("ul", "steps", null, ...Object.entries(STAGES).map(([k, v]) => el("li", done.includes(k) ? "done" : "", v)));
  box.replaceChildren(el("strong", "", `Order #${o.order_id}, ₹${o.total}`), el("div", "muted", `${o.restaurant}, about ${o.eta_minutes} minutes`), steps);
  if (o.status === "CANCELLED") steps.replaceWith(el("p", "", "Cancelled"));
  if (o.status === "PLACED" || o.status === "ACCEPTED") box.append(button("Cancel order", async () => {
    try { drawOrder(box, (await api("POST", `/orders/${o.order_id}/cancel`)).orders[0]); } catch (e) { bubble("assistant", e.message); }
  }));
}
function follow(id) {
  const box = add(el("div", "panel msg")), live = new EventSource(`/api/orders/${id}/events`);
  live.addEventListener("status", e => { const o = JSON.parse(e.data); drawOrder(box, o); if (o.status === "DELIVERED" || o.status === "CANCELLED") live.close(); });
}
document.querySelectorAll("[data-close]").forEach(b => b.onclick = () => b.closest("dialog").close());
$("[data-open=orders]").onclick = async () => {
  const list = await api("GET", "/orders");
  $("#orderList").replaceChildren(...(list.length ? list.map(o => { const b = el("div", "order"); drawOrder(b, o); return b; }) : [el("p", "muted", "No orders yet.")]));
  $("#orders").showModal();
};

// ---------- profile ----------
$("[data-open=profile]").onclick = async () => {
  const me = await api("GET", "/me"), f = $("#profileForm"), box = $("#profileFields");
  box.replaceChildren(); addFields(box); $("#token").textContent = "";
  f.city.value = me.city; f.address.value = me.address; f.diet.value = me.diet; f.budget.value = me.budget ?? "";
  f.querySelectorAll("[name=allergens]").forEach(i => i.checked = me.allergens.includes(i.value));
  f.other.value = me.allergens.filter(a => !ALLERGENS[a]).join(", ");
  $("#profile").showModal();
};
$("#profileForm").onsubmit = e => {
  e.preventDefault();
  submit(e.target, async () => { chips(await api("PUT", "/me", readFields(e.target))); dropPreviews(); lastSeen = null; $("#profile").close(); });
};
$("#makeToken").onclick = async () => { $("#token").textContent = (await api("POST", "/me/token")).token; };
$("#cancelTokens").onclick = async () => { const r = await api("DELETE", "/me/token"); $("#token").textContent = `${r.cancelled} tokens cancelled.`; };

// ---------- voice ----------
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
if (Speech) {
  const mic = $("#mic"), ear = new Speech(); ear.lang = "en-IN"; mic.hidden = false;
  ear.onresult = e => { $("#text").value = e.results[0][0].transcript; $("#text").focus(); };       // the user can edit it, then press Send
  ear.onend = () => mic.textContent = "Speak";
  ear.onerror = e => bubble("assistant", e.error === "not-allowed" ? "The microphone is blocked. You can type instead." : "I didn't hear that. Try again or type.");
  mic.onclick = () => { speechSynthesis?.cancel(); mic.textContent = "Listening…"; try { ear.start(); } catch { ear.stop(); } };
}
function speak(text) { if (window.speechSynthesis) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = "en-IN"; speechSynthesis.speak(u); } }
$("#speak").onchange = e => { if (!e.target.checked) window.speechSynthesis?.cancel(); };

setSigningUp(false);
start();
