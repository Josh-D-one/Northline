"use strict";

import { db, auth, configured, businessId } from "./firebase.js";
import { doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, runTransaction, collection } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

/* Data shape (the same one the shop reads):
   businesses/{id}                 currency
   businesses/{id}/categories      name
   businesses/{id}/products        name, categoryId, price, sizes, description, image, badge, published, available */

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const f = id => $("#f-" + id);
const SYMBOL = { NGN: "₦", USD: "$", GBP: "£", EUR: "€" };
const TITLES = { products: "Products", orders: "Orders", categories: "Categories", settings: "Settings" };
const byName = (a, b) => (a.name || "").localeCompare(b.name || "");
const imgSrc = v => { v = String(v || "").trim(); return !v ? "" : /^(https?:\/\/|data:image\/)/i.test(v) ? v : "images/" + v.replace(/^\/+/, "").replace(/^images\//, ""); };

const state = { products: [], cats: [], currency: "NGN", editingId: null, lowAt: 3, newDays: 14, orders: [] };
const path = (...rest) => [db, "businesses", businessId, ...rest];
const money = n => (SYMBOL[state.currency] || "") + Number(n || 0).toLocaleString("en-US");
const catName = id => state.cats.find(c => c.id === id)?.name || "No category";
const used = id => state.products.filter(p => p.categoryId === id).length;
const hasVariants = p => Array.isArray(p.variants) && p.variants.length > 0;
const qtyOf = p => hasVariants(p) ? p.variants.reduce((n, v) => n + (Number(v.qty) || 0), 0) : typeof p.quantity === "number" ? p.quantity : null;
const isNewNow = p => !!p.createdAt && Date.now() - p.createdAt < state.newDays * 864e5;
// The tag the shop will show, worked out the same way the shop does it.
function tagOf(p) {
  const q = qtyOf(p);
  if (p.available === false || (q !== null && q <= 0)) return "Out of stock";
  if (q !== null && q <= state.lowAt) return "Low stock";
  return isNewNow(p) ? "New" : "";
}
const subline = p => catName(p.categoryId) + (tagOf(p) ? ", " + tagOf(p) : "");

let toastTimer;
function toast(text, bad) {
  const t = $("#toast");
  t.textContent = text; t.className = bad ? "show bad" : "show";
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = ""; }, 3500);
}
const DENIED = "Could not save. Check you are signed in with the shop owner account.";

/* ---------- Sign in ---------- */
if (!configured || !businessId) {
  $("#login-form").innerHTML = `<h1>Northline</h1><p class='sub'>${!configured ? "The Firebase keys in firebase.js are missing or still placeholders." : "The shop's business ID in firebase.js is empty."}</p>`;
} else {
  onAuthStateChanged(auth, user => {
    $("#login").hidden = !!user;
    $("#app").hidden = !user;
    if (user) { $("#who").textContent = user.email; load(); }
  });
  $("#login-form").addEventListener("submit", async e => {
    e.preventDefault();
    $("#login-msg").textContent = "";
    try { await signInWithEmailAndPassword(auth, $("#email").value.trim(), $("#password").value); }
    catch { $("#login-msg").textContent = "That email or password did not work."; }
  });
  $("#signout").addEventListener("click", () => signOut(auth));
}

async function load() {
  try {
    const [biz, cats, prods] = await Promise.all([
      getDoc(doc(...path())), getDocs(collection(...path("categories"))), getDocs(collection(...path("products")))
    ]);
    state.currency = biz.data()?.currency || "NGN";
    state.cats = cats.docs.map(d => ({ id: d.id, name: d.data().name || "" })).sort(byName);
    state.products = prods.docs.map(d => ({ id: d.id, ...d.data() })).sort(byName);
    state.lowAt = Number(biz.data()?.lowStockAt ?? 3);
    state.newDays = Number(biz.data()?.newDays ?? 14);
    $("#currency").value = state.currency;
    $("#low-at").value = state.lowAt;
    $("#new-days").value = state.newDays;
    renderProducts(); renderCats(); loadOrders();
  } catch (err) {
    console.warn(err);
    toast("Could not load your shop. This account may not have access to it.", true);
  }
}

/* ---------- Navigation ---------- */
$("#nav").addEventListener("click", e => {
  const b = e.target.closest("[data-view]");
  if (!b) return;
  $$("#nav [data-view]").forEach(x => x.setAttribute("aria-current", x === b ? "page" : "false"));
  Object.keys(TITLES).forEach(v => { $("#v-" + v).hidden = v !== b.dataset.view; });
  $("#title").textContent = TITLES[b.dataset.view];
  if (b.dataset.view === "orders") loadOrders();
});

/* ---------- Products ---------- */
function renderProducts() {
  const q = $("#q").value.trim().toLowerCase();
  const list = state.products.filter(p => !q || (p.name || "").toLowerCase().includes(q));
  $("#empty").hidden = list.length > 0;
  $("#list").innerHTML = list.map(p => {
    const src = imgSrc(p.image), q = qtyOf(p);
    return `<li class="row${p.published ? "" : " is-draft"}" data-id="${esc(p.id)}">
      <button class="row-main" type="button" data-edit>
        <span class="thumb">${src ? `<img src="${esc(src)}" alt="" loading="lazy">` : ""}</span>
        <span class="info"><strong>${esc(p.name)}</strong><span>${esc(subline(p))}</span></span>
        <span class="amount">${money(p.price)}</span>
      </button>
      <label class="sw"><input type="checkbox" data-flag="published"${p.published ? " checked" : ""}><span>On website</span></label>
      <label class="sw"><input type="checkbox" data-flag="available"${p.available !== false ? " checked" : ""}><span>In stock</span></label>
      ${hasVariants(p)
        ? `<div class="stock"><span class="stock-label">Stock</span><span class="stock-n wide">${esc(p.variants.map(v => `${v.size} ${v.qty}`).join(", "))}</span></div>`
        : `<div class="stock"><span class="stock-label">Stock</span><button type="button" data-step="-1" aria-label="One less"${q ? "" : " disabled"}>&minus;</button><span class="stock-n">${q === null ? "Not counted" : q}</span><button type="button" data-step="1" aria-label="One more">+</button></div>`}
    </li>`;
  }).join("");
}
$("#q").addEventListener("input", renderProducts);
$("#add").addEventListener("click", () => openEditor());

$("#list").addEventListener("click", e => {
  const row = e.target.closest(".row");
  if (!row) return;
  if (e.target.closest("[data-edit]")) openEditor(row.dataset.id);
  const step = e.target.closest("[data-step]");
  if (step) adjustStock(row, Number(step.dataset.step));
});

// One-tap stock change for when something sells. Starts counting at 1 if the product was not counted.
async function adjustStock(row, delta) {
  const p = state.products.find(x => x.id === row.dataset.id), cur = qtyOf(p);
  const next = cur === null ? (delta > 0 ? 1 : null) : Math.max(0, cur + delta);
  if (next === null || next === cur) return;
  try {
    await updateDoc(doc(...path("products", p.id)), { quantity: next });
    p.quantity = next;
    $(".stock-n", row).textContent = next;
    $('[data-step="-1"]', row).disabled = next === 0;
    $(".info span", row).textContent = subline(p);
  } catch { toast(DENIED, true); }
}
$("#list").addEventListener("change", async e => {
  const box = e.target.closest("[data-flag]");
  if (!box) return;
  const row = box.closest(".row"), p = state.products.find(x => x.id === row.dataset.id), flag = box.dataset.flag;
  try {
    await updateDoc(doc(...path("products", p.id)), { [flag]: box.checked });
    p[flag] = box.checked;
    row.classList.toggle("is-draft", !p.published);
    $(".info span", row).textContent = subline(p);
    toast("Saved");
  } catch { box.checked = !box.checked; toast(DENIED, true); }
});

/* ---------- Product editor ---------- */
const dlg = $("#editor");

let imageValue = "";   // what gets saved: an uploaded photo, a file name or a link

// Shrinks a gallery photo to a web-sized JPEG so it is small enough to store with the product.
async function shrink(file) {
  const bmp = await createImageBitmap(file);
  for (const max of [800, 640, 480]) {
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const cv = document.createElement("canvas");
    cv.width = Math.round(bmp.width * s); cv.height = Math.round(bmp.height * s);
    const cx = cv.getContext("2d");
    cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(bmp, 0, 0, cv.width, cv.height);
    const url = cv.toDataURL("image/jpeg", .72);
    if (url.length < 180000) return url;
  }
  throw new Error("too big");
}

function previewImage() {
  const src = imgSrc(imageValue), box = $("#preview");
  if (!src) { box.textContent = "No photo"; return; }
  box.innerHTML = `<img src="${esc(src)}" alt="Preview">`;
  $("img", box).onerror = () => { box.textContent = "Not found"; };
}
f("image").addEventListener("input", () => { imageValue = f("image").value.trim(); previewImage(); });
$("#pick").addEventListener("click", () => $("#f-file").click());
$("#unpick").addEventListener("click", () => { imageValue = ""; f("image").value = ""; previewImage(); });
$("#f-file").addEventListener("change", async e => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  $("#ed-msg").textContent = "";
  try { imageValue = await shrink(file); f("image").value = ""; previewImage(); }
  catch { $("#ed-msg").textContent = "That photo could not be used. Try a different JPG or PNG."; }
});

function openEditor(id) {
  const p = state.products.find(x => x.id === id) || {};
  state.editingId = id || null;
  $("#ed-title").textContent = id ? "Edit product" : "Add product";
  $("#ed-msg").textContent = "";
  f("cat").innerHTML = `<option value="">No category</option>` + state.cats.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");
  f("name").value = p.name || "";
  f("cat").value = p.categoryId || "";
  f("price").value = p.price ?? "";
  f("sizes").value = p.sizes || "";
  f("desc").value = p.description || "";
  imageValue = p.image || "";
  f("image").value = /^data:/i.test(imageValue) ? "" : imageValue;
  $("#alt").open = !!f("image").value;
  f("qty").value = p.quantity ?? "";
  $("#size-rows").innerHTML = "";
  (p.variants || []).forEach(v => addSizeRow(v.size, v.qty));
  syncQtyField();
  f("new").checked = id ? isNewNow(p) : true;
  f("pub").checked = id ? !!p.published : true;
  f("avail").checked = p.available !== false;
  $("#del").hidden = !id;
  previewImage();
  dlg.showModal();
}
$("#cancel").addEventListener("click", () => dlg.close());
dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });

$("#pform").addEventListener("submit", async e => {
  e.preventDefault();
  const data = {
    name: f("name").value.trim(), categoryId: f("cat").value, price: Number(f("price").value),
    sizes: f("sizes").value.trim(), description: f("desc").value.trim(), image: imageValue,
    variants: readVariants(), quantity: qtyValue(), published: f("pub").checked, available: f("avail").checked
  };
  const old = state.products.find(x => x.id === state.editingId);
  data.createdAt = f("new").checked ? (old && isNewNow(old) ? old.createdAt : Date.now()) : 0;
  const btn = $("#save");
  btn.disabled = true; $("#ed-msg").textContent = "";
  try {
    if (state.editingId) {
      await updateDoc(doc(...path("products", state.editingId)), data);
      Object.assign(state.products.find(x => x.id === state.editingId), data);
    } else {
      const ref = await addDoc(collection(...path("products")), data);
      state.products.push({ id: ref.id, ...data });
    }
    state.products.sort(byName);
    renderProducts(); renderCats();
    dlg.close(); toast("Saved");
  } catch { $("#ed-msg").textContent = DENIED; }
  btn.disabled = false;
});

$("#del").addEventListener("click", async () => {
  const p = state.products.find(x => x.id === state.editingId);
  if (!p || !confirm(`Delete "${p.name}" for good? This cannot be undone.`)) return;
  try {
    await deleteDoc(doc(...path("products", p.id)));
    state.products = state.products.filter(x => x.id !== p.id);
    renderProducts(); renderCats();
    dlg.close(); toast("Deleted");
  } catch { $("#ed-msg").textContent = DENIED; }
});

/* ---------- Categories ---------- */
function renderCats() {
  $("#cat-list").innerHTML = state.cats.map(c => `<li class="row cat" data-id="${esc(c.id)}">
    <input value="${esc(c.name)}" aria-label="Category name" data-name>
    <span class="count">${used(c.id)} products</span>
    <button class="btn danger" type="button" data-del>Delete</button>
  </li>`).join("");
}
$("#cat-form").addEventListener("submit", async e => {
  e.preventDefault();
  const name = $("#cat-name").value.trim();
  if (!name) return;
  try {
    const ref = await addDoc(collection(...path("categories")), { name });
    state.cats.push({ id: ref.id, name }); state.cats.sort(byName);
    $("#cat-name").value = ""; renderCats(); toast("Category added");
  } catch { toast(DENIED, true); }
});
$("#cat-list").addEventListener("change", async e => {
  const input = e.target.closest("[data-name]");
  if (!input) return;
  const c = state.cats.find(x => x.id === input.closest(".row").dataset.id), name = input.value.trim();
  if (!name) { input.value = c.name; return; }
  try { await updateDoc(doc(...path("categories", c.id)), { name }); c.name = name; renderProducts(); toast("Saved"); }
  catch { input.value = c.name; toast(DENIED, true); }
});
$("#cat-list").addEventListener("click", async e => {
  if (!e.target.closest("[data-del]")) return;
  const c = state.cats.find(x => x.id === e.target.closest(".row").dataset.id);
  if (used(c.id)) { toast(`Move the ${used(c.id)} product(s) in ${c.name} to another category first.`, true); return; }
  if (!confirm(`Delete the category "${c.name}"?`)) return;
  try { await deleteDoc(doc(...path("categories", c.id))); state.cats = state.cats.filter(x => x.id !== c.id); renderCats(); toast("Deleted"); }
  catch { toast(DENIED, true); }
});

/* ---------- Settings ---------- */
$("#currency").addEventListener("change", async e => {
  try { await setDoc(doc(...path()), { currency: e.target.value }, { merge: true }); state.currency = e.target.value; renderProducts(); toast("Saved"); }
  catch { e.target.value = state.currency; toast(DENIED, true); }
});

$("#low-at").addEventListener("change", () => saveRule("lowStockAt", "lowAt", $("#low-at"), 0));
$("#new-days").addEventListener("change", () => saveRule("newDays", "newDays", $("#new-days"), 1));
async function saveRule(field, key, input, min) {
  const value = Math.max(min, Math.floor(Number(input.value)) || min);
  try { await setDoc(doc(...path()), { [field]: value }, { merge: true }); state[key] = value; input.value = value; renderProducts(); toast("Saved"); }
  catch { input.value = state[key]; toast(DENIED, true); }
}

/* ---------- Orders ---------- */
const STATUS = { new: "Unconfirmed", confirmed: "Confirmed", cancelled: "Cancelled" };
const fmt = (o, n) => (o.currency || "") + Number(n || 0).toLocaleString("en-US");

async function loadOrders() {
  try {
    state.orders = (await getDocs(collection(...path("orders")))).docs.map(d => ({ id: d.id, ...d.data() }));
    renderOrders();
  } catch (err) {
    console.warn(err);
    state.orders = [];
    renderOrders("Orders are not switched on yet. Add the orders rule in Firebase, then tap Refresh.");
  }
}

function renderOrders(error) {
  const list = [...state.orders].sort((a, b) => (a.status === "new" ? 0 : 1) - (b.status === "new" ? 0 : 1) || (b.createdAt || 0) - (a.createdAt || 0));
  const pending = list.filter(o => o.status === "new").length;
  $('#nav [data-view="orders"]').textContent = pending ? `Orders (${pending})` : "Orders";
  const note = $("#orders-note");
  note.textContent = error || (list.length ? "" : "No orders yet. They appear here when a shopper sends an order.");
  note.hidden = !note.textContent;
  $("#order-list").innerHTML = list.map(o => `<li class="order ${esc(o.status)}" data-id="${esc(o.id)}">
    <div class="order-top"><strong>${esc(o.code)}</strong><span class="status ${esc(o.status)}">${esc(STATUS[o.status] || o.status)}</span></div>
    <p class="order-meta">${esc(new Date(o.createdAt || 0).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }))}${o.customer ? ", " + esc(o.customer) : ""}</p>
    <ul class="order-items">${(o.items || []).map(i => `<li><span>${esc(i.name)} x${esc(i.qty)}${i.size ? ` (size ${esc(i.size)})` : ""}</span><span>${esc(fmt(o, i.price * i.qty))}</span></li>`).join("")}</ul>
    <p class="order-total"><span>Total</span><span>${esc(fmt(o, o.total))}</span></p>
    <div class="order-actions">${o.status === "new"
      ? `<button type="button" class="btn solid" data-act="confirm">Confirm and reduce stock</button><button type="button" class="btn line" data-act="cancel">Cancel</button>`
      : `<button type="button" class="btn line" data-act="delete">Delete</button>`}</div>
  </li>`).join("");
}

// Confirming takes the ordered quantities off the products that count stock, in one all-or-nothing step.
async function confirmOrder(o) {
  // Group by product, so two sizes of the same product are applied together, not one over the other.
  const groups = [...(o.items || []).filter(i => i.id).reduce((m, i) => m.set(i.id, [...(m.get(i.id) || []), i]), new Map())];
  const sum = list => list.reduce((n, i) => n + (Number(i.qty) || 0), 0);
  await runTransaction(db, async tx => {
    const refs = groups.map(([id]) => doc(...path("products", id)));
    const snaps = await Promise.all(refs.map(r => tx.get(r)));
    snaps.forEach((snap, k) => {
      if (!snap.exists()) return;
      const d = snap.data(), list = groups[k][1];
      if (Array.isArray(d.variants) && d.variants.length) {
        tx.update(refs[k], { variants: d.variants.map(v => ({ ...v, qty: Math.max(0, (Number(v.qty) || 0) - sum(list.filter(i => i.size === v.size))) })) });
      } else if (typeof d.quantity === "number") {
        tx.update(refs[k], { quantity: Math.max(0, d.quantity - sum(list)) });
      }
    });
    tx.update(doc(...path("orders", o.id)), { status: "confirmed", confirmedAt: Date.now() });
  });
}

$("#orders-refresh").addEventListener("click", loadOrders);
$("#order-list").addEventListener("click", async e => {
  const btn = e.target.closest("[data-act]");
  if (!btn) return;
  const o = state.orders.find(x => x.id === btn.closest(".order").dataset.id), act = btn.dataset.act;
  const ask = { confirm: `Confirm order ${o.code} and take these items out of stock?`, cancel: `Cancel order ${o.code}?`, delete: `Delete order ${o.code} from the list?` }[act];
  if (!confirm(ask)) return;
  btn.disabled = true;
  try {
    if (act === "confirm") await confirmOrder(o);
    else if (act === "cancel") await updateDoc(doc(...path("orders", o.id)), { status: "cancelled" });
    else await deleteDoc(doc(...path("orders", o.id)));
    await load();
    toast(act === "confirm" ? "Order confirmed, stock updated" : act === "cancel" ? "Order cancelled" : "Deleted");
  } catch (err) { console.warn(err); btn.disabled = false; toast(DENIED, true); }
});

/* ---------- Sizes and stock rows in the editor ---------- */
function addSizeRow(size = "", qty = "") {
  const row = document.createElement("div");
  row.className = "size-row";
  row.innerHTML = `<input class="s-name" maxlength="20" placeholder="Size, e.g. XL" aria-label="Size name" value="${esc(size)}">
    <input class="s-qty" type="number" inputmode="numeric" min="0" step="1" placeholder="Qty" aria-label="Quantity" value="${esc(qty)}">
    <button type="button" class="btn line" data-rm-size aria-label="Remove this size">Remove</button>`;
  $("#size-rows").appendChild(row);
  syncQtyField();
  return row;
}
// A product with sizes counts stock per size, so the single quantity box hides.
function syncQtyField() { $("#qty-wrap").hidden = $("#size-rows").children.length > 0; }
function readVariants() {
  const seen = new Set();
  return $$(".size-row", $("#size-rows")).map(r => ({ size: $(".s-name", r).value.trim(), qty: Math.max(0, Math.floor(Number($(".s-qty", r).value)) || 0) }))
    .filter(v => v.size && !seen.has(v.size.toLowerCase()) && seen.add(v.size.toLowerCase()));
}
function qtyValue() {
  return $("#size-rows").children.length || f("qty").value === "" ? null : Math.max(0, Math.floor(Number(f("qty").value)));
}
$("#add-size").addEventListener("click", () => addSizeRow().querySelector(".s-name").focus());
$("#add-letters").addEventListener("click", () => {
  const have = new Set($$(".s-name", $("#size-rows")).map(i => i.value.trim().toLowerCase()));
  ["XS", "S", "M", "L", "XL", "XXL"].filter(x => !have.has(x.toLowerCase())).forEach(x => addSizeRow(x, ""));
});
$("#size-rows").addEventListener("click", e => { const b = e.target.closest("[data-rm-size]"); if (b) { b.closest(".size-row").remove(); syncQtyField(); } });
