<div align="center">
<img alt="Neo Colanode" src="assets/images/neo-colanode-github-cover.jpg">
<p></p>
<a target="_blank" href="https://opensource.org/licenses/Apache-2.0" style="background:none">
    <img src="https://img.shields.io/badge/License-Apache_2.0-blue" style="height: 22px;" />
</a>
<a target="_blank" href="https://github.com/colanode/colanode" style="background:none">
    <img alt="" src="https://img.shields.io/badge/Fork_de-colanode%2Fcolanode-1d4ed8" style="height: 22px;" />
</a>
</div>

# Neo Colanode

### Fork de [Colanode](https://github.com/colanode/colanode) : espace de collaboration open-source, local-first et auto-hébergeable

**Neo Colanode** est un fork de [Colanode](https://github.com/colanode/colanode). Il reprend sa base (chat temps réel, pages riches, bases de données, fichiers, synchronisation local-first via CRDT/Yjs) et y ajoute une API publique, un serveur MCP, une organisation des espaces façon Discord, des diagrammes PlantUML et l'export PDF.

> Neo Colanode n'est pas affilié à l'équipe Colanode. Les services hébergés (app.colanode.com, Colanode Cloud EU/US) et l'image Docker `ghcr.io/colanode/server` appartiennent au projet d'origine et **ne contiennent pas** les fonctionnalités de ce fork.

### Fonctionnalités héritées de Colanode

- **Chat temps réel** : messagerie instantanée pour les équipes et les individus.
- **Pages en texte riche** : documents, wikis et notes dans un éditeur proche de Notion.
- **Bases de données personnalisables** : champs, vues (table, kanban, calendrier).
- **Gestion de fichiers** : stockage et partage dans des workspaces sécurisés.
- **Local-first** : tout est écrit dans une base SQLite locale puis synchronisé en arrière-plan ; l'application fonctionne hors ligne.

### Ce qu'ajoute Neo Colanode

- **Rail d'espaces façon Discord** : chaque espace est une icône permanente dans la barre latérale, réordonnable par glisser-déposer ; l'espace actif est mémorisé.
- **Catégories** : nouveau type de nœud `category` pour regrouper pages, canaux, bases et dossiers à l'intérieur d'un espace, avec glisser-déposer entre catégories.
- **Diagrammes PlantUML** : commande `/plantuml` dans l'éditeur et outil PlantUML dédié (menu *Outils*). Le rendu est fait **100 % en local** (`@plantuml/core` + Graphviz WASM), sans appel réseau.
- **draw.io local** : éditeur draw.io embarqué dans l'application (menu *Outils*), sans `embed.diagrams.net` ni autre service externe. Il est téléchargé une seule fois au build avec `npm run fetch:drawio -w @colanode/scripts` (version et empreinte figées dans `scripts/src/drawio/index.ts`).
- **Présentations** : nœud `presentation` écrit en Markdown **Slidev** ou en HTML/Markdown **Reveal.js**, avec éditeur Monaco, aperçu, vue présentateur (notes, minuteur) et export. Colanode ne fait qu'héberger le deck : la mise en forme vient de ses balises `<style>` et `style=` (seule la taille de la slide est fixée) ; les scripts ne sont jamais exécutés (iframe en sandbox avec CSP). Un bouton **Image** insère une image (1 Mo max) dans la source.
- **Outils** (menu *Outils*, calculés dans le navigateur) : éditeurs PlantUML, Mermaid et draw.io, formateur JSON/YAML, générateur de QR code et de mots de passe, **encodeur / décodeur** (Base64, URL, hex, hachages SHA, lecture de JWT) et **convertisseur d'images** (redimensionner, compresser, WebP/JPEG/PNG).
- **Titre et catégories des pages** : titre modifiable en haut de la page et catégories (`#tag`) propres au workspace, utilisables dans la recherche (Ctrl/Cmd+K) : `#infra sauvegarde`.
- **Volet d'informations des pages** : un bouton ouvre à droite les tags, l'emplacement, l'auteur, les dates, le nombre de mots, le temps de lecture et les sous-pages ; les dates de création et de modification s'affichent sous le titre.
- **Wikis publiables (bêta, à ne pas utiliser)** : fonctionnalité incomplète, qui va changer ; ne publiez aucun wiki pour l'instant. Type d'espace dédié à la documentation (pages, catégories, dossiers, sans canaux ni bases de données), publiable par **lien d'accès secret** ou à une **adresse publique lisible** (`/wiki/doc-produit/guides/premiers-pas` dans l'application web). Le serveur ne fait que servir le **contenu** en JSON ; l'affichage (navigation, sommaire, images, menu mobile) est assuré par l'application web sous `/wiki` (ni recherche ni formulaire : un wiki s'ouvre par son lien secret `/wiki/_/s/<chaîne aléatoire>` ou, s'il est public, par son adresse unique) ; les anciennes adresses d'une page renommée continuent de fonctionner. Les couleurs (accent, fond, texte) se règlent dans les paramètres de publication du wiki. Les diagrammes PlantUML sont affichés sous forme de code source.
- **Pseudo** : choisi à l'inscription (généré pour les comptes existants), il remplace le vrai nom sur les pages publiques.
- **Export PDF / impression** : export d'une page en PDF (A4) sur desktop, impression via une iframe isolée sur le web ; les diagrammes PlantUML sont inclus.
- **API publique REST** (`/api`) : workspaces, espaces, nœuds et documents, avec pagination et versioning, authentifiée par **clé API** (`Authorization: Bearer …`).
- **Clés API** : création, liste et révocation au niveau du compte ou du workspace, depuis l'interface.
- **Serveur MCP** (`apps/mcp`) : permet à un assistant IA (Claude, etc.) de lister les workspaces/espaces/wikis/nœuds, lire un document, créer une page, écrire du Markdown dans un document, lire/créer/écrire une présentation (source Markdown Slidev ou Reveal.js), renommer un nœud et connaître l'adresse d'un wiki publié.

![Aperçu de Colanode](assets/images/colanode-desktop-preview.gif)

## Dernières mises à jour

| Date | Changement |
| --- | --- |
| 03/12/2026 | Outils encodeur / décodeur et convertisseur d'images ; slides libres de leur style (sans Tailwind), iframe en sandbox, insertion d'images ; écran d'erreur au lieu de l'écran blanc ; présentations en pleine hauteur ; mises à jour de sécurité des dépendances ; wikis : JSON + lecteur web |
| 01/12/2026 | Version 2.5.0 (images Docker) et serveur MCP 1.2.0 : visionneuse d'images et de diagrammes (zoom, navigation), sommaire des pages dans la barre latérale, outils en pleine hauteur ; wikis publiables signalés en bêta |
| 30/11/2026 | API publique et serveur MCP 1.2.0 : création et édition des présentations (outils `read_presentation`, `create_presentation`, `write_presentation`) |
| 30/11/2026 | Wikis : le serveur ne sert plus que du JSON, l'affichage passe par le lecteur de l'application web (`/wiki/…`) ; couleurs (accent, fond, texte) réglables par publication |
| 17/11/2026 | Wikis publiables (lien d'accès ou adresse publique), pseudo des comptes, volet d'informations des pages, wikis dans l'API et le serveur MCP 1.1.0 |
| 19/10/2026 | Bloc `/plantuml` dans l'éditeur, outil PlantUML, rendu local ; export PDF incluant les diagrammes |
| 19/10/2026 | Serveur MCP : écriture de documents en Markdown, impression/export PDF |
| 28/09/2026 | Correctifs sur l'API et le réordonnancement de la barre latérale |
| 25/09/2026 | Type de nœud `category`, nouveaux comportements de la barre latérale (glisser-déposer) |
| 25/09/2026 | Package `@colanode/api` (API publique) et première version du serveur MCP |
| 24/09/2026 | Clés API (compte et workspace), routes API, refonte visuelle de la barre latérale (rail d'espaces) |

## Roadmap

> Légende : ✅ fait · 🚧 en cours · ⏳ à faire

| Statut | Fonctionnalité | Notes |
| --- | --- | --- |
| ✅ | Rail d'espaces façon Discord | |
| ✅ | Catégories dans les espaces | |
| ✅ | Bloc et outil PlantUML (rendu local) | |
| ✅ | Export PDF / impression | |
| ✅ | API publique + clés API | |
| ✅ | Serveur MCP (1.2.0 : présentations) | |
| ✅ | Outils encodeur / décodeur et convertisseur d'images | Calculés dans le navigateur |
| ✅ | Présentations Slidev / Reveal.js | Style libre, iframe en sandbox, insertion d'images |
| ✅ | Visionneuse d'images et de diagrammes | Zoom, navigation entre les éléments de la page |
| 🚧 | Wikis publiables (lien d'accès, adresse publique) | Bêta, à ne pas utiliser ; migrations serveur 00034 à 00036 |
| ✅ | Pseudo des comptes et volet d'informations des pages | |
| ⏳ | Recherche globale dans le workspace (Ctrl/Cmd+K, index FTS5 local) | |
| ⏳ | Centre de notifications (mentions) + notifications desktop | |
| ⏳ | Badge non-lu par espace dans le rail | |
| 🚧 | Déploiement de production (images Docker server + web publiées par script) | `hosting/production/` |
| ⏳ | | |
| ⏳ | | |

## Comment ça marche

Neo Colanode comprend une application cliente (web ou desktop) et un serveur auto-hébergé. Une même application peut se connecter à plusieurs serveurs, chacun contenant un ou plusieurs **workspaces**.

### Fonctionnement local-first

Toutes les modifications sont d'abord enregistrées dans une base SQLite locale puis synchronisées avec le serveur par un processus en arrière-plan : vous pouvez continuer à travailler même si votre ordinateur ou le serveur est hors ligne. Les lectures sont aussi locales, donc immédiates.

### Éditions concurrentes

Neo Colanode s'appuie, comme Colanode, sur des **CRDT** (Conflict-free Replicated Data Types) via [Yjs](https://docs.yjs.dev/) pour la collaboration temps réel sur les pages et les enregistrements de bases de données. Les messages et les fichiers n'acceptent pas d'éditions concurrentes et utilisent des tables plus simples.

## Auto-hébergement

> Aucune image Docker Neo Colanode n'est construite par la CI. Pour profiter des fonctionnalités du fork, lancez le serveur depuis les sources (voir [Lancer en local](#lancer-en-local)) ou publiez vos images avec le script de [`hosting/production/`](hosting/production/README.md). Dans `hosting/docker/docker-compose.yaml`, le service `server` (image upstream) est commenté : seules les dépendances (Postgres, Redis, serveur mail, MinIO en option) sont démarrées.

Le dossier [`hosting/`](hosting/) contient le fichier Docker Compose et les configurations de déploiement ; pour Kubernetes, voir [`hosting/kubernetes/`](hosting/kubernetes/) (charts Helm et documentation). Prérequis :

- **Postgres** avec l'extension **pgvector** ;
- **Redis** (ou tout service compatible, ex. Valkey) ;
- un **stockage** pour les fichiers : système de fichiers local par défaut, ou **S3-compatible**, **Google Cloud Storage**, **Azure Blob Storage** ;
- le **serveur API** (`apps/server`).

#### Configuration

- Le fichier `config.json` est la source de vérité. Utilisez `env://NOM_VAR` pour lire une valeur sensible depuis l'environnement, ou `file://chemin/secret.pem` pour inclure le contenu d'un fichier monté (ajoutez `?` pour les rendre optionnels). Seuls `POSTGRES_URL` et `REDIS_URL` sont requis.
- Pour personnaliser :
  1. copiez `apps/server/config.json`, modifiez-le et montez-le dans le conteneur (voir `hosting/docker/docker-compose.yaml`) ;
  2. avec Helm, activez `colanode.configFile.enabled` et passez le fichier via `--set-file colanode.configFile.data=./config.json` (détails dans [`hosting/kubernetes/README.md`](hosting/kubernetes/README.md)) ;
  3. gardez les secrets en variables d'environnement, résolues à l'exécution via `env://`.

Les variables d'environnement ne surchargent pas les champs de configuration classiques : seules les valeurs marquées `env://` sont lues depuis l'environnement.

#### Wikis publics

L'application web (`apps/web`) affiche les wikis publiés sous `/wiki/<adresse>/…` ; le serveur API ne fournit que le contenu, en JSON, sous `<serveur>/public/wikis/<adresse>/…` (pas de HTML, pas de cookie : le secret d'un lien d'accès voyage dans l'en-tête `X-Wiki-Token`, gardé par le navigateur du lecteur).

- Renseignez `web.domain` (et `web.protocol`) dans `config.json` : les adresses des wikis et les liens d'accès (`/wiki/_/s/…`) pointent alors vers l'application web. Sans cela, ils pointent vers le serveur.
- Ajoutez l'origine de l'application web à `cors.origin` (les lecteurs appellent l'API depuis le navigateur).
- L'application web trouve le serveur via `VITE_WIKI_API_URL` (construction), à défaut via le premier serveur de `servers.json` (`COLANODE_SERVER_URL` dans l'image Docker), à défaut sur sa propre origine.
- Le serveur web doit renvoyer `index.html` pour `/wiki/*` (déjà le cas de l'image Docker `apps/web`).
- Les anciennes adresses `/wiki/…` et `/s/…` du serveur ne répondent plus.

### Lancer en local

1. Cloner le dépôt :

   ```bash
   git clone https://github.com/gambsantoine/colanode.git
   cd colanode
   ```

2. Installer les dépendances à la racine :

   ```bash
   npm install
   ```

3. Démarrer les dépendances (Postgres, Redis, serveur mail) depuis la racine, avec stockage fichiers par défaut :

   ```bash
   docker compose -f hosting/docker/docker-compose.yaml up -d
   # ou, avec MinIO pour un stockage S3 :
   docker compose -f hosting/docker/docker-compose.yaml --profile s3 up -d
   ```

4. Lancer les applications voulues :

   **Serveur**

   ```bash
   cd apps/server
   cp .env.example .env   # à adapter
   npm run dev
   ```

   **Web**

   ```bash
   cd apps/web
   npm run dev
   ```

   **Desktop**

   ```bash
   cd apps/desktop
   npm run dev
   ```

### Serveur MCP

Le serveur s'installe sans cloner le repo : seul Node.js 20 ou plus est nécessaire. Créez une clé API dans l'application (paramètres du compte ou du workspace), puis ajoutez le serveur à votre client MCP.

**Claude Code :**

```bash
claude mcp add colanode \
  -e COLANODE_URL=http://localhost:3000 \
  -e COLANODE_API_KEY=<votre clé API> \
  -- npx -y https://github.com/gambsantoine/neo-colanode/releases/download/mcp-v1.2.0/colanode-mcp-1.2.0.tgz
```

**Autres clients MCP** (Claude Desktop, Cursor, etc.) :

```json
{
  "mcpServers": {
    "colanode": {
      "command": "npx",
      "args": [
        "-y",
        "https://github.com/gambsantoine/neo-colanode/releases/download/mcp-v1.2.0/colanode-mcp-1.2.0.tgz"
      ],
      "env": {
        "COLANODE_URL": "http://localhost:3000",
        "COLANODE_API_KEY": "<votre clé API>"
      }
    }
  }
}
```

Pour mettre à jour un client déjà configuré, remplacez l'URL du paquet par celle de la nouvelle version.

Pour publier une nouvelle version, changez `version` dans `apps/mcp/package.json`, puis poussez un tag `mcp-vX.Y.Z` : le workflow `mcp-release.yml` construit le paquet et crée la release GitHub.

## Tests

Les tests utilisent Vitest. Lancez `npm run test` dans le dossier concerné :

| Dossier | Remarque |
| --- | --- |
| `apps/server` | Testcontainers (Postgres, Redis) : Docker doit tourner. Voir [`apps/server/README.md`](apps/server/README.md). Sans Docker : `npm run test:unit` (tests unitaires, base et Redis simulés). |
| `apps/web` | |
| `packages/api` | |
| `apps/mcp` | Conversion Markdown ⇄ document |

`npm run test` à la racine lance les suites via Turbo.

## Crédits & licence

Neo Colanode est un fork de [Colanode](https://github.com/colanode/colanode), créé par l'équipe Colanode. Merci à eux pour le projet d'origine.

Neo Colanode, comme Colanode, est distribué sous [licence Apache 2.0](LICENSE).
