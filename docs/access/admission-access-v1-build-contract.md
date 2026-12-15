# Contrat de construction — admission apprenant V1

**Statut : brouillon de développement non activé.** Le SQL associé est conservé sous `docs/migrations/drafts/`; il n'est pas une migration Supabase active et ne doit pas être appliqué.

## Décisions de première tranche

- **Remise du code : manuelle au départ.** L'émission côté serveur produit le code une seule fois et le restitue à l'administrateur autorisé. BA Labs le transmet au candidat approuvé par son canal de choix. Aucun code en clair n'est stocké.
- **Création du compte :** elle est laissée à l'apprenant via la route d'activation, avec confirmation d'e-mail Supabase Auth. L'inscription ne crée aucun entitlement. L'accès n'est accordé qu'après approbation et consommation du code lié à l'adresse confirmée. L'invitation Auth Admin automatique n'est pas implémentée dans cette tranche.
- **Automatisation e-mail du code :** reportée. Le mécanisme d'émission doit rester indépendant du canal de remise afin de permettre un adaptateur e-mail ultérieur sans changer le modèle d'autorisation.
- **Entitlement :** distinct de `academy_memberships`. Les rôles `OWNER/ADMIN/EDITOR/REVIEWER` ne sont jamais attribués à un apprenant.

## Schéma préparé

Le brouillon `academy-learner-admission-v1.sql` contient cinq tables :

| Table | Responsabilité |
|---|---|
| `academy_access_applications` | Candidatures, statut, décision et conservation |
| `academy_access_codes` | Hash HMAC du code, durée, consommation et révocation |
| `academy_learner_entitlements` | Droit apprenant lié à un compte Auth |
| `academy_access_events` | Journal d'audit sans code en clair |
| `academy_access_submission_rate_limits` | Compteur persistant par IP pseudonymisée HMAC |

Règles intégrées au brouillon :
- RLS activée sur les cinq tables; aucune lecture publique.
- Candidatures et audit lisibles uniquement par Owner/Admin.
- Entitlement lisible par le compte concerné et Owner/Admin.
- Codes non lisibles directement par les rôles navigateur.
- Un seul code émis actif par candidature; une candidature approuvée reste unique par adresse jusqu'à consommation du code, puis passe à `ENROLLED`.
- Consommation par RPC transactionnelle, avec verrouillage de la ligne, compte authentifié, e-mail confirmé et égalité stricte avec l'adresse approuvée.
- Le code expiré, révoqué, déjà consommé, associé à une candidature non approuvée ou présenté par une autre adresse est refusé.
- Le rejeu du même code par le même compte retourne un état idempotent uniquement si l'entitlement correspondant existe déjà.

## Edge Function de candidature préparée

Source : `supabase/functions/academy-submit-access-application/index.ts`.

- Route publique `POST`, sans secret navigateur; appel DB via service_role uniquement côté Edge.
- CORS fermé par allowlist `ACADEMY_ALLOWED_ORIGINS`.
- Vérification Turnstile côté serveur et correspondance du hostname avec l'origine autorisée.
- Limite de corps à 8 KiB, validation des champs et normalisation de l'e-mail.
- Réponse neutre `202 { accepted: true }` même lorsqu'une candidature active existe déjà, afin de ne pas confirmer l'existence d'une adresse.
- Aucun détail de candidature, e-mail, motivation, jeton ou secret n'est écrit dans les logs.

Configuration requise avant déploiement : `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `TURNSTILE_SECRET_KEY`, `RATE_LIMIT_HMAC_SECRET` (32 caractères aléatoires minimum) et `ACADEMY_ALLOWED_ORIGINS`. La clé publique `ACADEMY_TURNSTILE_SITE_KEY` doit être renseignée dans `src/config.js`; elle n'est pas secrète. La fonction n'est pas déployée. Elle devra être déployée sans vérification JWT Supabase, car l'authentification publique repose sur Turnstile et l'allowlist d'origine.

**Limitation de débit préparée, non activée :** le brouillon SQL contient maintenant une table de compteurs et une RPC atomique; l'Edge Function appelle cette RPC avec un HMAC de l'IP. Le seuil préparé est de 10 requêtes par heure. Cette protection reste inactive tant que la migration et la fonction ne sont pas déployées; la provenance de `cf-connecting-ip` doit être testée sur le chemin réel avant toute ouverture publique.

## RPC SQL préparées dans le brouillon

- `academy_review_access_application(uuid,text,text,jsonb)` : Owner/Admin seulement; transitions depuis `SUBMITTED` ou `UNDER_REVIEW`; une approbation exige un périmètre `approved_scope` structuré.
- `academy_register_access_code(uuid,uuid,text,timestamptz)` : service_role seulement; reçoit l'identifiant de l'administrateur vérifié, l'application, le HMAC et l'expiration; remplace proprement une émission active et journalise l'acteur.
- `academy_redeem_access_code(text)` : compte authentifié; verrouille le code, vérifie l'e-mail confirmé, consomme une seule fois et crée l'entitlement avec le périmètre réellement approuvé.
- `academy_manage_learner_entitlement(uuid,text,text)` : Owner/Admin seulement; suspension, réactivation après suspension ou révocation terminale, avec audit.
- `academy_revoke_access_code(uuid,text)` : Owner/Admin seulement; révoque un code encore actif et journalise l'acteur et la note interne.

L'état de candidature passe à `ENROLLED` après consommation du code. Une adresse ne peut donc pas ouvrir une deuxième candidature tant qu'une candidature est en cours ou approuvée avec un code non consommé.

## Interfaces serveur préparées

Les trois fonctions Edge de candidature, d'émission et de consommation ont du code source dans le dépôt, mais ne sont pas déployées.

| Interface | Appelant | Contrat |
|---|---|---|
| `academy-submit-access-application` | Public | Vérifie le jeton anti-robot côté serveur, normalise l'adresse, crée une candidature; réponse neutre contre l'énumération |
| `academy-review-access-application` | Owner/Admin | Liste et fait évoluer les candidatures; note interne jamais retournée au public |
| `academy-issue-access-code` | Owner/Admin | Génère un code cryptographique, stocke son HMAC, révoque toute émission précédente, retourne le secret une seule fois |
| `academy-redeem-access-code` | Compte authentifié | Calcule le HMAC côté serveur puis appelle `academy_redeem_access_code` avec le JWT du compte |
| `academy-manage-learner-entitlement` | Owner/Admin | Suspend ou révoque l'accès sans toucher aux rôles éditoriaux |

Les secrets Supabase privilégiés, `TURNSTILE_SECRET_KEY`, `RATE_LIMIT_HMAC_SECRET` et `ACCESS_CODE_HMAC_SECRET` restent exclusivement dans les secrets Edge Function. Le navigateur GitHub Pages ne reçoit jamais ces secrets. `ACCESS_CODE_TTL_HOURS` doit être défini selon la durée métier retenue.

## Limitation de débit persistante préparée

- Clé de regroupement : HMAC-SHA-256 de l'adresse IP reçue dans `cf-connecting-ip`; aucune adresse IP brute n'est envoyée à Postgres ni conservée dans la table.
- Fenêtre fixe : 1 heure; seuil : 10 soumissions par IP et par fenêtre.
- Stockage : `academy_access_submission_rate_limits`; RPC atomique `academy_consume_access_submission_rate_limit`, exécutable uniquement par `service_role`.
- La fonction Edge échoue fermée si l'en-tête IP manque/est invalide, si le secret HMAC manque, ou si la RPC est indisponible. Une réponse `429` inclut `Retry-After`.
- Nettoyage opportuniste des lignes inactives depuis 48 heures; ce mécanisme doit être surveillé et pourra être remplacé par une tâche de maintenance dédiée si le volume augmente.

Secret Edge requis : `RATE_LIMIT_HMAC_SECRET` (au moins 32 caractères aléatoires, distinct du secret Turnstile).

**Vérification obligatoire avant activation :** Supabase documente la présence de `cf-connecting-ip` dans les métadonnées d'ingress, mais ne formule pas dans sa documentation une garantie complète de résistance à l'usurpation pour tous les chemins d'accès. Avant ouverture publique, tester l'endpoint sur le domaine réel avec une valeur `CF-Connecting-IP` forgée et vérifier que l'en-tête reçu par la fonction correspond toujours à l'IP de connexion réelle. Si ce contrôle échoue ou si le chemin n'est pas couvert, ne pas utiliser cette source comme identité de limitation.


## Fonctions d'émission et d'activation préparées

- `academy-issue-access-code` : authentifie l'administrateur auprès de `/auth/v1/user`, génère un code aléatoire de 192 bits, calcule son HMAC-SHA-256 et appelle la RPC de registre avec l'identifiant utilisateur vérifié. Le code en clair est renvoyé une seule fois à l'administrateur; il n'est ni stocké ni journalisé.
- `academy-redeem-access-code` : exige un compte authentifié et confirmé, calcule le HMAC du code fourni et appelle la RPC avec le JWT de l'apprenant afin que `auth.uid()` reste l'identité de l'appelant. La RPC consomme le code atomiquement et renvoie l'état de l'entitlement.
- Module commun : `supabase/functions/_shared/access-code.ts` (génération cryptographique, HMAC, validation Auth, CORS et lecture bornée du corps).
- Les trois endpoints déclarent `verify_jwt = false` pour gérer les prérequêtes CORS. La candidature publique repose sur Turnstile; les deux endpoints privés valident explicitement le JWT via `/auth/v1/user` avant toute opération. La désactivation de la vérification passerelle n'est donc jamais utilisée comme substitut à l'authentification applicative.
- La durée du code n'est pas figée dans le code : `ACCESS_CODE_TTL_HOURS` doit être configuré entre 1 et 720 heures après décision métier. Le même `ACCESS_CODE_HMAC_SECRET` (au moins 32 caractères aléatoires) doit être configuré sur les fonctions d'émission et de consommation.
- L'émission nécessite `SUPABASE_SERVICE_ROLE_KEY`; la consommation utilise `SUPABASE_PUBLISHABLE_KEY` ou `SUPABASE_ANON_KEY` avec le JWT de l'apprenant.

## Intégration frontend GitHub Pages préparée

- Navigation publique vers `#/candidature`; le formulaire reste volontairement fermé tant que `ACADEMY_TURNSTILE_SITE_KEY` est vide. La clé publique pourra être renseignée dans `src/config.js`; aucun secret Turnstile n'est placé dans le frontend.
- Route `#/activation` : création de compte, connexion, confirmation d'e-mail et saisie du code personnel. Le retour Auth implicit est récupéré depuis le fragment URL, la session est enregistrée, puis le navigateur est dirigé vers l'activation.
- Route `#/administration` : la file des candidatures n'est rendue qu'aux membres Owner/Admin actifs. L'approbation exige un périmètre JSON explicite; le code n'est montré qu'une fois après émission.
- `src/data.js` expose les appels Edge/RPC correspondants et charge les candidatures seulement pour les administrateurs actifs.
- Les pages réutilisent les composants et tokens visuels Academy existants; le site reste une application statique GitHub Pages.

## Préconditions Auth et protection des contenus

La spécification complète des droits apprenants, des policies RLS à remplacer et de la livraison des fichiers privés est décrite dans `docs/access/entitlement-content-protection-v1.md`. Elle n'est pas encore implémentée.

- Activer la confirmation d'adresse e-mail dans Supabase Auth.
- Ajouter l'URL exacte `https://balabs-biotech.github.io/BA-Labs-Academy/` à la liste des Redirect URLs autorisées.
- La récupération de session actuellement implémentée traite le retour Auth par jetons dans le fragment (flux implicit). Si le projet est configuré en PKCE, il faut implémenter et tester l'échange du code PKCE avant d'activer l'inscription.
- Le modèle `academy_learner_entitlements.access_scope` est encore un contrat JSON non finalisé. Les policies qui relient cet entitlement aux départements, parcours, modules et contenus premium restent à concevoir et à tester.
- En conséquence, cette tranche ne rend pas encore de contenu premium privé. Ne pas placer de leçons confidentielles dans les fichiers JSON ou bundles servis publiquement par GitHub Pages.

## Contrôles avant activation

1. Vérifier la provenance et l'état réel du schéma distant, notamment l'écart RLS non journalisé décrit dans le rapport de migration.
2. Valider la politique de conservation des candidatures closes, la durée de validité du code et la représentation finale de `access_scope`.
3. Tester en environnement isolé les Edge Functions de candidature, d'émission et de consommation; vérifier l'authentification, l'anti-énumération, le rate limiting, les rejeux et les appels concurrents. Vérifier expérimentalement la fiabilité de l'en-tête IP avant d'activer le formulaire.
4. Faire relire le SQL puis déplacer une migration validée dans `supabase/migrations/`; le manifeste devra alors être synchronisé avec le journal seulement après application explicitement autorisée.
5. Appliquer la migration et déployer les fonctions uniquement après approbation explicite.

## Tests présents

`tests/access-admission-draft.test.js` vérifie les invariants de séparation des rôles, RLS, non-exposition des codes, confirmation d'e-mail et consommation transactionnelle du code.

Commande : `node --test tests/access-admission-draft.test.js`.

Ces tests sont des contrôles statiques du brouillon SQL; ils ne remplacent pas des tests PostgreSQL/RLS sur un environnement de test.
