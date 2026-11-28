# Image de l'application « Le Petit Marché » (Node.js + Express)
FROM node:22-alpine

# Mode production : Express est plus rapide et les dépendances de développement sont ignorées
ENV NODE_ENV=production

WORKDIR /app

# 1) On copie d'abord uniquement les fichiers de dépendances :
#    Docker réutilise cette étape en cache tant que package.json ne change pas.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# 2) Puis le code de l'application (propriétaire : l'utilisateur non administrateur « node »)
COPY --chown=node:node . .

# Dossier des commandes (voir store.js), modifiable par l'utilisateur « node »
RUN mkdir -p /app/data && chown node:node /app/data

# On n'exécute pas l'application en administrateur (bonne pratique de sécurité)
USER node

# Port par défaut en local. Sur Render, la plateforme fournit la variable PORT (server.js la lit).
EXPOSE 3000

# Vérification de santé utilisée par Docker en local (Render utilise son propre « Health Check Path »)
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# « node » est lancé directement (pas via npm) pour recevoir le signal d'arrêt
# et terminer proprement les requêtes en cours (scale in, redéploiement).
CMD ["node", "server.js"]
