"use strict";

import { db, configured, businessId } from "./firebase.js";
import { doc, getDoc, getDocs, collection, query, where } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

/* ==========================================================================
   1. CUSTOMISE HERE: business details, WhatsApp number and products.
   ========================================================================== */
const CONFIG = {
  name: "Northline Boutique",
  whatsapp: "15551234567",              // International format, digits only (no + or spaces)
  phone: "+1 555 123 4567",
  email: "hello@northlineboutique.example",
  address: { street: "24 Harbour Lane", city: "Cape Town", postcode: "8001", country: "ZA" },
  currency: "₦",
  url: "https://www.example.com/",
  hours: [
    ["Monday to Friday", "09:00 to 18:00"],
    ["Saturday", "09:00 to 16:00"],
    ["Sunday", "Closed"]
  ]
};

/* shape: dress | coat | top | trousers | bag. Add  image: "images/file.jpg"  to a
   product to show a real photo instead of the drawn illustration.
   badge: "New", "Low stock" or "Unavailable" shows a tag above the product name. */
let PRODUCTS = [
  { name: "Saltmarsh Linen Shirt Dress", category: "Dresses", price: 68000, shape: "dress", colour: "#8c9c7e", sizes: "XS to XL", desc: "Button-through shirt dress in washed linen with roll-up sleeves and a tie belt.", image: "images/saltmarsh-linen-shirt-dress.jpg" },
  { name: "Tide Cotton Smock Dress", category: "Dresses", price: 74500, shape: "dress", colour: "#34506b", sizes: "XS to L", desc: "Tiered smock dress in soft organic cotton with a relaxed, gathered fit.", image: "images/tide-cotton-smock-dress.jpg" },
  { name: "Fairhaven Wool Overcoat", category: "Outerwear", price: 185000, shape: "coat", colour: "#b08a5e", sizes: "XS to XL", desc: "Single-breasted overcoat in a brushed wool blend, fully lined, with notch lapels.", image: "images/fairhaven-wool-overcoat.jpg" },
  { name: "Drift Quilted Jacket", category: "Outerwear", price: 112000, shape: "coat", colour: "#6e7656", sizes: "S to XL", desc: "Lightweight diamond-quilted jacket in washed cotton with brass snaps and patch pockets.", image: "images/drift-quilted-jacket.jpg", badge: "New" },
  { name: "Pier Breton Tee", category: "Tops", price: 24500, shape: "top", colour: "#27394d", sizes: "XS to XL", desc: "Long-sleeve striped tee in heavyweight organic cotton jersey.", image: "images/pier-breton-tee.jpg" },
  { name: "Cable Fisherman Cardigan", category: "Knitwear", price: 96000, shape: "top", colour: "#e4d9c0", sizes: "S to XL", desc: "Chunky cable-knit cardigan in pure wool with horn buttons and ribbed trims.", image: "images/cable-fisherman-cardigan.jpg", badge: "Low stock" },
  { name: "Lambswool Crew Sweater", category: "Knitwear", price: 58000, shape: "top", colour: "#2f6f68", sizes: "S to XL", desc: "Soft lambswool crew-neck with ribbed cuffs and hem. Warm, light and made to be worn in.", image: "images/lambswool-crew-sweater.jpg" },
  { name: "Shore Poplin Blouse", category: "Shirts & Blouses", price: 46000, shape: "top", colour: "#9db6c5", sizes: "XS to XL", desc: "Crisp cotton poplin blouse with a concealed placket and a relaxed sleeve.", image: "images/shore-poplin-blouse.jpg" },
  { name: "Dune Linen Trousers", category: "Trousers", price: 52000, shape: "trousers", colour: "#d0bf9d", sizes: "XS to XL", desc: "Wide-leg linen trousers with a drawstring waist and deep side pockets.", image: "images/dune-linen-trousers.jpg" },
  { name: "Marlow Wool Midi Skirt", category: "Skirts", price: 63500, shape: "dress", colour: "#37424e", sizes: "XS to L", desc: "A-line midi skirt in a wool blend with a button front and a smooth waistband.", image: "images/marlow-wool-midi-skirt.jpg" },
  { name: "Wharf Leather Loafers", category: "Footwear", price: 89000, shape: "bag", colour: "#7a4a2b", sizes: "EU 36 to 42", desc: "Hand-finished leather loafers with a penny strap, cushioned insole and low stacked heel.", image: "images/wharf-leather-loafers.jpg" },
  { name: "Jetty Leather Crossbody", category: "Bags", price: 72000, shape: "bag", colour: "#a8683a", sizes: "One size", desc: "Compact leather bag with a turn-lock flap and a top handle. Fits phone, keys and cards.", image: "images/jetty-leather-crossbody.jpg" },
  { name: "Lambswool Tartan Scarf", category: "Accessories", price: 28000, shape: "top", colour: "#b3c6d0", sizes: "One size", desc: "Oversized lambswool scarf with a brushed finish, tartan weave and fringed ends.", image: "images/lambswool-tartan-scarf.jpg" },
  { name: "Fisherman Rib Beanie", category: "Accessories", price: 16500, shape: "top", colour: "#c08a3e", sizes: "One size", desc: "Chunky rib-knit merino beanie with a deep fold-over cuff.", image: "images/fisherman-rib-beanie.jpg", badge: "New" },
  { name: "Saddle Leather Belt", category: "Accessories", price: 32000, shape: "top", colour: "#9a5f35", sizes: "S to L", desc: "Full-grain leather belt with a solid brass buckle that darkens beautifully with age.", image: "images/saddle-leather-belt.jpg" }
];


/* ==========================================================================
   2. HELPERS
   ========================================================================== */
const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => CONFIG.currency + n.toLocaleString("en-US");
const waLink = text => `https://wa.me/${CONFIG.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
const addressText = () => { const a = CONFIG.address; return `${a.street}, ${a.city} ${a.postcode}`; };
const mapQuery = () => encodeURIComponent(`${CONFIG.name}, ${addressText()}`);

const SHAPES = {
  dress:    '<path d="M45 12h7q8 12 16 0h7l5 28-8 8 18 90H30l18-90-8-8z"/>',
  coat:     '<path d="M42 14l18 12 18-12 24 16-6 32-10-4 2 80H32l2-80-10 4-6-32z"/><path d="M60 26v112" fill="none"/>',
  top:      '<path d="M44 16q16 14 32 0l22 18-10 22-8-6v56H40V50l-8 6-10-22z"/>',
  trousers: '<path d="M38 14h44l8 124H66L60 60l-6 78H30z"/>',
  bag:      '<path d="M30 54h60l6 74H24z"/><path d="M44 54V40q0-18 16-18t16 18v14" fill="none"/>'
};
const garment = (shape, colour, label) =>
  `<svg viewBox="0 0 120 150" role="img" aria-label="${esc(label)}" fill="${esc(colour)}" stroke="rgba(0,0,0,.28)" stroke-width="1.5" stroke-linejoin="round">${SHAPES[shape] || SHAPES.top}</svg>`;

/* ==========================================================================
   3. BUSINESS DETAILS, WHATSAPP LINKS, SEO DATA
   ========================================================================== */
function initBusinessDetails() {
  const digits = CONFIG.whatsapp.replace(/\D/g, "");
  const values = { address: addressText(), phone: CONFIG.phone, email: CONFIG.email };
  $$("[data-biz]").forEach(el => {
    const key = el.dataset.biz;
    el.textContent = values[key];
    el.href = key === "phone" ? `tel:+${digits}` : key === "email" ? `mailto:${CONFIG.email}` : `https://www.google.com/maps/search/?api=1&query=${mapQuery()}`;
  });

  $("#hours").innerHTML = CONFIG.hours.map(([d, t]) => `<div><dt>${esc(d)}</dt><dd>${esc(t)}</dd></div>`).join("");
  $("#directions").href = `https://www.google.com/maps/search/?api=1&query=${mapQuery()}`;
  $("#map").innerHTML = `<iframe title="Map showing the location of ${esc(CONFIG.name)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=${mapQuery()}&output=embed"></iframe>`;
  $("#year").textContent = new Date().getFullYear();

  $$("[data-wa]").forEach(el => { el.href = waLink(el.dataset.wa); el.target = "_blank"; el.rel = "noopener"; });

  const ld = document.createElement("script");
  ld.type = "application/ld+json";
  ld.textContent = JSON.stringify({
    "@context": "https://schema.org", "@type": "ClothingStore", name: CONFIG.name, url: CONFIG.url,
    telephone: CONFIG.phone, email: CONFIG.email,
    address: { "@type": "PostalAddress", streetAddress: CONFIG.address.street, addressLocality: CONFIG.address.city, postalCode: CONFIG.address.postcode, addressCountry: CONFIG.address.country }
  });
  document.head.appendChild(ld);
}

/* ==========================================================================
   4. CATALOGUE
   ========================================================================== */
// Tag colour: New (green), Low stock (amber), Unavailable / out of stock (red).
const badgeKind = b => /new/i.test(b) ? "new" : /low/i.test(b) ? "low" : /unavail|out/i.test(b) ? "out" : "other";

function productCard(p) {
  const msg = `Hi ${CONFIG.name}, I'm interested in the ${p.name} (${money(p.price)}). Is it available in my size? My size is: `;
  const visual = p.image
    ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy" width="480" height="600">`
    : garment(p.shape, p.colour, p.name);
  const kind = p.badge ? badgeKind(p.badge) : "";
  return `<article class="card${kind === "out" ? " is-out" : ""}">
    <div class="visual">${visual}</div>
    <div class="card-body">
      <div class="tag-row">${p.badge ? `<span class="badge badge-${kind}">${esc(p.badge)}</span>` : ""}</div>
      <h3>${esc(p.name)}</h3>
      <span class="price">${money(p.price)}</span>
      <p class="desc" title="${esc(p.desc)}">${esc(p.desc)}</p>
      ${p.sizes ? `<p class="meta">Sizes: ${esc(p.sizes)}</p>` : ""}
      <a class="btn btn-line" href="${waLink(msg)}" target="_blank" rel="noopener" aria-label="Enquire about ${esc(p.name)} on WhatsApp">Enquire<span class="more"> on WhatsApp</span></a>
    </div>
  </article>`;
}

const CURRENCY_SYMBOLS = { NGN: "\u20A6", USD: "$", GBP: "\u00A3", EUR: "\u20AC" };
let activeCategory = "All";

function renderFilters() {
  const categories = ["All", ...new Set(PRODUCTS.map(p => p.category))];
  if (!categories.includes(activeCategory)) activeCategory = "All";
  $("#filters").innerHTML = categories.map(c => `<button class="chip" type="button" aria-pressed="${c === activeCategory}" data-cat="${esc(c)}">${esc(c)}</button>`).join("");
}

function renderGrid() {
  const list = activeCategory === "All" ? PRODUCTS : PRODUCTS.filter(p => p.category === activeCategory);
  $("#product-grid").innerHTML = list.map(productCard).join("");
  $("#result-count").textContent = `Showing ${list.length} ${list.length === 1 ? "item" : "items"}${activeCategory === "All" ? "" : " in " + activeCategory}`;
}

function initCatalogue() {
  const filters = $("#filters");
  filters.addEventListener("click", e => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    activeCategory = btn.dataset.cat;
    $$(".chip", filters).forEach(b => b.setAttribute("aria-pressed", String(b === btn)));
    btn.scrollIntoView({ block: "nearest", inline: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    renderGrid();
  });
  renderFilters();
  renderGrid();

  const star = PRODUCTS.find(p => p.featured) || PRODUCTS[0];
  const art = $("[data-hero-art]");
  if (art) art.insertAdjacentHTML("afterbegin", garment(star.shape, star.colour, star.name));
}

// "coat.jpg" -> images/coat.jpg ; full links are used as they are.
function liveImage(path) {
  const v = String(path || "").trim();
  if (!v) return "";
  return /^(https?:\/\/|data:image\/)/i.test(v) ? v : "images/" + v.replace(/^\/+/, "").replace(/^images\//, "");
}

// Replaces the sample products with the published ones from Firebase. If Firebase is not set up,
// is unreachable, or has no published products yet, the sample products above stay on screen.
async function loadLiveCatalogue() {
  if (!configured || !businessId) return;
  try {
    const base = ["businesses", businessId];
    const [bizSnap, catSnap, prodSnap] = await Promise.all([
      getDoc(doc(db, ...base)),
      getDocs(collection(db, ...base, "categories")),
      getDocs(query(collection(db, ...base, "products"), where("published", "==", true)))
    ]);
    if (prodSnap.empty) return;

    const names = new Map(catSnap.docs.map(d => [d.id, d.data().name]));
    const symbol = CURRENCY_SYMBOLS[bizSnap.data()?.currency];
    if (symbol) CONFIG.currency = symbol;

    PRODUCTS = prodSnap.docs.map(d => {
      const p = d.data();
      return {
        name: p.name || "Product",
        category: names.get(p.categoryId) || "Other",
        price: Number(p.price) || 0,
        desc: p.description || "",
        sizes: p.sizes || "",
        image: liveImage(p.image),
        shape: "top",
        colour: "#9aa5ad",
        badge: p.available === false ? "Unavailable" : (p.badge || "")
      };
    }).sort((a, b) => a.name.localeCompare(b.name));

    renderFilters();
    renderGrid();
  } catch (error) {
    console.warn("Could not load live products; showing the sample collection.", error);
  }
}

/* ==========================================================================
   5. NAVIGATION
   ========================================================================== */
function initNav() {
  const toggle = $(".nav-toggle"), nav = $("#nav");
  const setOpen = open => {
    nav.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "Close" : "Menu";
  };
  toggle.addEventListener("click", () => setOpen(!nav.classList.contains("open")));
  nav.addEventListener("click", e => { if (e.target.closest("a")) setOpen(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && nav.classList.contains("open")) { setOpen(false); toggle.focus(); } });
  matchMedia("(min-width: 56rem)").addEventListener("change", e => { if (e.matches) setOpen(false); });

  const links = $$('.nav a[href^="#"]:not(.btn)');
  const spy = new IntersectionObserver(entries => entries.forEach(en => {
    if (en.isIntersecting) links.forEach(a => a.classList.toggle("active", a.getAttribute("href") === "#" + en.target.id));
  }), { rootMargin: "-45% 0px -50% 0px" });
  links.forEach(a => { const s = $(a.getAttribute("href")); if (s) spy.observe(s); });
}

initBusinessDetails();
initCatalogue();
initNav();
loadLiveCatalogue();
