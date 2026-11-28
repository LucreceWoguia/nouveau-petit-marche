// Le Petit Marché : mini boutique en ligne (TP 2 Cloud Computing)
// Serveur Express : sert le site (dossier public/) et une petite API JSON.

const express = require("express");
const fs = require("fs");
const os = require("os");
const path = require("path");

const app = express();
// IMPORTANT : le port est fourni par la plateforme (Azure, Render...) via la variable PORT.
const PORT = process.env.PORT || 3000;

// Données d'exemple (prix fictifs en FCFA)
const products = [
  { id: 1, name: "Miel blanc d'Oku", detail: "Pot de 500 g", price: 6500, category: "Épicerie", slug: "miel-oku" },
  { id: 2, name: "Café arabica de l'Ouest", detail: "Sachet de 250 g", price: 3000, category: "Épicerie", slug: "cafe-ouest" },
  { id: 3, name: "Poivre blanc de Penja", detail: "Pot de 100 g", price: 4500, category: "Épicerie", slug: "poivre-penja" },
  { id: 4, name: "Cacao en poudre", detail: "Sachet de 200 g", price: 2500, category: "Épicerie", slug: "cacao-poudre" },
  { id: 5, name: "Huile de palme rouge", detail: "Bouteille de 1 L", price: 2000, category: "Épicerie", slug: "huile-palme" },
  { id: 6, name: "Savon au karité", detail: "Pain de 150 g", price: 1500, category: "Beauté", slug: "savon-karite" },
  { id: 7, name: "Beurre de karité", detail: "Pot de 150 g", price: 2000, category: "Beauté", slug: "beurre-karite" },
  { id: 8, name: "Sac en raphia", detail: "Fait main, 35 cm", price: 7500, category: "Artisanat", slug: "sac-raphia" },
  { id: 9, name: "Statuette en bois sculpté", detail: "Hauteur 25 cm", price: 12000, category: "Artisanat", slug: "statuette-bois" },
  { id: 10, name: "Tissu Ndop", detail: "Coupon de 3 mètres", price: 18000, category: "Textile", slug: "tissu-ndop" }
];

// Image d'un produit : si une photo nommée <slug>.jpg / .jpeg / .jfif / .png / .webp existe
// dans public/images, elle est utilisée. Sinon, on garde l'illustration <slug>.svg.
// Attention : sur Render (Linux), les noms de fichiers distinguent majuscules et minuscules.
const IMAGE_DIR = path.join(__dirname, "public", "images");
const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".jfif", ".png", ".webp", ".svg"];

function findImage(slug) {
  for (const ext of IMAGE_EXTENSIONS) {
    if (fs.existsSync(path.join(IMAGE_DIR, slug + ext))) return "images/" + slug + ext;
  }
  return "images/" + slug + ".svg";
}

products.forEach((p) => { p.image = findImage(p.slug); });

// Les commandes sont gardées EN MÉMOIRE : elles sont perdues au redémarrage du service.
// (Sur une vraie application, on utiliserait une base de données, par exemple Azure SQL Database.)
const orders = [];
const MAX_ORDERS = 500;

app.disable("x-powered-by");
app.use(express.json({ limit: "10kb" }));
app.use(
  express.static(path.join(__dirname, "public"), {
    setHeaders: (res, filePath) => {
      // .jfif est un fichier JPEG : on s'assure que le navigateur le sait
      if (filePath.toLowerCase().endsWith(".jfif")) res.type("image/jpeg");
    }
  })
);

// GET /api/products?category=Épicerie&q=miel
app.get("/api/products", (req, res) => {
  const category = String(req.query.category || "").trim();
  const q = String(req.query.q || "").trim().toLowerCase();
  const list = products.filter(
    (p) =>
      (!category || p.category === category) &&
      (!q || p.name.toLowerCase().includes(q))
  );
  res.json(list);
});

// POST /api/orders : le total est recalculé côté serveur (on ne fait jamais confiance au navigateur)
app.post("/api/orders", (req, res) => {
  const { customer, items } = req.body || {};

  const name = String((customer && customer.name) || "").trim();
  const phone = String((customer && customer.phone) || "").trim();
  const city = String((customer && customer.city) || "").trim();

  if (name.length < 2 || name.length > 80) {
    return res.status(400).json({ error: "Indiquez votre nom (2 à 80 caractères)." });
  }
  if (!/^[0-9+\s]{8,16}$/.test(phone)) {
    return res.status(400).json({ error: "Numéro de téléphone invalide (8 à 16 chiffres)." });
  }
  if (city.length < 2 || city.length > 60) {
    return res.status(400).json({ error: "Indiquez votre ville de livraison." });
  }
  if (!Array.isArray(items) || items.length === 0 || items.length > 30) {
    return res.status(400).json({ error: "Votre panier est vide." });
  }

  let total = 0;
  const lines = [];
  for (const item of items) {
    const product = products.find((p) => p.id === Number(item && item.id));
    const qty = Number(item && item.qty);
    if (!product || !Number.isInteger(qty) || qty < 1 || qty > 20) {
      return res.status(400).json({ error: "Le panier contient un article invalide." });
    }
    total += product.price * qty;
    lines.push({ id: product.id, name: product.name, qty, unitPrice: product.price });
  }

  const order = {
    id: "CMD-" + Date.now().toString(36).toUpperCase(),
    createdAt: new Date().toISOString(),
    customer: { name, phone, city },
    lines,
    total
  };
  orders.push(order);
  if (orders.length > MAX_ORDERS) orders.shift();
  console.log(`Nouvelle commande ${order.id} : ${total} FCFA`);

  res.status(201).json({ id: order.id, total, itemCount: lines.length });
});

// GET /api/info : informations sur l'environnement d'exécution (utile pour l'analyse du TP)
app.get("/api/info", (req, res) => {
  res.json({
    host: os.hostname(),
    platform: os.platform(),
    node: process.version,
    uptimeSeconds: Math.round(process.uptime()),
    ordersReceived: orders.length
  });
});

// GET /api/health : vérification simple que l'application répond
app.get("/api/health", (req, res) => res.json({ status: "ok" }));

app.use("/api", (req, res) => res.status(404).json({ error: "Route introuvable." }));

app.listen(PORT, () => console.log(`Le Petit Marché écoute sur le port ${PORT}`));
