# Relecture de l'espace auteur — 3 décembre 2026

## 1. Portée

- Tickets #513 à #518 (epic #503), PR #546, #547, #548, #549, #551, #552, mergées dans `preprod`.
- Plage : `4245185..c677e06` — 38 fichiers, 1 151 insertions, 150 suppressions.
- Trois relectures indépendantes : serveur `articles` ; front des listes paginées (hook, blog, Mes articles) ; front du brouillon et de la navigation du membre. La documentation est relue contre le code.
- Objet : ce que la revue de chaque ticket, limitée à son diff, ne voit pas — doublon entre tickets, contrat rompu entre couches, décisions qui se contredisent.

## 2. Bilan

| Gravité | Relevés | Retenus | Corrigés (#553) |
|---|---|---|---|
| 🔴 | 0 | 0 | 0 |
| 🟠 | 1 | 1 | 1 |
| 🟡 | 14 | 11 | 10 |

État laissé par les tickets : issues fermées, branches supprimées, epic fermée. Aucun écart.

## 3. Constats et suite donnée

### 🟠 Un brouillon créé depuis le blog disparaît sans retour
`pages/Blog/Blog.tsx` — rencontre de #515 (liste publique sans brouillon) et #516 (case brouillon). À la création, la fenêtre se fermait et la liste publique était rechargée : le brouillon n'y figure pas, et rien ne renvoyait vers « Mes articles ».
**Corrigé** : `onCreated` reçoit l'article créé ; un brouillon affiche « Brouillon enregistré » avec un lien vers Mes articles, sans recharger. Test ajouté, vu tomber sans le correctif.

### 🟡 Serveur (#515)
- **Date de publication sans garde en base** — la règle « publié ⇒ date » était écrite dans `save()`, la commande de démonstration et la migration ; un `bulk_create` passait à côté. **Corrigé** : `CheckConstraint` `article_publie_date` (migration `0007`), test qui la fait jouer.
- **L'admin ne montrait pas la date de publication.** **Corrigé** : colonne et champ en lecture seule.
- **`published_at` servi par la liste sans lecteur au front.** **Corrigé** : retiré du serializer de liste ; le détail le garde.

### 🟡 Formulaire, carte et page d'article (#516)
- **Condition « brouillon » écrite deux fois** (carte et page). **Corrigé** : `MentionBrouillon` reçoit le statut et décide seule.
- **Refus du serveur sur le statut sans test.** **Corrigé** : cas ajouté.
- **Un statut inconnu serait republié** — **Non corrigé, sans chemin** : le type `StatutArticle` n'admet que deux valeurs et `test_les_statuts_d_un_article` fait tomber tout ajout côté serveur ; le code de garde n'aurait aucun cas à traiter.

### 🟡 Mes articles, menu et hook (#513, #517)
- **Lien mobile « Mes articles » recopié** hors de la boucle des liens. **Corrigé** : il rejoint la liste parcourue.
- **Deux tests recouverts** dans `MesArticles.test.tsx` (mention brouillon, page 2), déjà prouvés par `ArticleCard.test.tsx`, `Blog.test.tsx` et le test du hook. **Corrigé** : retirés.
- **Session expirée sur Mes articles sans test.** **Corrigé** : cas ajouté.
- **Rien n'annoncé pendant la première page** (présent avant la plage sur le blog, recopié par Mes articles). **Corrigé** : le hook part en chargement, la liste annonce « Chargement… » et pose `aria-busy`.
- **Commentaire redit** dans le hook. **Corrigé** : retiré.

## 4. Ce qui tient

- Sécurité : brouillon en 404 pour qui n'en est pas l'auteur, 401 au visiteur en écriture ; `mine/` réservé aux membres ; `status` borné ; `published_at` en lecture seule ; auteur par `public_name`.
- Requêtes : `mine/` reprend la jointure de l'auteur, l'extrait calculé en base et la pagination, gardés par le test de coût.
- Couches et doublons : un seul hook et une seule grille pour le blog et Mes articles ; `Page<T>` et la liste des statuts écrits une fois.
- Cohérence entre tickets : ce que le formulaire envoie correspond au serializer d'écriture ; les types du front collent aux serializers.
- Documentation (#518) fidèle au code.

## 5. Retiré à la vérification

- L'image d'un brouillon accessible par son nom d'origine : faux, les couvertures sont réenregistrées sous un nom aléatoire (`preparer_couverture`), par l'API comme par l'admin.
- La perte du focus sur « Voir plus » : comportement antérieur à la plage, effet non démontré.
- Une phrase périmée d'une note interne sur `Page<T>` : déjà connue.
