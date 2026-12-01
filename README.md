# Suivi de commandes en direct

Dépôt : https://github.com/MyGesDfu/TP_Web_Temps_Reel

## Lancement

```bash
docker compose up --build -d
```

- Boutique : http://localhost:3000
- Suivi d'une commande : http://localhost:3000/suivi.html?id=1

Les données (JsonDB, `data/db.json`) sont dans le volume `db-data`. En local : `npm install` puis `npm run dev`.

## Avancement

- Terminés : F1 à F10, B1, B2, B3, B4.
- Non terminés : aucun.

## API

Erreurs au format `{ "error": "..." }`.

| Route | Corps | Codes |
| --- | --- | --- |
| `GET /api/users`, `/api/products`, `/api/orders` | | 200 |
| `GET /api/users/:id`, `/api/products/:id`, `/api/orders/:id` | | 200, 400 id invalide, 404 |
| `POST /api/orders` | `{ "userId": 1, "productId": 2, "quantity": 1 }` | 201, 400 champ manquant ou invalide, 404 client ou produit inconnu, 409 stock insuffisant |
| `PATCH /api/orders/:id` | `{ "status": "shipped" }` | 200, 400 statut invalide, 404, 409 transition interdite |
| `GET /api/events` | | flux SSE global |
| `GET /api/orders/:id/events` | | flux SSE de la commande, 404 si inconnue, 204 si terminée |
| `GET /api/health` | | 200, avec le nombre d'abonnés SSE connectés |

Transitions autorisées : `preparing → shipped → delivered`, et `preparing → cancelled` (stock rendu). Une commande expédiée passe seule à `delivered` après 20 s.

## SSE

Événements : `order-created`, `order-status-changed`, `order-cancelled` pour les commandes, `stock-updated` pour le stock, et `order-state` (état actuel à l'ouverture du flux d'une commande).

- Le flux d'une commande ne reçoit que ses événements, le tri est fait par le serveur.
- Un abonné est retiré sur `res.on("close")`, la page ferme son `EventSource` sur `pagehide`.
- Chaque événement a un `id` : à la reconnexion, le serveur lit `Last-Event-ID` et renvoie uniquement les événements manqués de la commande.
- Livrée ou annulée : le serveur ferme le flux, la page appelle `source.close()`, et une reconnexion reçoit `204` (le navigateur arrête).
- `retry: 5000` impose 5 s avant chaque reconnexion, et un `: ping` toutes les 15 s garde la connexion ouverte derrière un proxy à 30 s.
