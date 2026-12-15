# Contrat de construction — admission apprenant V1

**Statut : brouillon de développement non activé.** Le SQL associé est conservé sous `docs/migrations/drafts/`; il n'est pas une migration Supabase active et ne doit pas être appliqué.

## Décisions de première tranche

- **Remise du code : manuelle au départ.** L'émission côté serveur produit le code une seule fois et le restitue à l'administrateur autorisé. BA Labs le transmet au candidat approuvé par son canal de choix. Aucun code en clair n'est stocké.
- **Invitation du compte :** opération distincte de la remise du code. Elle sera réalisée côté serveur par Supabase Auth Admin après validation de l'adresse. Aucun compte n'est créé lors du dépôt public de candidature.
- **Automatisation e-mail du code :** reportée. Le mécanisme d'émission doit rester indépendant du canal de remise afin de permettre un adaptateur e-mail ultérieur sans changer le modèle d'autorisation.
- **Entitlement :** distinct de `academy_memberships`. Les rôles `OWNER/ADMIN/EDITOR/REVIEWER` ne sont jamais attribués à un apprenant.

## Schéma préparé

Le brouillon `academy-learner-admission-v1.sql` contient quatre tables :

| Table | Responsabilité |
|---|---|
| `academy_access_applications` | Candidatures, statut, décision et conservation |
| `academy_access_codes` | Hash HMAC du code, durée, consommation et révocation |
| `academy_learner_entitlements` | Droit apprenant lié à un compte Auth |
| `academy_access_events` | Journal d'audit sans code en clair |

Règles intégrées au brouillon :
- RLS activée sur les quatre tables; aucune lecture publique.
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

Secrets/configuration requis au déploiement : `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `TURNSTILE_SECRET_KEY`, `ACADEMY_ALLOWED_ORIGINS`. La fonction n'est pas déployée. Elle devra être déployée sans vérification JWT Supabase, car l'authentification publique repose sur Turnstile et l'allowlist d'origine.

**Blocage avant ouverture publique :** une limitation de débit persistante au niveau IP/réseau doit encore être choisie et testée. Turnstile et l'index anti-doublon ne remplacent pas à eux seuls une politique de rate limiting.

## RPC SQL préparées dans le brouillon

- `academy_review_access_application(uuid,text,text,jsonb)` : Owner/Admin seulement; transitions depuis `SUBMITTED` ou `UNDER_REVIEW`; une approbation exige un périmètre `approved_scope` structuré.
- `academy_register_access_code(uuid,uuid,text,timestamptz)` : service_role seulement; reçoit l'identifiant de l'administrateur vérifié, l'application, le HMAC et l'expiration; remplace proprement une émission active et journalise l'acteur.
- `academy_redeem_access_code(text)` : compte authentifié; verrouille le code, vérifie l'e-mail confirmé, consomme une seule fois et crée l'entitlement avec le périmètre réellement approuvé.
- `academy_manage_learner_entitlement(uuid,text,text)` : Owner/Admin seulement; suspension, réactivation après suspension ou révocation terminale, avec audit.
- `academy_revoke_access_code(uuid,text)` : Owner/Admin seulement; révoque un code encore actif et journalise l'acteur et la note interne.

L'état de candidature passe à `ENROLLED` après consommation du code. Une adresse ne peut donc pas ouvrir une deuxième candidature tant qu'une candidature est en cours ou approuvée avec un code non consommé.

## Interfaces serveur à construire

| Interface | Appelant | Contrat |
|---|---|---|
| `academy-submit-access-application` | Public | Vérifie le jeton anti-robot côté serveur, normalise l'adresse, crée une candidature; réponse neutre contre l'énumération |
| `academy-review-access-application` | Owner/Admin | Liste et fait évoluer les candidatures; note interne jamais retournée au public |
| `academy-issue-access-code` | Owner/Admin | Génère un code cryptographique, stocke son HMAC, révoque toute émission précédente, retourne le secret une seule fois |
| `academy-redeem-access-code` | Compte authentifié | Calcule le HMAC côté serveur puis appelle `academy_redeem_access_code` avec le JWT du compte |
| `academy-manage-learner-entitlement` | Owner/Admin | Suspend ou révoque l'accès sans toucher aux rôles éditoriaux |

Les secrets Supabase privilégiés et le secret HMAC restent exclusivement dans les secrets Edge Function. Le navigateur GitHub Pages ne reçoit jamais ces secrets.

## Contrôles avant activation

1. Vérifier la provenance et l'état réel du schéma distant, notamment l'écart RLS non journalisé décrit dans le rapport de migration.
2. Valider la politique de conservation des candidatures closes, la durée de validité du code et la représentation finale de `access_scope`.
3. Compléter les Edge Functions et les tests d'autorisation, d'anti-énumération, de limitation de débit, d'invitation, de rejeu et de concurrence.
4. Faire relire le SQL puis déplacer une migration validée dans `supabase/migrations/`; le manifeste devra alors être synchronisé avec le journal seulement après application explicitement autorisée.
5. Appliquer la migration et déployer les fonctions uniquement après approbation explicite.

## Tests présents

`tests/access-admission-draft.test.js` vérifie les invariants de séparation des rôles, RLS, non-exposition des codes, confirmation d'e-mail et consommation transactionnelle du code.

Commande : `node --test tests/access-admission-draft.test.js`.

Ces tests sont des contrôles statiques du brouillon SQL; ils ne remplacent pas des tests PostgreSQL/RLS sur un environnement de test.
