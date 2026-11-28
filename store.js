// Stockage des commandes dans un fichier partagé (une commande par ligne, format JSON).
//
// Pourquoi un fichier et pas la mémoire ? Quand plusieurs instances de l'application tournent
// en même temps (scale out), chacune a sa propre mémoire. Un stockage partagé permet à toutes
// les instances de voir les mêmes commandes.
//
// Limite : un fichier n'est partagé qu'entre des instances d'une MÊME machine (démo locale).
// Dans le cloud, chaque instance a son propre disque : il faut alors une vraie base de données
// (par exemple Azure SQL Database). Seul ce fichier serait à remplacer.

const fs = require("fs");
const os = require("os");
const path = require("path");

let file = process.env.ORDERS_FILE || path.join(__dirname, "data", "orders.jsonl");

function append(order) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(order) + "\n");
}

function addOrder(order) {
  try {
    append(order);
  } catch (e) {
    // Dossier en lecture seule (cas possible sur Azure App Service) : repli sur le dossier temporaire
    file = path.join(os.tmpdir(), "petit-marche-orders.jsonl");
    console.warn("Stockage des commandes : dossier du site non modifiable, utilisation de " + file);
    append(order);
  }
}

function countOrders() {
  try {
    const text = fs.readFileSync(file, "utf8");
    return text ? text.split("\n").filter(Boolean).length : 0;
  } catch (e) {
    return 0;
  }
}

module.exports = { addOrder, countOrders };
