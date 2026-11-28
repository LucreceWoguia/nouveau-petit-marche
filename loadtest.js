// loadtest.js : envoie du trafic vers l'application et affiche comment il est réparti entre les instances.
// Utilisation :  node loadtest.js [adresse] [requêtes par seconde] [durée en secondes]
// Exemple     :  node loadtest.js http://localhost:3000/api/health 60 20

const url = process.argv[2] || "http://localhost:3000/api/health";
const rate = Number(process.argv[3]) || 60;
const seconds = Number(process.argv[4]) || 15;

if (typeof fetch !== "function") {
  console.error("Ce script nécessite Node.js 18 ou plus récent.");
  process.exit(1);
}

const perInstance = {};
let sent = 0, ok = 0, failed = 0, totalMs = 0;
const startedAt = Date.now();

async function one() {
  const t0 = Date.now();
  sent += 1;
  try {
    const res = await fetch(url, { cache: "no-store" });
    await res.arrayBuffer();
    if (res.ok) {
      ok += 1;
      const name = res.headers.get("x-instance") || "(inconnue)";
      perInstance[name] = (perInstance[name] || 0) + 1;
    } else failed += 1;
  } catch (e) {
    failed += 1;
  }
  totalMs += Date.now() - t0;
}

console.log(`Test de charge : ${rate} requêtes/s pendant ${seconds} s vers ${url}`);
const timer = setInterval(() => {
  if (Date.now() - startedAt >= seconds * 1000) {
    clearInterval(timer);
    setTimeout(() => {
      console.log(`\nEnvoyées : ${sent}   Réussies : ${ok}   Échecs : ${failed}`);
      console.log(`Temps de réponse moyen : ${(totalMs / Math.max(sent, 1)).toFixed(1)} ms`);
      console.log("Répartition par instance :");
      Object.entries(perInstance).sort().forEach(([name, n]) => console.log(`  ${name} : ${n}`));
    }, 800);
    return;
  }
  for (let i = 0; i < Math.max(1, Math.round(rate / 10)); i++) one();
}, 100);
