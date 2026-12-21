"use strict";

import { db, auth, configured, businessId } from "./firebase.js";
import { doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, collection } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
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
const TITLES = { products: "Products", categories: "Categories", settings: "Settings" };
const byName = (a, b) => (a.name || "").localeCompare(b.name || "");
const imgSrc = v => { v = String(v || "").trim(); return !v ? "" : /^(https?:\/\/|data:image\/)/i.test(v) ? v : "images/" + v.replace(/^\/+/, "").replace(/^images\//, ""); };

const state = { products: [], cats: [], currency: "NGN", editingId: null };
const path = (...rest) => [db, "businesses", businessId, ...rest];
const money = n => (SYMBOL[state.currency] || "") + Number(n || 0).toLocaleString("en-US");
const catName = id => state.cats.find(c => c.id === id)?.name || "No category";
const used = id => state.products.filter(p => p.categoryId === id).length;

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
    $("#currency").value = state.currency;
    renderProducts(); renderCats();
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
});

/* ---------- Products ---------- */
function renderProducts() {
  const q = $("#q").value.trim().toLowerCase();
  const list = state.products.filter(p => !q || (p.name || "").toLowerCase().includes(q));
  $("#empty").hidden = list.length > 0;
  $("#list").innerHTML = list.map(p => {
    const src = imgSrc(p.image);
    return `<li class="row${p.published ? "" : " is-draft"}" data-id="${esc(p.id)}">
      <button class="row-main" type="button" data-edit>
        <span class="thumb">${src ? `<img src="${esc(src)}" alt="" loading="lazy">` : ""}</span>
        <span class="info"><strong>${esc(p.name)}</strong><span>${esc(catName(p.categoryId))}</span></span>
        <span class="amount">${money(p.price)}</span>
      </button>
      <label class="sw"><input type="checkbox" data-flag="published"${p.published ? " checked" : ""}><span>On website</span></label>
      <label class="sw"><input type="checkbox" data-flag="available"${p.available !== false ? " checked" : ""}><span>In stock</span></label>
    </li>`;
  }).join("");
}
$("#q").addEventListener("input", renderProducts);
$("#add").addEventListener("click", () => openEditor());

$("#list").addEventListener("click", e => {
  const row = e.target.closest(".row");
  if (row && e.target.closest("[data-edit]")) openEditor(row.dataset.id);
});
$("#list").addEventListener("change", async e => {
  const box = e.target.closest("[data-flag]");
  if (!box) return;
  const row = box.closest(".row"), p = state.products.find(x => x.id === row.dataset.id), flag = box.dataset.flag;
  try {
    await updateDoc(doc(...path("products", p.id)), { [flag]: box.checked });
    p[flag] = box.checked;
    row.classList.toggle("is-draft", !p.published);
    toast("Saved");
  } catch { box.checked = !box.checked; toast(DENIED, true); }
});

/* ---------- Product editor ---------- */
const dlg = $("#editor");

let imageValue = "";   // what gets saved: an uploaded photo, a file name or a link

// Shrinks a gallery photo to a web-sized JPEG so it is small enough to store with the product.
async function shrink(file) {
  const bmp = await createImageBitmap(file);
  for (const max of [1000, 800, 600]) {
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const cv = document.createElement("canvas");
    cv.width = Math.round(bmp.width * s); cv.height = Math.round(bmp.height * s);
    const cx = cv.getContext("2d");
    cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(bmp, 0, 0, cv.width, cv.height);
    const url = cv.toDataURL("image/jpeg", .8);
    if (url.length < 600000) return url;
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
  catch { $("#ed-msg").textContent = "That photo could not be read. Try a JPG or PNG."; }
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
  f("badge").value = p.badge || "";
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
    badge: f("badge").value, published: f("pub").checked, available: f("avail").checked
  };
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
