# Le Petit Marché

Mini boutique en ligne (Node.js + Express) pour le **TP 2 – Déploiement d'une application Web** (Cloud Computing, ISMAT IGL3).

## Contenu

```
petit-marche/
├── server.js          Serveur Express + API (produits, commandes, infos serveur)
├── package.json       Dépendances et commande de démarrage (npm start)
├── .gitignore
└── public/
    ├── index.html     Page de la boutique (avec les icônes SVG)
    ├── style.css      Styles
    ├── app.js         Catalogue, panier, commande (côté navigateur)
    ├── favicon.svg    Logo de la boutique
    └── images/        Illustrations des produits (fichiers .svg)
```

## Fonctionnalités

- Catalogue de 10 produits camerounais (prix fictifs en FCFA), recherche et filtre par catégorie
- Panier (quantités, suppression), conservé dans le navigateur
- Commande avec nom, téléphone et ville. Le total est **recalculé côté serveur**
- Page d'état `/api/health` et page d'infos `/api/info` (nom du serveur, système, version de Node)

## Remplacer les illustrations par de vraies photos

L'application cherche automatiquement une photo pour chaque produit dans `public/images/`. **Aucun code à modifier** : il suffit de nommer le fichier comme le produit, **en minuscules et sans accent ni espace**.

| Produit | Nom du fichier (sans l'extension) |
|---|---|
| Miel blanc d'Oku | `miel-oku` |
| Café arabica de l'Ouest | `cafe-ouest` |
| Poivre blanc de Penja | `poivre-penja` |
| Cacao en poudre | `cacao-poudre` |
| Huile de palme rouge | `huile-palme` |
| Savon au karité | `savon-karite` |
| Beurre de karité | `beurre-karite` |
| Sac en raphia | `sac-raphia` |
| Statuette en bois sculpté | `statuette-bois` |
| Tissu Ndop | `tissu-ndop` |

Extensions acceptées : `.jpg`, `.jpeg`, `.jfif`, `.png`, `.webp`. Un fichier `.jfif` est un JPEG et fonctionne tel quel (on peut aussi le renommer en `.jpg`). Si aucune photo n'existe pour un produit, l'illustration `.svg` est utilisée.

Exemple : `miel-oku.jfif` copié dans `public/images/` remplace l'illustration du miel.

Conseils :
- Redimensionner les photos à environ 800 x 600 px (moins de 300 Ko). Elles sont recadrées automatiquement au format 4:3.
- Utiliser des minuscules : sur Render (Linux), `Miel-Oku.JPG` ne serait pas trouvé.
- Relancer l'application (`npm start`), puis actualiser la page avec Ctrl + F5.
- Utiliser uniquement des photos que l'on a prises soi-même ou dont l'usage est autorisé (par exemple Unsplash ou Pexels).

## Tester sur son ordinateur (facultatif)

Il faut avoir installé Node.js (version 18 ou plus).

```
npm install
npm start
```

Puis ouvrir http://localhost:3000

## Déployer sur Render (sans carte bancaire)

1. Mettre les fichiers dans un dépôt GitHub (le dossier `node_modules` ne doit pas y être).
2. Sur render.com : **New + > Web Service**, choisir le dépôt.
3. Paramètres : **Runtime** `Node`, **Build Command** `npm install`, **Start Command** `npm start`, **Instance Type** `Free`.
4. Ouvrir l'URL `https://<nom>.onrender.com`.

## Déployer sur Azure App Service

1. Créer la Web App : **Publish** = Code, **Runtime stack** = Node 20 LTS (ou 22 LTS), plan **Free F1**.
2. Compresser le **contenu** du dossier en ZIP (`package.json` doit être à la racine du ZIP, sans `node_modules`).
3. Ouvrir `https://<nom>.scm.azurewebsites.net/ZipDeployUI` et y déposer le ZIP.
4. Azure lance `npm start` automatiquement et fournit le port via la variable `PORT`.

## Points à connaître

- Les commandes sont gardées **en mémoire** : elles disparaissent quand le service redémarre. Une vraie boutique utiliserait une base de données (par exemple Azure SQL Database).
- Sur l'offre gratuite de Render, le service s'endort après 15 minutes sans visite. Le premier chargement suivant est plus long.
- Les produits et les prix sont des exemples et ne correspondent à aucune vraie boutique.

## Pour le compte rendu (lien avec le cours)

- Application hébergée sur un service **PaaS** : on déploie le code, la plateforme gère le serveur et l'OS.
- Le plan (App Service Plan sur Azure, type d'instance sur Render) définit les ressources de calcul.
- L'URL publique rend l'application accessible depuis Internet (cloud public).
- Scalabilité : on pourrait ajouter des instances (horizontal) ou passer à un plan plus puissant (vertical).
