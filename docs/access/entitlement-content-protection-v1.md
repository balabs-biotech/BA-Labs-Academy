# Contrat V1 — protection des contenus apprenants

**Statut : spécification de sécurité, non activée.** Ce document ne constitue ni une migration ni une autorisation de modifier le projet Supabase. Il définit le comportement à implémenter et les critères à valider avant toute ouverture payante.

## 1. Constat vérifié sur le projet Supabase Academy

Lecture seule du projet `xmqxrqdeywfdstyedcwu` le 15 décembre 2026 :

- Les politiques RLS de `content_items` autorisent la lecture anonyme des lignes publiées avec `editorial_status='PUBLISHED'` et `visibility='PUBLIC'`.
- Une seconde politique permet aux membres éditoriaux actifs de lire les brouillons; elle autorise aussi aux utilisateurs authentifiés la lecture des contenus publiés `PUBLIC` ou `DISCOVERABLE`.
- Les politiques publiques de `academy_learning_paths`, `academy_assessments`, leurs questions/options et plusieurs tables de liaison s'appuient sur `status='PUBLISHED'` et `visibility='PUBLIC'`; elles ne consultent aucun entitlement apprenant.
- La politique des assets autorise la lecture des assets dont le contenu parent est publié et `PUBLIC` ou `DISCOVERABLE`. Elle ne consulte aucun entitlement.
- Les rôles éditoriaux sont séparés des futurs droits apprenants, mais les policies de contenu n'ont pas encore de branche d'autorisation par entitlement.
- Les tables `academy_learner_entitlements`, `academy_access_applications`, `academy_access_codes`, `academy_access_events` et `academy_access_submission_rate_limits` ne sont pas présentes dans le schéma actif au moment du contrôle. Elles n'existent que dans le SQL de brouillon.
- Le contrôle de contenu a retourné deux lignes `content_items`, toutes deux `DRAFT / INTERNAL`. Aucun contenu publié n'a été observé dans les tables interrogées à cette date.
- `content_items.business_id` existe et est unique; les relations vers les départements, parcours et programmes utilisent les codes métier attendus.
- `academy_assessment_answer_keys` possède une policy de lecture réservée aux membres éditoriaux, mais le privilège SQL `SELECT` est accordé à `authenticated`. Le brouillon de protection doit retirer ce privilège aux rôles navigateur et réserver la lecture au traitement serveur.
- `academy_assessment_attempts` et `academy_assessment_responses` ont également un privilège SQL `SELECT` pour `anon`, mais le contrôle n'a trouvé que des policies `authenticated` limitées à l'utilisateur propriétaire. `academy_certificates` avait aussi un grant SELECT anonyme sans policy anonyme. Le brouillon retire ces grants anonymes.
- `academy_program_departments`, `academy_program_domains` et `academy_program_node_competencies` exposaient leurs liens dès que le programme parent était public; ils sont maintenant inclus dans la résolution d'accès par programme et compétence.
- Aucun bucket Storage n'est actuellement présent dans le projet (contrôle de `storage.buckets` : résultat vide), et aucune policy Storage n'est définie dans le schéma interrogé.

- Le dépôt public contient sept fichiers complets :
  - `content/modules/mycology/MYC-R01.fr.json`
  - `content/modules/mycology/MYC-R02.fr.json`
  - `content/modules/mycology/MYC-R03.fr.json`
  - `content/modules/mycology/MYC-R04.fr.json`
  - `content/modules/mycology/MYC-R05.fr.json`
  - `content/modules/mycology/MYC-R06.fr.json`
  - `content/modules/mycology/MYC-R07.fr.json`
  Ils contiennent `lessons`, `activities`, `assessments` et `resources`, mais aucun champ `status`, `visibility`, `access` ou `entitlement`. Leur présence dans le dépôt public les rend accessibles indépendamment de l'interface et de GitHub Pages; le statut éditorial éventuel dans une autre source ne les rend pas privés.

Ce constat confirme que l'admission n'est pas déployée et qu'aucun accès premium n'est actuellement démontré comme protégé par entitlement. Les sept modules mycologie doivent être considérés comme publics tant qu'ils restent dans ce dépôt; leur éventuelle classification payante doit être décidée avant toute ouverture commerciale.

## 2. Modèle de visibilité

| Visibilité | Catalogue et métadonnées | Ressource complète |
|---|---|---|
| `PUBLIC` | Publiques sans compte | Publique |
| `DISCOVERABLE` | Découvrable selon la politique catalogue | Pas de fichier complet public par défaut; entitlement requis si la ressource est payante |
| `RESTRICTED` | Visible uniquement dans le périmètre accordé | Entitlement actif requis |
| `INTERNAL` | Membres éditoriaux autorisés uniquement | Membres éditoriaux autorisés uniquement |

Ne pas confondre visibilité du titre/description et droit de télécharger le support complet. Un asset peut être présenté dans le catalogue sans que son URL de stockage soit exposée.

## 3. Contrat canonique de `access_scope`

Le champ JSON de l'entitlement doit suivre un schéma versionné, fermé et sans wildcard :

```json
{
  "version": 1,
  "department_codes": ["MYC"],
  "learning_path_codes": ["MYC-R01"],
  "program_codes": [],
  "assessment_codes": [],
  "content_business_ids": []
}
```

Règles :
- Les clés autorisées sont exactement celles du contrat ci-dessus; les propriétés inconnues sont rejetées.
- Chaque valeur est une chaîne normalisée, non vide, unique dans son tableau et limitée à 120 caractères.
- Les tableaux absents sont interprétés comme vides; ils ne signifient jamais « tout autoriser ».
- Aucun `*`, `ALL`, identifiant utilisateur, rôle éditorial ou règle SQL ne peut être injecté dans le JSON.
- Les identifiants métier sont les codes stables déjà utilisés par l'Atlas et le catalogue, pas des UUID techniques susceptibles de changer.
- Le périmètre est la copie approuvée lors de la revue. Une modification ultérieure doit passer par une action administrative auditée, jamais par le navigateur apprenant.

## 4. Résolution d'accès

Une fonction SQL interne, à droits contrôlés et avec `search_path` fixé, devra déterminer l'accès à partir de `auth.uid()` et d'un entitlement `ACTIVE` :

1. **Ressource directe** : `content_business_ids` contient `content_items.business_id`.
2. **Département** : `department_codes` contient un code relié à la ressource par `content_department_links`.
3. **Parcours** : `learning_path_codes` contient le code d'un parcours contenant cette ressource via `academy_learning_path_items`.
4. **Programme** : `program_codes` contient le code d'un programme auquel la ressource est reliée via `academy_program_node_resources`.
5. **Évaluation** : `assessment_codes` contient le code de l'évaluation; une évaluation liée à un parcours ou programme accordé peut également être accessible si la règle est explicitement validée dans la fonction.

L'autorisation est refusée si l'utilisateur n'a pas d'entitlement, si son statut n'est pas `ACTIVE`, si le contenu est retiré/non publié, si le périmètre est invalide ou si aucune relation ne correspond.

Les rôles `OWNER/ADMIN/EDITOR/REVIEWER` restent traités par les politiques éditoriales existantes; ils ne sont pas des entitlements apprenants.

## 5. Tables et surfaces à couvrir

Une première ébauche SQL non active a été ajoutée dans `docs/migrations/drafts/academy-entitlement-content-protection-v1.sql`. Elle propose la résolution d'accès et le remplacement complet des policies SELECT du graphe principal contenu/parcours/programmes/évaluations. Elle n'est pas encore validée par PostgreSQL et ne couvre pas toutes les surfaces ci-dessous.

La migration finale devra auditer et corriger les policies de lecture des tables suivantes, sans laisser une ancienne policy permissive contourner la nouvelle :

- `content_items`
- `content_department_links`, `content_domain_links`
- `academy_content_assets`
- `academy_learning_paths`, `academy_learning_path_items`, `academy_path_item_prerequisites`
- `academy_programs`, `academy_program_nodes`, `academy_program_node_resources`, `academy_program_node_paths`, `academy_program_node_assessments`
- `academy_assessments`, `academy_assessment_questions`, `academy_assessment_options`, `academy_path_assessments`
- `academy_competencies`, `academy_content_competencies`

PostgreSQL combine les policies permissives avec OR. Ajouter une policy d'entitlement sans retirer ou remplacer les policies publiques trop larges ne sécurise rien. Chaque table doit être examinée avec `pg_policies` après migration.

Le brouillon couvre maintenant les policies de métadonnées des assets : lien externe seulement pour un contenu `PUBLIC`; fichier `SUPABASE_STORAGE` seulement pour un contenu dont l'utilisateur possède l'entitlement. Les URLs externes ne doivent pas servir à livrer du premium, car elles ne sont pas révocables après partage. Le bucket privé, la policy Storage et la fonction Edge de livraison sont maintenant présents sous forme de brouillons. Le contrat SQL Storage est testé sur base jetable; les tests de la fonction Edge restent statiques (lecture du code) et ne valident pas encore un échange HTTP/Auth/Storage réel. Aucun déploiement n'est effectué. Le brouillon ajoute également une vue `academy_content_catalog` (PostgreSQL 17, `security_invoker=false`) qui expose uniquement les champs descriptifs nécessaires aux lignes `PUBLIC/DISCOVERABLE`, sans `destination_url` ni chemins Storage. Le frontend doit encore basculer vers cette vue pour le catalogue. Les tables de compétences et leurs liens aux contenus, évaluations et nœuds de programme sont désormais inclus dans le brouillon. Un droit sur un programme se propage aussi à ses parcours publiés et aux contenus de ces parcours, sans ouvrir les parcours non publiés. Les liaisons programme-département et programme-domaine héritent aussi de l'accès au programme. Les tentatives sont limitées à leur propriétaire, les réponses ne sont lisibles qu'après soumission, et la fonction de démarrage d'une évaluation accepte désormais dans le brouillon les évaluations publiques ou couvertes par un entitlement actif. Les fonctions de correction restent à vérifier séparément.

Les clés de correction et les réponses d'évaluation ne doivent jamais être accessibles au navigateur avant la soumission. Les tables de réponses correctes restent strictement interdites à `anon` et `authenticated`; seule la RPC de correction côté serveur peut les lire. Le contrôle a trouvé un privilège SQL `SELECT` pour `authenticated` sur `academy_assessment_answer_keys`; la policy éditoriale actuelle ne suffit pas à justifier le maintien de ce privilège navigateur. Il a également relevé des privilèges `SELECT` pour `anon` sur les tables de tentatives et réponses. Le brouillon retire ce SELECT anonyme et retarde la lecture des réponses jusqu'à la soumission de la tentative.

## 6. Livraison des fichiers privés

- Les cours JSON, médias, PDF et fichiers complets payants ne doivent pas être intégrés au dépôt public GitHub Pages ni au bundle JavaScript.
- Les sept modules MYC-R01 à MYC-R07 sont actuellement dans le dépôt public, avec leurs corps de cours complets et sans métadonnées d'accès; ils sont donc publics. Aucun déplacement n'est effectué tant que leur classification gratuit/payant n'est pas validée.
- Les métadonnées publiques peuvent rester dans le catalogue Supabase et dans l'Atlas.
- Les supports payants doivent être stockés dans un bucket Supabase Storage privé, sans URL publique persistante. Le projet ne possède actuellement aucun bucket Storage.
- Une fonction Edge source existe dans `supabase/functions/academy-download-content-asset/index.ts`. Elle authentifie le JWT confirmé, vérifie l'entitlement dans le contexte du demandeur, lit les métadonnées via `service_role`, puis délivre une URL signée de 60 secondes. Elle n'est pas déployée. Aucun appel à cette fonction n'a été trouvé dans `src/main.js` ou `src/data.js`; l'intégration frontend reste à faire.
- L'éditeur actuel dans `src/main.js` ne propose que `delivery_type: EXTERNAL_URL` et exige une URL HTTP(S); aucun parcours d'upload privé ou de création d'asset `SUPABASE_STORAGE` n'est présent dans l'interface. La fonction de téléchargement ne peut donc pas encore être utilisée depuis le parcours apprenant.
- Le brouillon de bucket/policy est `docs/migrations/drafts/academy-private-storage-v1.sql`. Il lie le chemin de l'objet à la ligne `academy_content_assets` et au droit actif sur son contenu parent. Les règles Storage doivent être testées indépendamment des policies SQL; connaître un chemin d'objet ne doit pas suffire à le télécharger.
- Aucun secret de service, clé HMAC ou URL signée durable n'est intégré au frontend. L'upload, le remplacement et la suppression restent réservés au service_role dans cette première version.

## 7. Séquence d'implémentation

1. Finaliser et valider le schéma strict de `access_scope`.
2. Écrire une migration brouillon séparée qui crée la fonction de résolution et remplace explicitement chaque policy concernée.
3. Ajouter les tests SQL négatifs/positifs : anonyme, authentifié sans entitlement, entitlement suspendu/révoqué, mauvais département, bon département, bon parcours, ressource retirée, membre éditorial.
4. Valider le brouillon de bucket/policy (36 assertions SQL désormais réussies sur base jetable), puis ajouter des tests d'intégration HTTP de la fonction Edge : Origin autorisée/refusée, JWT absent/invalide, entitlement actif/suspendu/révoqué, asset inexistant, chemin malformé, URL signée et expiration. Intégrer ensuite l'appel dans le frontend; aucun déploiement sans approbation explicite.
5. Sortir les supports premium du dépôt public et vérifier qu'aucun fichier sensible ne reste dans l'historique ou les bundles publics.
6. Vérifier les policies réellement installées dans Supabase sur un environnement de test isolé.
7. Soumettre les scripts à revue, puis demander une autorisation explicite avant toute migration ou déploiement.

## 8. Critères d'acceptation

- Un visiteur anonyme ne lit que les ressources explicitement publiques.
- Un compte sans entitlement ne lit aucune ressource `RESTRICTED`.
- Un entitlement suspendu ou révoqué n'accorde aucun accès.
- Un entitlement actif ne donne accès qu'aux codes inclus dans son périmètre approuvé.
- Un droit accordé pour un département, un parcours, un programme ou une ressource ne déborde pas sur les autres.
- Les questions d'évaluation réservées et leurs options ne sont pas exposées sans autorisation; les clés de réponse ne sont jamais lisibles depuis le client.
- Aucun fichier payant n'est téléchargeable depuis le dépôt public, un bundle client, un bucket public ou une URL durable.
- La révocation est effective sur les nouvelles demandes de contenu; une URL déjà signée reste utilisable jusqu'à son expiration, plafonnée ici à 60 secondes.

**État : partiellement préparé, non activé.** Les brouillons SQL et le code source de la fonction Edge existent; les tests SQL Storage passent sur base jetable et les tests Edge sont statiques uniquement. La fonction n'est pas déployée, le frontend ne l'appelle pas encore, l'éditeur ne permet pas d'enregistrer un fichier Storage privé et aucun contrôle de sécurité premium n'est actif en production. Avant déploiement, la liste `ACADEMY_ALLOWED_ORIGINS` doit être configurée.
