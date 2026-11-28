// scale-demo.js : démonstration LOCALE du scale out / scale in
//
// Ce script simule, sur ton ordinateur, ce que fait une plateforme cloud (Azure App Service, Render) :
//  - il lance une ou plusieurs instances de la boutique (server.js) ;
//  - il joue le rôle d'équilibreur de charge (répartition à tour de rôle, « round robin ») ;
//  - il ajoute (scale out) ou retire (scale in) des instances, à la main ou automatiquement (Autoscale).
//
// Lancement :  npm run demo      puis ouvrir  http://localhost:3000/__admin

const http = require("http");
const fs = require("fs");
const path = require("path");
const { fork } = require("child_process");

const PROXY_PORT = Number(process.env.PORT || 3000);
const FIRST_PORT = PROXY_PORT + 1;      // les instances utilisent les ports suivants
const MIN_INSTANCES = 1;
const MAX_INSTANCES = 6;
const WINDOW_SECONDS = 5;               // fenêtre de mesure du trafic

const instances = [];                   // { id, name, port, state, requests, inFlight, child }
const events = [];                      // journal affiché dans la page d'administration
const recent = [];                      // horodatages des requêtes récentes
let seq = 0;
let rr = 0;
let stopping = false;
let stats = { rps: 0, perInstance: 0 };

// Règle d'autoscale (équivalent simplifié des règles « Autoscale » d'Azure)
const autoscale = {
  enabled: false,
  outAbove: 20,     // scale out si requêtes/s par instance > seuil
  inBelow: 5,       // scale in si requêtes/s par instance < seuil
  sustainOut: 3,    // nombre de secondes consécutives avant d'agir
  sustainIn: 8,
  cooldown: 6,      // délai minimal (secondes) entre deux actions : évite les va-et-vient
  lastAction: 0,
  hot: 0,
  cold: 0
};

function log(message) {
  const line = { time: new Date().toLocaleTimeString("fr-FR"), message };
  events.unshift(line);
  if (events.length > 40) events.pop();
  console.log(`[${line.time}] ${message}`);
}

const active = () => instances.filter((i) => i.state !== "draining");

function freePort() {
  let port = FIRST_PORT;
  while (instances.some((i) => i.port === port)) port += 1;
  return port;
}

/* ---------- Instances ---------- */
function startInstance() {
  seq += 1;
  const inst = { id: seq, name: "instance-" + seq, port: freePort(), state: "starting", requests: 0, inFlight: 0, child: null };
  inst.child = fork(path.join(__dirname, "server.js"), [], {
    env: { ...process.env, PORT: String(inst.port), INSTANCE_NAME: inst.name }
  });
  instances.push(inst);
  log(`${inst.name} : démarrage sur le port ${inst.port}`);

  inst.child.on("exit", () => {
    const index = instances.indexOf(inst);
    if (index !== -1) instances.splice(index, 1);
    if (inst.state === "draining" || stopping) log(`${inst.name} : arrêtée`);
    else log(`${inst.name} : s'est arrêtée de façon inattendue`);
  });

  // On attend que l'instance réponde à la sonde de santé avant de lui envoyer du trafic
  let tries = 0;
  const check = () => {
    if (!instances.includes(inst) || inst.state === "draining") return;
    tries += 1;
    http
      .get({ host: "127.0.0.1", port: inst.port, path: "/api/health", agent: false }, (res) => {
        res.resume();
        if (res.statusCode === 200) {
          inst.state = "running";
          log(`${inst.name} : prête, elle reçoit maintenant du trafic`);
        } else retry();
      })
      .on("error", retry);
  };
  const retry = () => {
    if (tries >= 40) {
      log(`${inst.name} : n'a pas démarré, elle est arrêtée`);
      inst.state = "draining";
      inst.child.kill();
    } else setTimeout(check, 250);
  };
  check();
  return inst;
}

function stopInstance(inst) {
  if (inst.state === "draining") return;
  inst.state = "draining"; // sortie de la rotation : plus aucune nouvelle requête
  log(`${inst.name} : retirée de la rotation, fin des requêtes en cours...`);
  const startedAt = Date.now();
  const wait = () => {
    if (inst.inFlight === 0 || Date.now() - startedAt > 5000) {
      try { inst.child.send({ type: "shutdown" }); } catch (e) { inst.child.kill(); }
      setTimeout(() => inst.child.kill(), 8000).unref();
    } else setTimeout(wait, 100);
  };
  wait();
}

function scaleTo(target, reason) {
  target = Math.max(MIN_INSTANCES, Math.min(MAX_INSTANCES, target));
  const current = active().length;
  if (target === current) return;
  if (target > current) {
    log(`SCALE OUT : ${current} → ${target} instances (${reason})`);
    for (let i = current; i < target; i++) startInstance();
  } else {
    log(`SCALE IN : ${current} → ${target} instances (${reason})`);
    const toStop = active().sort((a, b) => b.id - a.id).slice(0, current - target);
    toStop.forEach(stopInstance);
  }
}

/* ---------- Mesure du trafic et autoscale (exécuté chaque seconde) ---------- */
function tick() {
  const now = Date.now();
  while (recent.length && recent[0] < now - WINDOW_SECONDS * 1000) recent.shift();
  const running = instances.filter((i) => i.state === "running").length || 1;
  stats.rps = recent.length / WINDOW_SECONDS;
  stats.perInstance = stats.rps / running;

  if (!stopping && active().length < MIN_INSTANCES) startInstance();
  if (!autoscale.enabled || stopping) { autoscale.hot = autoscale.cold = 0; return; }

  const a = autoscale;
  const cooling = now - a.lastAction < a.cooldown * 1000;
  if (stats.perInstance > a.outAbove) { a.hot += 1; a.cold = 0; }
  else if (stats.perInstance < a.inBelow) { a.cold += 1; a.hot = 0; }
  else { a.hot = 0; a.cold = 0; }

  if (a.hot >= a.sustainOut && !cooling && active().length < MAX_INSTANCES) {
    scaleTo(active().length + 1, `règle automatique : ${stats.perInstance.toFixed(1)} req/s par instance > ${a.outAbove}`);
    a.lastAction = now; a.hot = 0;
  } else if (a.cold >= a.sustainIn && !cooling && active().length > MIN_INSTANCES) {
    scaleTo(active().length - 1, `règle automatique : ${stats.perInstance.toFixed(1)} req/s par instance < ${a.inBelow}`);
    a.lastAction = now; a.cold = 0;
  }
}

/* ---------- Équilibreur de charge ---------- */
function pickInstance() {
  const running = instances.filter((i) => i.state === "running");
  if (running.length === 0) return null;
  rr += 1;
  return running[rr % running.length];
}

function proxy(req, res) {
  const inst = pickInstance();
  if (!inst) {
    res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Aucune instance disponible pour le moment.");
  }
  recent.push(Date.now());
  inst.requests += 1;
  inst.inFlight += 1;
  let finished = false;
  const done = () => { if (!finished) { finished = true; inst.inFlight -= 1; } };

  const upstream = http.request(
    { host: "127.0.0.1", port: inst.port, method: req.method, path: req.url, headers: req.headers, agent: false },
    (ures) => {
      res.writeHead(ures.statusCode, ures.headers);
      ures.pipe(res);
      ures.on("end", done);
    }
  );
  upstream.on("error", () => {
    done();
    if (!res.headersSent) res.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Erreur de communication avec l'instance.");
  });
  res.on("close", done);
  req.pipe(upstream);
}

/* ---------- Page et API d'administration (chemins en /__) ---------- */
function readBody(req, callback) {
  let data = "";
  req.on("data", (c) => { data += c; if (data.length > 2000) req.destroy(); });
  req.on("end", () => { try { callback(JSON.parse(data || "{}")); } catch (e) { callback(null); } });
}

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

function admin(req, res, url) {
  if (req.method === "GET" && url.pathname === "/__admin") {
    try {
      const html = fs.readFileSync(path.join(__dirname, "demo", "admin.html"));
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(html);
    } catch (e) {
      return sendJson(res, 500, { error: "demo/admin.html introuvable" });
    }
  }

  if (req.method === "GET" && url.pathname === "/__status") {
    return sendJson(res, 200, {
      instances: instances.map((i) => ({ name: i.name, port: i.port, state: i.state, requests: i.requests, inFlight: i.inFlight })),
      active: active().length,
      min: MIN_INSTANCES,
      max: MAX_INSTANCES,
      rps: stats.rps,
      perInstance: stats.perInstance,
      autoscale: { enabled: autoscale.enabled, outAbove: autoscale.outAbove, inBelow: autoscale.inBelow, cooldown: autoscale.cooldown },
      events
    });
  }

  // Les actions de modification exigent l'en-tête X-Demo (envoyé par la page d'administration)
  if (req.method === "POST" && req.headers["x-demo"] !== "1") return sendJson(res, 403, { error: "Interdit" });

  if (req.method === "POST" && url.pathname === "/__scale") {
    const to = url.searchParams.get("to");
    const delta = url.searchParams.get("delta");
    const target = to !== null ? Number(to) : active().length + Number(delta || 0);
    if (!Number.isFinite(target)) return sendJson(res, 400, { error: "Valeur invalide" });
    scaleTo(Math.round(target), "action manuelle");
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "POST" && url.pathname === "/__autoscale") {
    return readBody(req, (body) => {
      const num = (v, min, max, fallback) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Number(v))) : fallback);
      if (!body) return sendJson(res, 400, { error: "Corps invalide" });
      autoscale.enabled = Boolean(body.enabled);
      autoscale.outAbove = num(body.outAbove, 1, 1000, autoscale.outAbove);
      autoscale.inBelow = num(body.inBelow, 0, 1000, autoscale.inBelow);
      autoscale.cooldown = num(body.cooldown, 1, 120, autoscale.cooldown);
      autoscale.hot = autoscale.cold = 0;
      log(`Autoscale ${autoscale.enabled ? "activé" : "désactivé"} (scale out si > ${autoscale.outAbove} req/s par instance, scale in si < ${autoscale.inBelow})`);
      sendJson(res, 200, { ok: true });
    });
  }

  sendJson(res, 404, { error: "Introuvable" });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname.startsWith("/__")) return admin(req, res, url);
  proxy(req, res);
});

server.listen(PROXY_PORT, "127.0.0.1", () => {
  log("Équilibreur de charge prêt");
  console.log(`\n  Boutique        : http://localhost:${PROXY_PORT}`);
  console.log(`  Administration  : http://localhost:${PROXY_PORT}/__admin`);
  console.log("  Arrêt           : Ctrl + C\n");
  startInstance();
});

server.on("error", (err) => {
  console.error(err.code === "EADDRINUSE"
    ? `Le port ${PROXY_PORT} est déjà utilisé. Arrête l'autre serveur ou lance la démo sur un autre port.`
    : err);
  process.exit(1);
});

setInterval(tick, 1000);

function shutdownAll() {
  if (stopping) return;
  stopping = true;
  log("Arrêt de la démo : arrêt de toutes les instances");
  instances.forEach((i) => { try { i.child.send({ type: "shutdown" }); } catch (e) { i.child.kill(); } });
  server.close();
  const waitForChildren = setInterval(() => { if (instances.length === 0) process.exit(0); }, 150);
  setTimeout(() => process.exit(0), 5000).unref();
  waitForChildren.unref();
}
process.on("SIGINT", shutdownAll);
process.on("SIGTERM", shutdownAll);
