# Admission et accès apprenant — proposition V1

**Statut : proposition technique non appliquée.** Ce document définit le contrat à valider avant toute migration ou activation du workflow. Il ne crée aucun compte, code, table ou droit d'accès.

## 1. Objectif et séparation des rôles

Le workflow cible est :

`Candidature publique → examen BA Labs → approbation → invitation du compte → code individuel → activation de l'accès apprenant`.

Les rôles internes existants `OWNER`, `ADMIN`, `EDITOR` et `REVIEWER` restent exclusivement éditoriaux/administratifs. Un apprenant ne doit jamais être ajouté à `academy_memberships` avec un rôle éditorial. L'accès aux formations doit reposer sur une entitlement apprenant distincte.

La création publique libre de comptes reste désactivée.

## 2. Données minimales proposées

### `academy_access_applications`

- `id` UUID, `created_at`, `updated_at`
- `full_name`, `email_normalized`
- `requested_scope` (univers ou famille de contenus demandée)
- `motivation` (facultative, longueur plafonnée)
- `status`: `SUBMITTED`, `UNDER_REVIEW`, `APPROVED`, `REJECTED`, `WITHDRAWN`
- `reviewed_by`, `reviewed_at`, `decision_note` (note interne)
- `retention_until` pour la purge des candidatures closes

Ne pas collecter de pièce d'identité, adresse postale, date de naissance ou information sensible pour ce besoin.

### `academy_access_codes`

- `id` UUID, `application_id` FK unique, `email_normalized`
- `code_hash` uniquement (jamais le code en clair)
- `status`: `ISSUED`, `REDEEMED`, `EXPIRED`, `REVOKED`
- `issued_at`, `expires_at`, `redeemed_at`, `redeemed_by`
- empreinte/événement d'audit pour émission, révocation et consommation

Un code est aléatoire, à usage unique, lié à l'adresse approuvée, à durée limitée et affiché une seule fois lors de son émission. Toute réémission révoque le code précédent.

### `academy_learner_entitlements`

- `user_id` UUID PK/FK vers `auth.users`
- `application_id` FK unique
- `status`: `ACTIVE`, `SUSPENDED`, `REVOKED`
- `access_scope` (périmètre effectivement accordé)
- `granted_at`, `granted_by`, `updated_at`

Cette table porte l'autorisation d'accès apprenant. Elle ne confère aucun droit éditorial.

## 3. Contrat des opérations

| Opération | Appelant | Effet attendu |
|---|---|---|
| Déposer une candidature | Public | Crée une candidature `SUBMITTED`; aucun compte ni droit n'est créé |
| Examiner une candidature | Owner/Admin | Passe à `UNDER_REVIEW`; note interne facultative |
| Décider | Owner/Admin | `APPROVED` ou `REJECTED`; journalise l'auteur et la date |
| Émettre l'accès | Owner/Admin | Génère un code à usage unique, stocke son hash, déclenche l'invitation du compte |
| Consommer le code | Utilisateur authentifié invité | Vérifie code, e-mail, expiration et statut; consomme atomiquement le code et active l'entitlement |
| Suspendre/révoquer | Owner/Admin | Coupe l'accès apprenant sans modifier les rôles internes |

Les noms définitifs des RPC / Edge Functions seront fixés dans la migration validée. Le navigateur ne doit jamais écrire directement dans ces tables.

## 4. Sécurité obligatoire

1. **Candidature publique :** endpoint Edge Function dédié, validation stricte, plafonds de taille, limitation de débit et protection anti-robot (Turnstile ou contrôle équivalent). Réponse neutre pour éviter l'énumération d'adresses.
2. **Administration :** revue et décision contrôlées côté serveur par les fonctions Owner/Admin; RLS activée sur toutes les tables.
3. **Code :** générateur cryptographiquement sûr; hash avec secret serveur; comparaison en temps constant si applicable; code non journalisé; expiration; révocation; consommation transactionnelle et idempotence.
4. **Identité :** le code ne peut être consommé que par un compte authentifié dont l'e-mail confirmé correspond à l'e-mail approuvé.
5. **Invitation :** création/invitation du compte par une fonction serveur utilisant le secret Supabase; aucun secret privilégié dans GitHub Pages ou le navigateur.
6. **Autorisation :** les lectures de contenus payants et les supports privés doivent être protégés côté backend/RLS/Storage. Masquer un lien dans l'interface n'est pas une barrière d'accès.
7. **Audit et conservation :** tracer les décisions et transitions; purger les candidatures rejetées/abandonnées selon une durée définie; ne jamais exposer les notes internes ni les hashes de codes au public.

## 5. Intégration frontend attendue

- Ajouter une page publique « Demander un accès » qui soumet uniquement une candidature.
- Ajouter dans la console Owner/Admin une file de candidatures avec filtres par statut, détail minimal, décision et émission/révocation.
- Ajouter un écran de consommation de code accessible après invitation/connexion.
- Ajouter un état explicite dans l'espace apprenant : candidature en attente, refusée, code à utiliser, accès actif ou accès suspendu.
- Contrôler les contenus et supports protégés par l'entitlement serveur; ne pas considérer le contrôle de route JavaScript comme une sécurité.
- Ne pas afficher de bouton « créer un compte » tant que le mécanisme d'invitation et de consommation n'est pas opérationnel.

## 6. Ordre d'implémentation

1. Vérifier l'état réel des migrations déjà appliquées et établir le schéma de référence.
2. Valider ce contrat et les durées de conservation / expiration.
3. Préparer puis relire la migration et les Edge Functions; tests RLS, anti-énumération, rejeu de code, code expiré, mauvais e-mail, révocation et concurrence.
4. Appliquer la migration uniquement après autorisation explicite.
5. Déployer les fonctions serveur et secrets, puis connecter le frontend.
6. Tester en environnement contrôlé avec des comptes de test avant toute ouverture publique.

## 7. État de réconciliation des migrations

La dérive historique des migrations a été traitée dans la branche de travail, sans modifier le projet Supabase :

- Les 15 sources DB-only ont été récupérées depuis le journal Supabase.
- Le dossier actif `supabase/migrations/` contient maintenant 63 fichiers, un par version distincte du journal.
- Les 63 préfixes actifs correspondent aux 63 versions enregistrées; aucune collision de préfixe et aucun fichier actif hors journal ne subsistent.
- Les 63 anciens fichiers locaux ont été conservés dans `supabase/migrations-archive/pre-canonicalization/`, hors du dossier actif.
- Les variantes qui élargissaient certains droits ou contrats locaux n'ont pas été réintroduites dans les sources canoniques. Toute correction doit passer par une nouvelle migration versionnée.

Un contrôle complémentaire du schéma a relevé un cas distinct : les grants et politiques RLS actuels des tables de mapping programme incluent des effets décrits par l'ancien fichier local `20261122019800`, absent du journal. Le fichier `20261122019700` semble redondant pour les grants. Les deux sources restent archivées; l'effet non journalisé doit être expliqué ou faire l'objet d'une réparation d'historique autorisée avant de déclarer le schéma entièrement reproductible.

Le manifeste de référence est `supabase/migration-journal-manifest.json`. Le contrôle structurel est automatisé par `npm run validate:migrations`, intégré au workflow CI Academy existant. Le rapport de réconciliation conserve le détail des écarts et de la reconstruction : [rapport d'audit](../migrations/academy-migration-reconciliation-audit.md).

**Limite actuelle :** la correspondance des versions et des fichiers a été contrôlée dans Git et comparée au journal distant. La validation par Supabase CLI (`migration list`, `db diff`), les advisors et les tests PostgreSQL n'ont pas encore été exécutés. La canonisation ne prouve donc pas que le schéma distant est identique à ce que produirait une reconstruction locale.

Aucun `db push`, `migration repair`, `apply_migration`, changement de schéma ou modification de données n'a été effectué. La PR reste en brouillon et aucune activation de l'admission n'est autorisée à ce stade.

## 7 bis. Décisions à figer avant activation

Les paramètres suivants restent à valider avant activation :

- Durée de conservation des candidatures rejetées ou abandonnées (`retention_until`).
- Durée de validité du code individuel et procédure de réémission.
- Définition du périmètre d'accès (`access_scope`) : univers, parcours, catalogue ou combinaison de ces niveaux.
- Fournisseur anti-robot et limites de débit adaptées à l'exposition publique.

**Décision de première tranche :** remise manuelle du code par BA Labs après émission côté serveur; l'invitation du compte reste une opération distincte côté serveur. L'automatisation de l'envoi du code par e-mail est reportée, sans bloquer l'évolution future du canal de remise.



## 9. État technique observé avant implémentation

Inventaire en lecture seule du projet Academy :

- Les tables `academy_access_applications`, `academy_access_codes` et `academy_learner_entitlements` n'existent pas encore.
- `academy_memberships` porte les rôles internes `OWNER/ADMIN/EDITOR/REVIEWER`; elle ne doit pas être réutilisée comme table d'accès apprenant.
- `academy_path_enrollments` et `academy_path_item_progress` suivent l'inscription et la progression par parcours; elles ne constituent pas une entitlement générale à l'Academy.
- Aucune Edge Function n'est actuellement déployée dans le projet.

Le workflow nécessitera donc une nouvelle migration SQL, au moins une Edge Function serveur pour les opérations publiques/administratives sensibles, un mécanisme d'envoi d'e-mail configuré et des tests d'autorisation. Le navigateur GitHub Pages ne recevra jamais de secret privilégié. Aucune de ces ressources n'a été créée ou déployée dans cette étape.

## 10. Première tranche préparée

Le schéma SQL de départ est rédigé dans `docs/migrations/drafts/academy-learner-admission-v1.sql`. Il sépare les candidatures, les codes, les entitlements apprenants et les événements d'audit; il inclut RLS et une RPC de consommation transactionnelle d'un code après confirmation de l'adresse e-mail.

Le contrat d'implémentation et les interfaces serveur prévues sont décrits dans [le contrat de construction V1](admission-access-v1-build-contract.md). Les tests statiques sont dans `tests/access-admission-draft.test.js`. La source de l'Edge Function publique de candidature est préparée dans `supabase/functions/academy-submit-access-application/`; elle exige Turnstile et une allowlist CORS, mais reste non déployée. La limitation de débit persistante est maintenant préparée (HMAC IP, 10 requêtes/heure, fail-closed), mais sa source IP doit être vérifiée sur l'ingress Supabase réel avant ouverture publique. Les sources d'émission d'un code à usage unique et de consommation par l'apprenant sont également préparées; l'émission authentifie l'administrateur et renvoie le code en clair une seule fois, tandis que la consommation transmet le JWT apprenant à la RPC. La configuration Edge impose une validation Auth applicative explicite pour les routes protégées.

**Important :** ce SQL reste un brouillon hors du dossier de migrations actives. Aucune table n'a été créée dans Supabase, aucun compte ou code n'a été émis, et aucune fonction Edge n'a été déployée. Les tests statiques ne remplacent pas une validation PostgreSQL/RLS réelle.

## 11. Hors périmètre de cette proposition

- Aucun changement de rôle Owner/Admin/Editor/Reviewer.
- Aucun auto-enregistrement public.
- Aucun paiement en ligne ou facturation.
- Aucun changement d'hébergement : le frontend reste sur GitHub Pages.
- Aucun changement du projet Supabase BA Labs.
- Aucun accès au LIMS, POC ou à l'espace public Notion.
