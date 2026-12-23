# Cannelune

Site d'une page pour Cannelune, une marque de cannelés **fictive**. Un seul cannelé au rhum et à la vanille, six sauces versées devant le client, trois comptoirs. Aucune vente réelle : rien n'est envoyé, aucune commande n'est transmise.

Projet de portfolio (design et front). Les images sont générées par IA.

**Voir le site : [cannelune.portfolio01.workers.dev](https://cannelune.portfolio01.workers.dev/)**

## Le parcours

1. **Accueil** : le cannelé nature tourne doucement et suit la souris ou le doigt.
2. **Sauces** : six sauces en billes sur un globe en relief, qui tourne lentement et se laisse tirer. Toucher une sauce mène au Nappomatic.
3. **Nappomatic** : on choisit une sauce, on appuie, et on la regarde napper le cannelé. C'est l'expérience, la commande vient ensuite.
4. **Boîtes** : on dit combien de cannelés on veut (1 à 50), le site choisit les boîtes (3, 6, 12 ou 24).
5. **Composer** : « Une seule sauce » pour tout napper d'un coup, ou « Un peu de tout » pour mélanger, cannelé par cannelé, dans des boîtes ouvertes en relief.
6. **Adresses** : on choisit son comptoir parmi trois.
7. **Commande** : récapitulatif, puis les boîtes se ferment et un ticket sort, à montrer au comptoir.

## Choix techniques

- **Vite et TypeScript strict, sans framework d'interface.** Site 100 % statique : ni serveur, ni base de données, ni compte.
- **Une seule dépendance à l'exécution : [three.js](https://threejs.org)**, pour le globe et les boîtes en relief. Un seul moteur 3D partagé, qui dessine la partie la plus visible.
- **Une seule page adaptative de 360 à 1920 px**, avec une mise en page propre au téléphone et à l'ordinateur (bascule à 900 px).
- **Chargement par étapes** : l'accueil et le caramel d'abord, les autres sauces quand on les choisit, la 3D quand on s'en approche.
- **Toujours utilisable** : sans WebGL, une version 2D prend le relais ; avec les animations réduites, rien ne bouge inutilement. Tout se fait au clavier, et les changements sont annoncés aux lecteurs d'écran.
- **État de la commande dans un seul module** (`src/commande.ts`) : règle des boîtes, modes de composition, accords au singulier et au pluriel. Testé à part.
- **Sécurité** : politique de sécurité du contenu stricte (`public/_headers`), aucun script ni style en ligne, aucune requête vers un autre domaine, aucun cookie ni stockage local. Le numéro du ticket est tiré avec `crypto.getRandomValues`.

## Lancer le projet

Il faut Node.js 24.

```bash
npm ci
npm run dev        # développement, sur http://127.0.0.1:5173
npm run build      # site construit dans dist/
npm run preview    # site construit, avec les en-têtes de sécurité, sur http://127.0.0.1:4173
```

Tests :

```bash
npm test                           # règles de la commande (Vitest)
npx playwright install chromium    # une seule fois
npm run build && npm run test:parcours   # parcours complets, téléphone et ordinateur (Playwright)
```

## Polices

Stoke (Sorkin Type Co) et Fahkwang (The Fahkwang Project Authors), sous licence SIL Open Font License 1.1. Les mentions et le texte de la licence sont dans [`public/polices/LICENCE.txt`](public/polices/LICENCE.txt).

## Mention

Cannelune est une marque fictive, créée pour un portfolio. Les images sont générées par IA, et aucune commande n'est transmise.
