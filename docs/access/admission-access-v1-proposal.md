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

## 7. Point de blocage détecté dans le dépôt

L'arborescence actuelle contient deux paires de migrations partageant le même préfixe de version :

- `20261122017500` : `academy_training_attendance_evidence_integrity` et `academy_training_partner_scope_integrity`
- `20261122018000` : `academy_programme_hierarchy` et `academy_public_training_catalog_read`

Les versions de migration doivent être uniques. Avant d'ajouter une nouvelle migration ou de renommer ces fichiers, il faut comparer les fichiers au journal réel `supabase_migrations.schema_migrations` du projet Academy. Ne pas renommer à l'aveugle : une migration déjà appliquée ne doit pas être rejouée sous une nouvelle version, et une migration omise ne doit pas être considérée comme appliquée. Aucun changement de base n'a été effectué dans le cadre de cet audit.

## 8. Hors périmètre de cette proposition

- Aucun changement de rôle Owner/Admin/Editor/Reviewer.
- Aucun auto-enregistrement public.
- Aucun paiement en ligne ou facturation.
- Aucun changement d'hébergement : le frontend reste sur GitHub Pages.
- Aucun changement du projet Supabase BA Labs.
- Aucun accès au LIMS, POC ou à l'espace public Notion.
