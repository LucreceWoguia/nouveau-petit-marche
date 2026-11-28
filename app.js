// Le Petit Marché : logique du navigateur (catalogue, panier, commande)

const money = new Intl.NumberFormat("fr-FR");
const fcfa = (n) => money.format(n) + " FCFA";
const CATEGORIES = ["Épicerie", "Beauté", "Artisanat", "Textile"];

const state = {
  products: [],     // produits affichés (selon filtre et recherche)
  catalog: new Map(), // tous les produits déjà connus, par id (pour le panier)
  category: "",
  query: "",
  cart: loadCart()  // { "id": quantité }
};

const $ = (id) => document.getElementById(id);

// Crée une icône SVG à partir du sprite défini dans index.html
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", "#i-" + name);
  svg.append(use);
  return svg;
}

// Image d'un produit (fichier dans public/images)
function productImage(product, width, height) {
  const img = document.createElement("img");
  img.src = product.image;
  img.alt = "";
  img.width = width;
  img.height = height;
  img.loading = "lazy";
  img.decoding = "async";
  return img;
}

/* ---------- Panier : sauvegarde locale ---------- */
function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem("petit-marche-cart") || "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch (e) {
    return {};
  }
}

function saveCart() {
  try {
    localStorage.setItem("petit-marche-cart", JSON.stringify(state.cart));
  } catch (e) { /* stockage indisponible : le panier reste en mémoire */ }
}

/* ---------- Catalogue ---------- */
async function loadProducts() {
  const params = new URLSearchParams();
  if (state.category) params.set("category", state.category);
  if (state.query) params.set("q", state.query);

  $("status").textContent = "Chargement des produits…";
  try {
    const res = await fetch("/api/products?" + params.toString());
    if (!res.ok) throw new Error("HTTP " + res.status);
    state.products = await res.json();
    state.products.forEach((p) => state.catalog.set(p.id, p));
    renderProducts();
  } catch (e) {
    $("grid").replaceChildren();
    $("status").textContent = "Impossible de charger les produits. Actualisez la page.";
  }
}

function renderProducts() {
  const grid = $("grid");
  grid.replaceChildren();

  $("status").textContent = state.products.length
    ? state.products.length + (state.products.length > 1 ? " produits" : " produit")
    : "Aucun produit ne correspond à votre recherche.";

  for (const p of state.products) {
    const li = document.createElement("li");
    li.className = "card";

    const tile = document.createElement("div");
    tile.className = "tile";
    tile.append(productImage(p, 400, 300));

    const body = document.createElement("div");
    body.className = "card-body";

    const title = document.createElement("h3");
    title.textContent = p.name;
    const detail = document.createElement("p");
    detail.className = "detail";
    detail.textContent = p.detail;
    const price = document.createElement("p");
    price.className = "price";
    price.textContent = fcfa(p.price);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.append(icon("cart"), document.createTextNode(" Ajouter au panier"));
    btn.setAttribute("aria-label", "Ajouter au panier : " + p.name);
    btn.addEventListener("click", () => addToCart(p.id));

    body.append(title, detail, price, btn);
    li.append(tile, body);
    grid.append(li);
  }
}

function renderChips() {
  const box = $("chips");
  box.replaceChildren();
  for (const label of ["Tout", ...CATEGORIES]) {
    const value = label === "Tout" ? "" : label;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.textContent = label;
    b.setAttribute("aria-pressed", String(state.category === value));
    b.addEventListener("click", () => {
      state.category = value;
      renderChips();
      loadProducts();
    });
    box.append(b);
  }
}

/* ---------- Panier ---------- */
function addToCart(id) {
  state.cart[id] = Math.min((state.cart[id] || 0) + 1, 20);
  saveCart();
  renderCart();
}

function setQty(id, qty) {
  if (qty <= 0) delete state.cart[id];
  else state.cart[id] = Math.min(qty, 20);
  saveCart();
  renderCart();
}

// Le panier peut contenir un produit qu'on n'a pas encore chargé (page rechargée) : on le récupère.
async function ensureCatalog() {
  const missing = Object.keys(state.cart).some((id) => !state.catalog.has(Number(id)));
  if (!missing) return;
  try {
    const res = await fetch("/api/products");
    (await res.json()).forEach((p) => state.catalog.set(p.id, p));
  } catch (e) { /* ignoré : les articles inconnus seront retirés */ }
}

function cartLines() {
  const lines = [];
  for (const [id, qty] of Object.entries(state.cart)) {
    const product = state.catalog.get(Number(id));
    if (product) lines.push({ product, qty });
  }
  return lines;
}

function renderCart() {
  const lines = cartLines();
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const total = lines.reduce((sum, l) => sum + l.product.price * l.qty, 0);

  $("cart-count").textContent = String(count);
  $("cart-empty").hidden = lines.length > 0;
  $("cart-footer").hidden = lines.length === 0;
  $("cart-total").textContent = fcfa(total);

  const list = $("cart-items");
  list.replaceChildren();

  for (const { product, qty } of lines) {
    const li = document.createElement("li");
    li.className = "cart-item";

    const thumb = document.createElement("div");
    thumb.className = "thumb";
    thumb.append(productImage(product, 64, 48));

    const name = document.createElement("span");
    name.className = "name";
    name.textContent = product.name;

    const lineTotal = document.createElement("span");
    lineTotal.className = "line-total";
    lineTotal.textContent = fcfa(product.price * qty);

    const qtyBox = document.createElement("span");
    qtyBox.className = "qty";
    const minus = document.createElement("button");
    minus.type = "button";
    minus.append(icon("minus"));
    minus.setAttribute("aria-label", "Retirer une unité : " + product.name);
    minus.addEventListener("click", () => setQty(product.id, qty - 1));
    const value = document.createElement("span");
    value.textContent = String(qty);
    const plus = document.createElement("button");
    plus.type = "button";
    plus.append(icon("plus"));
    plus.setAttribute("aria-label", "Ajouter une unité : " + product.name);
    plus.addEventListener("click", () => setQty(product.id, qty + 1));
    qtyBox.append(minus, value, plus);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove";
    remove.append(icon("trash"), document.createTextNode(" Supprimer"));
    remove.setAttribute("aria-label", "Supprimer du panier : " + product.name);
    remove.addEventListener("click", () => setQty(product.id, 0));

    li.append(thumb, name, lineTotal, qtyBox, remove);
    list.append(li);
  }
}

/* ---------- Ouverture et fermeture du panier ---------- */
async function openCart() {
  await ensureCatalog();
  renderCart();
  $("cart-body").hidden = false;
  $("confirmation").hidden = true;
  $("overlay").hidden = false;
  $("cart").hidden = false;
  $("close-cart").focus();
}

function closeCart() {
  $("cart").hidden = true;
  $("overlay").hidden = true;
  $("open-cart").focus();
}

/* ---------- Commande ---------- */
async function submitOrder(event) {
  event.preventDefault();
  const form = event.target;
  const error = $("form-error");
  error.hidden = true;

  const items = cartLines().map((l) => ({ id: l.product.id, qty: l.qty }));
  const customer = {
    name: form.elements["name"].value,
    phone: form.elements["phone"].value,
    city: form.elements["city"].value
  };

  const button = $("submit-order");
  button.disabled = true;
  try {
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customer, items })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "La commande a échoué.");

    state.cart = {};
    saveCart();
    renderCart();
    form.reset();

    $("order-id").textContent = data.id;
    $("order-summary").textContent =
      data.itemCount + (data.itemCount > 1 ? " articles" : " article") +
      " pour un total de " + fcfa(data.total) + ". Nous vous appellerons pour la livraison.";
    $("cart-body").hidden = true;
    $("confirmation").hidden = false;
    loadServerInfo();
  } catch (e) {
    error.textContent = e.message;
    error.hidden = false;
  } finally {
    button.disabled = false;
  }
}

/* ---------- Infos sur le serveur (utile pour l'analyse du TP) ---------- */
async function loadServerInfo() {
  try {
    const res = await fetch("/api/info");
    const info = await res.json();
    $("server-info").textContent =
      "Servi par " + info.host + " (" + info.platform + ", Node " + info.node + ") – " +
      info.ordersReceived + (info.ordersReceived > 1 ? " commandes reçues" : " commande reçue");
  } catch (e) {
    $("server-info").textContent = "";
  }
}

/* ---------- Démarrage ---------- */
let searchTimer;
$("search").addEventListener("input", (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.query = e.target.value.trim();
    loadProducts();
  }, 250);
});
$("open-cart").addEventListener("click", openCart);
$("close-cart").addEventListener("click", closeCart);
$("overlay").addEventListener("click", closeCart);
$("new-order").addEventListener("click", closeCart);
$("checkout").addEventListener("submit", submitOrder);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("cart").hidden) closeCart();
});

renderChips();
loadProducts().then(() => ensureCatalog().then(renderCart));
loadServerInfo();
