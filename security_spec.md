# Spécification de sécurité Firestore — Genesis World

## 1. Invariants de données
- Chaque profil `/users/{userId}` appartient exclusivement à `request.auth.uid == userId` et ne contient pas de PII superflue (pas d'email, pas de téléphone).
- Chaque monde `/users/{userId}/worlds/{worldId}` appartient strictement à son propriétaire (`ownerId == userId == request.auth.uid`).
- Les identifiants de chemin (`userId`, `worldId`) doivent respecter `^[a-zA-Z0-9_\-]+$` et `size() <= 128`.
- Les horodatages `createdAt` et `updatedAt` sont imposés côté serveur via `request.time`.
- Les tableaux sont strictement bornés pour prévenir l'épuisement de quota et le dépassement de la limite de document de 1 Mo.
- Les champs `ownerId`, `worldId`, `seed`, `archetype`, `width`, `height`, `createdAt` sont immuables après création.

## 2. Payloads de test ("Dirty Dozen")
1. **Usurpation de propriétaire (create)**: `{ ownerId: "other-uid", ... }` -> REFUSÉ.
2. **Champ fantôme (create)**: `{ ..., isAdmin: true }` -> REFUSÉ.
3. **Modification de propriétaire (update)**: `{ ownerId: "attacker" }` -> REFUSÉ.
4. **Horodatage falsifié (create)**: `{ createdAt: "2020-01-01T00:00:00Z" }` -> REFUSÉ.
5. **Horodatage falsifié (update)**: `{ updatedAt: "2099-01-01T00:00:00Z" }` -> REFUSÉ.
6. **ID poisonné**: `/users/{uid}/worlds/bad$id!...` -> REFUSÉ.
7. **Chaîne de terrain géante**: `terrainRle.size() > 120000` -> REFUSÉ.
8. **Nom vide ou trop long**: `name: ""` ou `name.size() > 80` -> REFUSÉ.
9. **Archétype invalide**: `archetype: "matrix"` -> REFUSÉ.
10. **Saison invalide**: `season: "Mousson"` -> REFUSÉ.
11. **Tableau surdimensionné**: `citizens.size() > 350` -> REFUSÉ.
12. **Lecture non autorisée d'un autre utilisateur**: `get /users/otherUid/worlds/w1` -> REFUSÉ.
