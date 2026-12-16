# Audit de réconciliation des migrations Academy

**Date de contrôle : 15 décembre 2026**  
**Référence initiale : branche `main` du dépôt `BA-Labs-Academy`; suivi et corrections documentés sur `docs/learner-admission-access-contract-v1`.**  
**Base contrôlée : projet Supabase Academy `xmqxrqdeywfdstyedcwu`**  
**Nature du contrôle : lecture seule. Aucune migration, donnée ou configuration n'a été modifiée.**

## Résultat exécutif

Le dépôt contient 48 fichiers SQL de migration. Le journal `supabase_migrations.schema_migrations` contient 63 lignes.

La comparaison a porté sur le nom normalisé de chaque migration et sur l'empreinte MD5 du SQL local complet comparée à l'empreinte de `array_to_string(statements, E'\\n')` stocké dans Supabase.

| Résultat | Nombre |
|---|---:|
| Fichiers locaux avec SQL identique à une entrée du journal | 28 |
| Fichiers locaux avec entrée de même nom mais empreinte SQL différente | 18 |
| Fichiers locaux sans entrée de même nom dans le journal | 2 |
| Entrées du journal dont le nom n'existe pas localement | 15 |
| Lignes du journal | 63 |
| Fichiers SQL locaux | 48 |

**Important — état historique de l'audit initial :** « empreinte différente » ne prouve pas à elle seule une différence fonctionnelle. Elle signale que le SQL enregistré et le fichier local ne sont pas strictement identiques; les écarts peuvent inclure des modifications, commentaires ou fins de ligne. Les 18 fichiers doivent faire l'objet d'un diff textuel avant toute décision.

## 1. Fichiers locaux dont le SQL correspond exactement au journal

Le SQL local est identique à une entrée Supabase. Lorsque la version du fichier local diffère de la version enregistrée, la version indiquée ci-dessous est la référence réellement présente dans le journal.

| Fichier local | Version enregistrée dans Supabase |
|---|---|
| `20261121171321_academy_competency_public_policy_hardening_v1.sql` | `20261121171321` |
| `20261121174648_academy_learner_table_least_privilege_v1.sql` | `20261121174648` |
| `20261121174943_academy_path_item_progress_backend_v1.sql` | `20261121174943` |
| `20261121191500_academy_competency_editorial_atlas_sync_v1.sql` | `20261121185517` |
| `20261121200000_academy_content_editorial_classification_v1.sql` | `20261121185859` |
| `20261121201500_academy_content_editor_read_access_v1.sql` | `20261121185939` |
| `20261121213000_academy_membership_governance_v1.sql` | `20261121190247` |
| `20261121214500_academy_membership_policy_no_recursion_v1.sql` | `20261121190333` |
| `20261121215500_academy_membership_validation_hardening_v1.sql` | `20261121190354` |
| `20261121223000_academy_assessment_certification_engine_v1.sql` | `20261121190654` |
| `20261121224500_academy_assessment_editor_read_access_v1.sql` | `20261121190719` |
| `20261121230000_academy_assessment_rpc_hardening_v1.sql` | `20261121190851` |
| `20261121231500_academy_assessment_editor_answer_key_access_v1.sql` | `20261121190948` |
| `20261121233000_academy_path_assessment_link_validation_v1.sql` | `20261121191210` |
| `20261121234500_academy_audit_vocabulary_and_certificate_events_v1.sql` | `20261121191302` |
| `20261122001000_academy_disciplinary_architecture_v2.sql` | `20261121191515` |
| `20261122002000_academy_disciplinary_atlas_sync_v1.sql` | `20261121191549` |
| `20261122010000_academy_competency_evidence_graph_v1.sql` | `20261121191835` |
| `20261122011000_academy_competency_atlas_anchor_integrity_v1.sql` | `20261121192039` |
| `20261122012000_academy_competency_prerequisite_graph_v1.sql` | `20261121192124` |
| `20261122014000_academy_training_operations_schema_v1.sql` | `20261121194321` |
| `20261122014500_academy_training_document_issuer_guard_v1.sql` | `20261121194414` |
| `20261122015000_academy_training_operations_rpc_v1.sql` | `20261121194609` |
| `20261122015500_academy_training_lifecycle_controls_v1.sql` | `20261121194637` |
| `20261122018100_academy_programme_audit_entity_v1.sql` | `20261121203237` |
| `20261122018200_academy_programme_hierarchy_depth_v1.sql` | `20261121203509` |
| `20261122019500_academy_programme_curriculum_mapping_v1.sql` | `20261121203742` |
| `20261122019600_academy_programme_node_paths_v1.sql` | `20261121203845` |

Ces 28 correspondances démontrent que plusieurs différences de préfixe de version sont des décalages de numérotation alors que le contenu SQL est identique. **Ne pas réappliquer ces migrations.**

## 2. Fichiers locaux dont l'empreinte SQL diffère

La version ci-dessous est la version du journal portant le même nom normalisé.

| Fichier local | Version DB | Taille locale | Taille DB |
|---|---:|---:|---:|
| `20261121170934_academy_learning_paths_competencies_progress_v1.sql` | 20261121170934 | 10 572 | 10 573 |
| `20261121183144_academy_learning_path_editorial_workflow_v1.sql` | 20261121183144 | 10 304 | 12 101 |
| `20261121183158_academy_learning_path_editorial_structure_fix_v1.sql` | 20261121183158 | 4 696 | 4 760 |
| `20261121183355_academy_learning_path_items_null_validation_v1.sql` | 20261121183355 | 4 679 | 4 601 |
| `20261121183442_academy_learning_path_atlas_publication_sync_v1.sql` | 20261121183442 | 5 430 | 5 160 |
| `20261121183619_academy_learning_path_atomic_editorial_save_v1.sql` | 20261121183619 | 4 640 | 4 365 |
| `20261121185120_academy_taxonomy_editor_read_access_v1.sql` | 20261121185015 | 811 | 726 |
| `20261122013000_academy_content_asset_versioning_v1.sql` | 20261121192501 | 6 975 | 6 714 |
| `20261122013500_academy_content_assets_public_select_rls_v1.sql` | 20261121192720 | 70 | 69 |
| `20261122016000_academy_training_document_lifecycle_v1.sql` | 20261121195139 | 7 649 | 7 561 |
| `20261122016500_academy_training_enrollment_status_v1.sql` | 20261121200015 | 2 529 | 2 545 |
| `20261122017000_academy_training_partner_agreement_governance_v1.sql` | 20261121200436 | 10 110 | 10 111 |
| `20261122017500_academy_training_attendance_evidence_integrity_v1.sql` | 20261121200934 | 3 568 | 3 654 |
| `20261122017500_academy_training_partner_scope_integrity_v1.sql` | 20261121200625 | 3 871 | 3 902 |
| `20261122018000_academy_programme_hierarchy_v1.sql` | 20261121202928 | 17 563 | 17 391 |
| `20261122018000_academy_public_training_catalog_read_v1.sql` | 20261121201129 | 742 | 746 |
| `20261122018300_academy_programme_node_identity_preservation_v1.sql` | 20261121203858 | 9 974 | 9 617 |
| `20261122018500_academy_training_billing_controls_v1.sql` | 20261121201342 | 4 451 | 4 464 |

Le diff textuel de ces 18 couples est le prochain travail nécessaire. Tant que ces diffs n'ont pas été classés (écart cosmétique, correction locale non appliquée, SQL réellement appliqué différent, ou historique réécrit), ne pas modifier les versions ni marquer des migrations comme appliquées.

## 2 bis. Première passe de diff textuel

Un diff caractère par caractère a été exécuté sur les trois premiers fichiers de la liste des 18 :

- `academy_learning_paths_competencies_progress_v1` : l'écart est un caractère de début (retour à la ligne supplémentaire côté Supabase). Après normalisation en retirant commentaires et espaces, le SQL est identique. Ce cas est classé **différence de format uniquement**.
- `academy_learning_path_editorial_workflow_v1` : le SQL n'est pas identique après normalisation; l'écart dépasse une simple fin de ligne. Il reste à examiner fonction par fonction.
- `academy_learning_path_editorial_structure_fix_v1` : le SQL n'est pas identique après normalisation; le début de la fonction diffère. Il reste à examiner fonction par fonction.

La même comparaison normalisée a ensuite été exécutée sur les 18 couples. Résultat : **8/18 deviennent identiques** après retrait des commentaires de ligne et des espaces; **10/18 restent différents même après cette normalisation**.

Cas normalisés identiques (écart probablement cosmétique, à confirmer par revue) :
- `academy_learning_paths_competencies_progress_v1`
- `academy_taxonomy_editor_read_access_v1`
- `academy_content_assets_public_select_rls_v1`
- `academy_training_enrollment_status_v1`
- `academy_training_partner_agreement_governance_v1`
- `academy_training_partner_scope_integrity_v1`
- `academy_public_training_catalog_read_v1`
- `academy_programme_node_identity_preservation_v1`

Cas dont le SQL diffère encore après normalisation et qui exigent une revue fonctionnelle :
- `academy_learning_path_editorial_workflow_v1`
- `academy_learning_path_editorial_structure_fix_v1`
- `academy_learning_path_items_null_validation_v1`
- `academy_learning_path_atlas_publication_sync_v1`
- `academy_learning_path_atomic_editorial_save_v1`
- `academy_content_asset_versioning_v1`
- `academy_training_document_lifecycle_v1`
- `academy_training_attendance_evidence_integrity_v1`
- `academy_programme_hierarchy_v1`
- `academy_training_billing_controls_v1`

Cette normalisation est un filtre de tri, pas une preuve d'équivalence fonctionnelle : elle retire les commentaires de ligne et les espaces, puis compare le SQL restant. Les dix divergences doivent être lues et validées avant de décider quelle version conserver.

## 2 ter. Recherche des migrations DB-only dans l'historique Git

La recherche de l'historique Git sur les 15 chemins exacts des migrations DB-only n'a retourné aucun commit pour ces chemins dans le dépôt. Quatre branches historiques examinées (`feat/academy-supabase-bootstrap`, `feat/content-contract-v1.2-main-sync-20261215`, `feat/content-contract-v1.2-traceability` et `feat/academy-atlas-v2-foundation`) conservent les fichiers locaux actuels mais ne font pas apparaître les 15 fichiers DB-only dans leur arborescence.

Ces migrations ne sont donc pas récupérables à partir des chemins et branches contrôlés jusqu'ici. Cela ne prouve pas qu'elles n'existent dans aucun clone, archive ou autre branche non examinée. Il faut rechercher dans les archives et les anciens exports du dépôt avant de décider de les reconstruire.

## 3. Deux fichiers locaux sans entrée correspondante — état du schéma contrôlé

- `20261122019700_academy_programme_mapping_privileges_v1.sql`
- `20261122019800_academy_programme_mapping_visibility_v1.sql`

Ces deux sources sont conservées dans l'archive, pas dans le dossier actif. Le contrôle en lecture seule du schéma Academy a précisé leur statut :

- Les quatre tables `academy_program_node_competencies`, `academy_program_node_resources`, `academy_program_node_assessments` et `academy_program_node_paths` accordent actuellement `SELECT` à `anon` et `authenticated`.
- Les quatre tables ont des politiques RLS de lecture éditoriale; les trois tables de mapping compétences/ressources/évaluations ont aussi des politiques publiques limitées aux programmes publiés et aux objets liés publiés. La table des parcours a sa propre politique de lecture publique limitée aux programmes et parcours publiés.
- Le journal DB contient la migration `20261121203742_academy_programme_curriculum_mapping_v1`, qui crée les tables, les politiques publiques de base et les grants de lecture. Il ne contient pas les deux fichiers locaux sous leurs propres versions.
- Le SQL local `20261122019800` décrit des conditions de publication supplémentaires qui correspondent aux politiques actuellement observées dans le schéma. Le SQL `20261122019700` porte essentiellement sur les grants déjà présents dans la migration canonique et dans l'état courant.

**Conclusion :** le fichier `19700` paraît redondant au regard des grants enregistrés et présents. Le fichier `19800` est une source locale non journalisée dont les effets sont visibles dans le schéma distant. C'est une dérive d'historique à documenter, pas une raison pour réappliquer ces politiques ni pour supprimer les sources archivées. Il faut retrouver l'origine de ces changements ou établir une réparation d'historique explicitement approuvée. Aucun changement n'a été effectué.

## 4. Quinze entrées Supabase sans fichier local correspondant

- `20261120232353` — `academy_public_registry_v1`
- `20261120232837` — `academy_fk_performance_indexes_v1`
- `20261120232937` — `academy_public_readonly_grants_v1`
- `20261120233059` — `academy_membership_foundation_v1`
- `20261120233346` — `academy_editorial_workflow_v1`
- `20261120233353` — `academy_editorial_workflow_lockdown_v1`
- `20261120233410` — `academy_editorial_role_guard_fix_v1`
- `20261120233424` — `academy_editorial_audit_index_v1`
- `20261120233539` — `academy_graph_publication_v1`
- `20261120233552` — `academy_editorial_security_hardening_v2`
- `20261120233721` — `academy_release_validation_and_audit_fix_v1`
- `20261120233823` — `academy_first_owner_bootstrap_v1`
- `20261121192530` — `academy_content_asset_versioning_audit_fix_v1`
- `20261121201431` — `academy_training_billing_controls_hardening_v1`
- `20261214211951` — `academy_rebootstrap_disciplinary_registry_v1`

Ces entrées peuvent correspondre à des migrations historiques supprimées ou non versionnées dans le dépôt actuel. Elles ne doivent pas être recréées sous un nouveau nom sans preuve.

## 4 bis. Restauration des 15 sources historiques

Les 15 migrations DB-only ont été extraites du champ `statements[1]` du journal Supabase, puis recréées dans `supabase/migrations/` sur la branche de travail `docs/learner-admission-access-contract-v1`, avec le numéro de version réellement enregistré. La longueur de chaque fichier recréé a été vérifiée contre la longueur de la source stockée.

Fichiers restaurés :

- `20261120232353_academy_public_registry_v1.sql`
- `20261120232837_academy_fk_performance_indexes_v1.sql`
- `20261120232937_academy_public_readonly_grants_v1.sql`
- `20261120233059_academy_membership_foundation_v1.sql`
- `20261120233346_academy_editorial_workflow_v1.sql`
- `20261120233353_academy_editorial_workflow_lockdown_v1.sql`
- `20261120233410_academy_editorial_role_guard_fix_v1.sql`
- `20261120233424_academy_editorial_audit_index_v1.sql`
- `20261120233539_academy_graph_publication_v1.sql`
- `20261120233552_academy_editorial_security_hardening_v2.sql`
- `20261120233721_academy_release_validation_and_audit_fix_v1.sql`
- `20261120233823_academy_first_owner_bootstrap_v1.sql`
- `20261121192530_academy_content_asset_versioning_audit_fix_v1.sql`
- `20261121201431_academy_training_billing_controls_hardening_v1.sql`
- `20261214211951_academy_rebootstrap_disciplinary_registry_v1.sql`

**Effet :** les 15 sources qui n'étaient pas présentes localement sont désormais récupérées dans la branche de travail. Après restauration, l'arborescence contient 63 fichiers SQL pour 63 lignes dans le journal, mais seulement 61 préfixes de version locaux distincts. Le contrôle exact par version montre encore **39 versions du journal absentes comme préfixes locaux** et **39 préfixes locaux qui ne figurent pas dans le journal**. Cela recoupe les 37 fichiers dont le préfixe est décalé et les 2 fichiers locaux non enregistrés; les deux lignes DB dupliquées expliquent les deux versions DB supplémentaires non représentées individuellement.

La restauration des 15 sources ne résout donc pas le problème de versionnement. Elle récupère les sources historiques manquantes, mais la migration directory n'est toujours pas sûre pour un `db push`. Ne pas lancer `supabase db push` ni fusionner cette branche avant d'avoir canonisé les 63 versions DB et archivé les fichiers locaux divergents.

## 5. Duplications et collisions

### Préfixes locaux réutilisés

- `20261122017500` est utilisé par `academy_training_attendance_evidence_integrity_v1` et `academy_training_partner_scope_integrity_v1`.
- `20261122018000` est utilisé par `academy_programme_hierarchy_v1` et `academy_public_training_catalog_read_v1`.

Les versions locales doivent être uniques. Les fichiers ne doivent cependant pas être renommés avant d'avoir établi leur correspondance historique.

### Noms de migration présents plusieurs fois dans le journal

- `academy_competency_editorial_atlas_sync_v1` apparaît sous les versions `20261121185336` et `20261121185517`; le SQL du fichier local correspond exactement à `20261121185517`, pas à `20261121185336`.
- `academy_content_editorial_classification_v1` apparaît sous les versions `20261121185819` et `20261121185859`; le SQL du fichier local correspond exactement à `20261121185859`, pas à `20261121185819`.

Il s'agit de deux historiques à examiner, pas de simples collisions de préfixe local.

## 6. Procédure de réconciliation recommandée

1. Conserver le dépôt et le journal Supabase tels quels pendant l'audit.
2. Pour chacun des 18 fichiers à empreinte différente, produire un diff texte complet entre le fichier local et le SQL enregistré dans `statements`; classifier chaque écart.
3. Pour les 15 migrations DB-only, rechercher l'historique Git (commits, branches, anciennes versions) afin de retrouver le SQL d'origine. Ne pas fabriquer des fichiers de remplacement à partir du schéma courant.
4. Vérifier le schéma actuel et les effets des deux migrations locales non enregistrées.
5. Établir une table finale : fichier source canonique, version DB réellement exécutée, empreinte identique ou justification de divergence, statut de conservation.
6. Après revue, reconstruire une arborescence de migrations cohérente sans rejouer les migrations historiques. Toute réparation de l'historique ou modification de base doit faire l'objet d'une autorisation explicite distincte.
7. Ajouter ensuite seulement les nouvelles migrations d'admission, avec versions uniques, et tests de sécurité.

## 7. Garde-fous

- Aucun `db push`, `migration repair` ou `apply_migration` n'a été exécuté. La branche Git de travail a ensuite été réorganisée de façon réversible : les 63 anciens fichiers actifs ont été copiés dans une archive Git et le dossier actif a été reconstruit depuis le journal Supabase. Aucune migration déjà exécutée n'a été modifiée dans la base.
- Aucune donnée métier modifiée.
- Aucun changement de schéma.
- Aucun déploiement de fonction Edge.
- Aucun changement d'hébergement : GitHub Pages reste la cible du frontend Academy.


## 2 quater. Revue ciblée des dix divergences restantes — contrôle du 15 décembre

Contrôle effectué directement entre les dix fichiers de la branche et les SQL correspondants dans `supabase_migrations.schema_migrations.statements[1]`. La comparaison a neutralisé la casse, les commentaires de ligne et les espaces; elle reste une comparaison textuelle, pas un test d'exécution PostgreSQL.

| Migration | Écart observé | Qualification provisoire |
|---|---|---|
| `academy_learning_path_editorial_workflow_v1` | Après la définition d'une fonction, le fichier local enchaîne immédiatement sur le `CREATE OR REPLACE FUNCTION` suivant; le SQL DB contient le point-virgule séparateur. Les longueurs diffèrent fortement (10 304 / 12 101 caractères). | **Bloquant** : le fichier local doit être relu intégralement; séparateur de statement manquant probable et contenu supplémentaire/manquant. |
| `academy_learning_path_editorial_structure_fix_v1` | Le local contrôle explicitement `p_items IS NULL` et utilise `jsonb_typeof(p_items) IS DISTINCT FROM 'array'`; le journal DB utilise seulement `jsonb_typeof(p_items) <> 'array'`. | **Différence fonctionnelle** : la garde locale traite le SQL NULL; la version DB ne le traite pas explicitement dans cette condition. |
| `academy_learning_path_items_null_validation_v1` | Après neutralisation de la casse et des espaces, seul le point-virgule terminal diffère. | **Format/terminaison** : pas de divergence fonctionnelle observée dans cette comparaison. |
| `academy_learning_path_atlas_publication_sync_v1` | Le défaut local est écrit `''::text`, contre `''` dans le journal; d'autres différences restent présentes après ce premier écart. | **À examiner** : le cast isolé est équivalent, mais l'ensemble du corps doit être comparé avant classement. |
| `academy_learning_path_atomic_editorial_save_v1` | Les révocations/grants de fonctions divergent : le local mentionne `academy_save_learning_path_draft`; le journal DB référence `academy_save_learning_path_editorial(..., jsonb)` et son droit d'exécution. | **Sécurité/API** : signatures et droits d'exécution différents; ne pas choisir une version sans revue des fonctions réellement présentes. |
| `academy_content_asset_versioning_v1` | Le local accorde `SELECT` à `anon, authenticated`; le journal DB accorde `SELECT` à `authenticated` seulement. | **Sécurité** : le local élargit l'accès SQL du rôle anonyme; conserver la version DB comme référence jusqu'à justification explicite. |
| `academy_training_document_lifecycle_v1` | Les variables locales et DB diffèrent (`snap jsonb` côté local, `oldj jsonb` côté DB) et le SQL ne se réduit pas à un écart de format. | **À examiner** : suivre l'usage de ces variables et les transitions d'état/audit associées. |
| `academy_training_attendance_evidence_integrity_v1` | Le local omet le mot-clé `AS` dans les alias `first_day` et `last_day`; le journal le contient. Le reste de la comparaison normalisée concorde. | **Syntaxe équivalente** : pas de différence fonctionnelle détectée. |
| `academy_programme_hierarchy_v1` | Le local autorise aussi `CHAPTER`, `SEQUENCE`, `LESSON` et `ACTIVITY`; le journal DB limite le contrôle de type à `CYCLE`, `YEAR`, `SEMESTER`, `BLOCK`, `MODULE`, `UNIT`. | **Différence fonctionnelle de contrat** : le local élargit les types de nœuds admis; la version DB est la référence historique exécutée. |
| `academy_training_billing_controls_v1` | Le local teste explicitement `v_owner IS NULL`; le journal DB passe directement à `v_owner NOT IN (...)`. | **Différence de validation** : le garde-fou local traite explicitement l'absence de propriétaire de facturation; vérifier aussi les contraintes de table et le chemin d'appel. |

### Conséquence opérationnelle

- Les versions DB du journal constituent la preuve de ce qui a été enregistré comme exécuté; elles ne doivent pas être remplacées silencieusement par des variantes locales.
- Les écarts de droits (`anon`), de signatures RPC et de types de nœuds sont prioritaires pour la revue.
- Les différences de garde-fou NULL peuvent être des corrections utiles, mais elles doivent être apportées sous forme de nouvelles migrations correctives versionnées, jamais en réécrivant une migration déjà exécutée.
- Le fichier `academy_learning_path_editorial_workflow_v1` doit être validé syntaxiquement avant toute utilisation locale.
- Aucun SQL n'a été exécuté pour tester ces variantes; aucune migration n'a été appliquée et aucun schéma n'a été modifié pendant ce contrôle.

## 8. État réel de la branche de travail après restauration

Au contrôle de suivi, la PR #71 est toujours **ouverte et en brouillon**, non fusionnée. La branche contient 63 fichiers SQL pour 63 lignes de journal, mais seulement 61 préfixes de version locaux distincts. Le journal contient deux doublons de noms et les collisions de préfixes locaux restent présentes.

La PR reste donc bloquée sur la réconciliation des versions et des divergences SQL. La présence de 63 fichiers ne signifie pas que les 63 versions sont correctement alignées. **Aucun `supabase db push`, aucune réparation de journal, aucune fusion et aucun déploiement ne sont autorisés par ce travail d'audit.**


## 9. Canonisation du dossier actif — contrôle après reconstruction

**Commit de reconstruction :** `fc0e83ecae8159750b7ee52d9deccf4e411f87e7`  
**Branche :** `docs/learner-admission-access-contract-v1`

La reconstruction a utilisé le SQL source complet de chaque ligne du journal, via `array_to_string(statements, E'\\n')`. Le contrôle de structure avant reconstruction avait établi 63 lignes, 63 versions distinctes, 63 blocs SQL (un par ligne) et 325 801 caractères SQL au total.

Résultat vérifié dans l'arbre Git du commit :

| Contrôle | Résultat |
|---|---:|
| Fichiers SQL actifs dans `supabase/migrations/` | 63 |
| Versions actives distinctes | 63 |
| Fichiers historiques conservés dans `supabase/migrations-archive/pre-canonicalization/` | 63 |
| Collisions de préfixes dans le dossier actif | 0 |
| Versions DB absentes du dossier actif | 0 |
| Préfixes actifs absents du journal | 0 |

Chaque fichier actif a désormais le préfixe de version du journal. Les deux versions portant des noms de migration historiquement proches restent deux fichiers distincts grâce à leurs préfixes DB uniques. Les anciens fichiers locaux, y compris les deux migrations locales non enregistrées et les variantes divergentes, sont conservés dans l'archive Git hors du dossier actif scanné par Supabase CLI.

**Interprétation :** le dossier actif est maintenant une photographie canonique des 63 sources enregistrées dans le journal, pas une validation de leur qualité fonctionnelle ni du schéma distant actuel. Les variantes locales archivées ne doivent pas être réintroduites telles quelles. Toute amélioration de sécurité ou de logique doit être portée par une nouvelle migration corrective avec une version unique, après revue.

**Limite de validation :** la correspondance structurelle versions/fichiers a été vérifiée dans Git et comparée au journal distant. Aucun `supabase migration list` local, `db diff`, `db push`, test PostgreSQL des migrations ou contrôle d'advisors n'a été exécuté. La branche ne doit donc pas être fusionnée ni déployée sur la seule base de cette canonisation.


## 10. Contrôle structurel automatisé

Un manifeste `supabase/migration-journal-manifest.json` a été ajouté à partir des 63 lignes du journal. Le script `scripts/validate-supabase-migrations.mjs` vérifie :

- exactement 63 fichiers SQL actifs et une correspondance exacte avec les noms du manifeste;
- 63 versions uniques au format numérique de 14 chiffres;
- absence de fichier vide et de collision de nom/version;
- conservation des 63 fichiers pré-canonisation dans l'archive.

La commande `npm run validate:migrations` est ajoutée à `package.json` et au workflow Academy existant. Le workflow a aussi été élargi pour se déclencher lorsque les migrations, le manifeste ou le script changent.

**État CI vérifié :** le run #57 du workflow `Validate Academy content contract` est terminé avec succès : validateur des migrations, 125 tests du dépôt, validation du contenu, modules canoniques et readiness registries. Le run #68 du workflow `Validate Academy Shared 2D Engine` est également terminé avec succès : tests, benchmark géométrique, bundle, smoke WebGL et vérification Atlas desktop/mobile. Ces deux runs couvrent le dernier état code/tests; les commits ultérieurs n'ont ajouté que de la documentation et la base de référence des advisors.


## 11. État de référence des Supabase Advisors — 15 décembre

Lecture seule des advisors sécurité et performance du projet Academy :

| Catégorie | Niveau | Occurrences | Lecture |
|---|---|---:|---|
| Fonctions SECURITY DEFINER exécutables par `anon` | WARN | 2 | Endpoints de vérification publique de certificats et documents |
| Fonctions SECURITY DEFINER exécutables par `authenticated` | WARN | 45 | RPC applicatives; chaque fonction doit conserver ses contrôles internes |
| `auth_rls_initplan` | WARN | 29 | Plusieurs politiques RLS réévaluent les fonctions auth par ligne |
| Politiques permissives multiples | WARN | 23 | Politiques SELECT éditoriales et publiques cumulées |
| Clés étrangères sans index couvrant | INFO | 29 | Optimisations potentielles |
| Index inutilisés | INFO | 25 | À évaluer avec un historique d'usage suffisant |

### Contrôles ciblés

- `academy_verify_certificate(text)` est un endpoint public en lecture seule; il retourne le code, le titre, la version du parcours, la date d'émission et un booléen de validité.
- `academy_verify_training_document(text)` est également public en lecture seule; il retourne les métadonnées minimales de vérification et aucun nom ou e-mail de participant.
- `academy_enroll_training_session(...)` est un RPC SECURITY DEFINER accessible aux utilisateurs authentifiés, mais sa définition vérifie `auth.uid()` et exige que l'e-mail fourni corresponde à l'e-mail du compte authentifié avant de créer l'inscription.

Ces alertes ne sont pas toutes des vulnérabilités : les deux endpoints anonymes correspondent aux parcours publics de vérification; les RPC authentifiés sont des opérations serveur qui doivent appliquer leurs gardes métier. Elles constituent néanmoins une base de revue avant l'ajout de nouvelles fonctions d'admission.

**Aucune correction automatique n'a été appliquée.** Les politiques RLS, les grants et les fonctions existantes ne sont pas modifiés dans ce chantier. Les optimisations de performance seront séparées du workflow d'admission et priorisées après observation de l'usage réel.


### Brouillon de réconciliation non appliqué

Un SQL idempotent de réaffirmation des grants et des trois politiques de visibilité a été préparé dans `docs/migrations/drafts/programme-mapping-visibility-reconciliation.sql`. Il est volontairement hors de `supabase/migrations/`, n'entre pas dans le manifeste actif et ne peut pas être pris pour une migration prête à pousser.

Il ne doit être déplacé dans le dossier actif qu'après :
1. validation de son équivalence avec les politiques observées;
2. exécution de `supabase db diff` et revue de l'état distant;
3. choix explicite entre une nouvelle migration de réaffirmation et une réparation de journal, selon la provenance réelle du SQL historique;
4. autorisation explicite avant toute application distante.



## 12. Revue fonctionnelle ciblée — SQL des assets et RPC de parcours (16 décembre)

Contrôle comparatif des sources DB canoniques actives, des variantes archivées et des ACL effectives du projet Supabase Academy. Les requêtes sur la base étaient strictement en lecture seule.

### Versionnement des assets — divergence confirmée

Comparaison :
- source DB canonique : `20261121192501_academy_content_asset_versioning_v1.sql`;
- ancienne variante locale : `supabase/migrations-archive/pre-canonicalization/20261122013000_academy_content_asset_versioning_v1.sql`.

Différences fonctionnelles vérifiées :

1. **Grant anonyme** : la source DB canonique accorde `SELECT` uniquement à `authenticated`; la variante archivée l'accorde à `anon, authenticated`. La source DB canonique est la référence la moins exposée et doit être conservée.
2. **Validation du tableau** : la source DB canonique ne teste pas explicitement `p_assets IS NULL`. Avec un identifiant de contenu valide et un argument SQL NULL, les conditions de validation peuvent toutes évaluer à NULL; le bloc `IF` ne lève alors pas d'exception et la boucle peut ne traiter aucun asset. La variante archivée contient le garde-fou explicite.
3. **Chaînage des versions** : la variante archivée calcule et renseigne `previous_version_id`; la source DB canonique ne le fait pas. La contrainte de clé étrangère existe, mais le lien de filiation des versions n'est pas alimenté par cette fonction canonique.

**Conclusion** : ne pas restaurer la variante archivée. Préparer, après revue, une migration corrective séparée qui conserve le grant authentifié uniquement, ajoute le contrôle NULL et rétablit le chaînage `previous_version_id` sans modifier l'historique exécuté. Aucun SQL correctif n'a été appliqué.

### Sauvegarde atomique des parcours — ACL effective contrôlée

Comparaison :
- source DB canonique : `20261121183619_academy_learning_path_atomic_editorial_save_v1.sql`;
- variante archivée de même préfixe.

La variante archivée révoque explicitement les droits `PUBLIC, anon` sur `academy_save_learning_path_draft`, puis accorde `EXECUTE` à `authenticated`. La source DB canonique ne porte explicitement que les révocations/grants de `academy_save_learning_path_editorial(..., jsonb)`.

Une requête read-only sur `pg_proc.proacl` et `has_function_privilege` confirme néanmoins l'état effectif actuel :
- `academy_save_learning_path_draft(...)` : `anon_execute=false`, `authenticated_execute=true`;
- `academy_save_learning_path_editorial(..., jsonb)` : `anon_execute=false`, `authenticated_execute=true`;
- les deux fonctions sont `SECURITY DEFINER` et ont `search_path=''`.

L'ACL effective actuelle est donc fermée à `anon`, mais la source canonique isolée ne réaffirme pas elle-même l'ACL du helper. Il faut identifier quelle migration antérieure établit cet état avant de conclure à la reproductibilité d'un bootstrap à partir du seul fichier. La variante archivée ne doit pas être substituée à la source DB.

### Confirmation du chemin d'écriture des programmes

La lecture de `src/data.js` confirme que `saveProgramDraft`, `publishProgram`, `publishDepartment` et `publishDomain` passent par des RPC éditoriaux. Le brouillon `academy-programme-privilege-hardening-v1.sql` peut donc retirer les privilèges DML directs sur les quatre tables structurelles tout en conservant `SELECT`, sous réserve de la validation PostgreSQL isolée et de la revue des autres consommateurs du schéma.

**Portée de cette passe** : comparaison de sources et lecture des ACL effectives; aucun changement de base, aucune migration appliquée, aucun déploiement et aucune fusion.


### Vérification de compatibilité du correctif de filiation des assets — 16 décembre

La fonction live `academy_save_content_assets(uuid,jsonb)` et la table `academy_content_assets` ont été inspectées en lecture seule pour vérifier le brouillon `academy-content-asset-lineage-hardening-v1.sql`.

Contrats confirmés dans le schéma actuel :
- signature et retour : `(uuid,jsonb) returns integer`;
- fonction `SECURITY DEFINER`, `search_path = ''`;
- colonnes `asset_version` et `previous_version_id` présentes;
- contrainte unique `(content_id, asset_code, asset_version)`;
- FK `previous_version_id` vers `academy_content_assets(id)`;
- liste autorisée des types d'assets confirmée par CHECK;
- types de livraison et contraintes URL/Storage confirmés;
- colonnes de l'événement éditorial confirmées : `actor_user_id, entity_type, entity_id, action, new_data, note`.

Une première version du brouillon utilisait des noms de colonnes d'événement qui ne correspondaient pas au schéma live. Cette incompatibilité a été corrigée avant toute exécution; un test statique vérifie désormais le contrat exact des colonnes d'audit. La validation des types d'assets repose sur la contrainte CHECK déjà présente dans la table, afin de ne pas maintenir deux listes indépendantes.

Le brouillon ajoute un verrou transactionnel par couple contenu/code avant le calcul du prochain numéro de version, puis renseigne `previous_version_id`. Il conserve les droits `SELECT` authentifiés uniquement pour la fonction et ne réintroduit pas le grant anonyme observé dans l'ancienne variante archivée.

**Limite restante :** cette inspection valide les noms, types et contraintes visibles, pas l'exécution de la fonction dans PostgreSQL. Le brouillon reste hors du dossier actif et ne doit pas être appliqué avant un test isolé.


## 13. Revue effective des privilèges client — 16 décembre

Une nouvelle inspection strictement read-only des ACL, politiques RLS, vues et RPC a été réalisée pour les deux brouillons de hardening des privilèges.

### Constat ACL confirmé

Les quatre tables de structure de programme (academy_programs, academy_program_nodes, academy_program_departments, academy_program_domains) accordent actuellement à anon et authenticated les privilèges directs INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER et MAINTAIN. Le chemin frontend observé pour les écritures de programme passe par les RPC éditoriaux; les RPC academy_save_program_draft, academy_publish_program, academy_publish_department et academy_publish_domain sont SECURITY DEFINER, utilisent search_path='' et ne sont pas exécutables par anon. Le retrait des privilèges directs DML des deux rôles client est donc cohérent avec le chemin d'écriture observé, sous réserve des tests isolés et de la revue des autres consommateurs.

Les tables d'évaluation (academy_assessments, questions, options et liens parcours) accordent actuellement à anon et authenticated SELECT ainsi que des privilèges auxiliaires TRUNCATE, REFERENCES, TRIGGER et MAINTAIN. Les tentatives, réponses et certificats accordent également SELECT à anon et authenticated; RLS limite actuellement les lectures authentifiées par propriétaire, mais le rôle anon conserve un grant SQL de lecture inutile. Les brouillons de hardening révoquent ces privilèges, puis ne réaccordent que le SELECT requis.

### RLS et vue de maîtrise

Les politiques live inspectées sont :
- academy_assessment_attempts : lecture authentifiée avec user_id = auth.uid();
- academy_assessment_responses : lecture si la tentative liée appartient à auth.uid();
- academy_certificates : lecture authentifiée avec user_id = auth.uid();
- academy_competency_evidence : lecture authentifiée avec user_id = auth.uid();
- academy_path_item_progress : lecture authentifiée avec user_id = auth.uid().

academy_learner_competency_mastery est une vue security_invoker=true, fondée sur academy_competency_evidence; elle n'a pas de RLS propre. Sa protection dépend donc des privilèges SQL sur la vue et de la RLS de la table sous-jacente. Le brouillon retire l'accès anon à la vue et conserve uniquement SELECT pour authenticated, ce qui permet à la RLS de la table evidence de filtrer les lignes.

### Contrat RPC vérifié

Les RPC d'écriture consultées (academy_save_program_draft, publication programme/département/domaine, démarrage et soumission d'évaluation, enregistrement de progression et émission de certificat) sont SECURITY DEFINER, ont search_path='' et ne sont pas exécutables par anon. Les RPC destinées aux éditeurs ou aux apprenants restent exécutables par authenticated. Aucun grant RPC n'a été modifié.

### Renforcement des assertions de brouillons

Les deux brouillons ont été renforcés pour vérifier explicitement l'absence de privilèges client REFERENCES, TRIGGER et MAINTAIN, en plus des privilèges DML et TRUNCATE. Ces privilèges auxiliaires sont effectivement présents dans les ACL live et doivent être couverts par les assertions post-REVOKE, pas seulement supposés retirés par REVOKE ALL.

Limite : inspection des ACL, RLS, options de vue et métadonnées RPC uniquement. Aucun SQL de hardening n'a été exécuté; aucun test PostgreSQL isolé n'a été réalisé; la base, les fonctions et les politiques de production sont inchangées.


## 14. Revue complémentaire des divergences historiques — 16 décembre

Sept différences supplémentaires entre sources canoniques actives et variantes archivées ont été examinées, puis rapprochées de l'ordre d'exécution des migrations et de l'état PostgreSQL actuel.

### Workflow éditorial des parcours

- La migration canonique \`20261121183144_academy_learning_path_editorial_workflow_v1.sql\` pose les politiques de lecture des brouillons et des ressources éditoriales, vérifie que les deux extrémités d'un prérequis appartiennent au même parcours publié, définit les RPC de sauvegarde et de publication, puis révoque les droits \`PUBLIC, anon\` et accorde \`EXECUTE\` à \`authenticated\`.
- La variante archivée est essentiellement la même logique avec une mise en forme différente; elle ne constitue pas une meilleure source à restaurer.
- La variante archivée de \`20261121183158_academy_learning_path_editorial_structure_fix_v1.sql\` contient déjà le garde-fou NULL, tandis que la version canonique sépare ce contrôle dans la migration suivante \`20261121183355_academy_learning_path_items_null_validation_v1.sql\`. La migration canonique suivante ajoute explicitement \`p_items IS NULL OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'\`, et l'inspection live confirme ce garde-fou dans la fonction installée.
- La migration canonique \`20261121183442_academy_learning_path_atlas_publication_sync_v1.sql\` ne répète pas les grants de publication présents dans l'archive. Ils ont déjà été posés dans la migration éditoriale initiale; \`CREATE OR REPLACE FUNCTION\` conserve les ACL existantes. L'état live confirme \`anon_execute=false\`, \`authenticated_execute=true\`.
- La migration canonique \`20261121183619_academy_learning_path_atomic_editorial_save_v1.sql\` ne répète pas les ACL du helper \`academy_save_learning_path_draft\`; la migration éditoriale initiale les a déjà définies. L'état live confirme les droits attendus sur le helper et sur \`academy_save_learning_path_editorial\`.

**Conclusion parcours :** les différences de séquencement et de duplication d'ACL ne révèlent pas de défaut final dans le schéma live examiné. Ne pas restaurer les variantes archivées.

### Documents de formation et preuves de présence

- La migration canonique \`20261121195139_academy_training_document_lifecycle_v1.sql\` et sa variante archivée ont la même logique fonctionnelle observée; l'écart visible dans la déclaration locale concerne une variable \`oldj\` inutilisée.
- La migration canonique \`20261121200934_academy_training_attendance_evidence_integrity_v1.sql\` et sa variante archivée ont la même logique de calcul des journées attendues/validées et les mêmes trois triggers de protection; les écarts sont de présentation SQL.
- Le schéma live confirme les trois triggers : verrouillage de la complétion, contrôle des documents à l'émission et immutabilité des présences après complétion ou émission d'un document actif.
- \`academy_training_attendance_complete(uuid)\` est \`SECURITY DEFINER\`, \`search_path=''\` et n'est pas directement exécutable par les rôles navigateur.

**Conclusion formation :** aucune divergence fonctionnelle restante identifiée dans ces deux paires. La variante archivée n'est pas nécessaire.

### Hiérarchie des programmes

La variante archivée de \`academy_programme_hierarchy_v1\` introduisait déjà les dix types de nœuds (\`CYCLE\`, \`YEAR\`, \`SEMESTER\`, \`BLOCK\`, \`MODULE\`, \`UNIT\`, \`CHAPTER\`, \`SEQUENCE\`, \`LESSON\`, \`ACTIVITY\`), alors que la migration canonique initiale n'en introduisait que six. Cette différence est compensée dans la séquence canonique active par deux migrations ultérieures :

1. \`20261121203509_academy_programme_hierarchy_depth_v1.sql\` étend le CHECK de \`node_type\` et les rangs du trigger aux dix niveaux.
2. \`20261121203858_academy_programme_node_identity_preservation_v1.sql\` étend également la validation de \`academy_save_program_draft\` aux dix types, tout en préservant les identifiants stables des nœuds lors des modifications.

L'inspection live confirme que \`academy_save_program_draft\` accepte \`CHAPTER\` et \`ACTIVITY\`, utilise le mécanisme \`v_processed_codes\` de préservation des identifiants, est \`SECURITY DEFINER\`, et n'est pas exécutable par \`anon\`.

**Conclusion hiérarchie :** ne pas restaurer la variante de migration initiale à dix niveaux; la séquence canonique active atteint le même contrat final et ajoute la préservation des identifiants.

### Facturation des formations

La première migration canonique \`20261121201342_academy_training_billing_controls_v1.sql\` ne teste pas explicitement \`v_owner IS NULL\`, contrairement à la variante archivée. La migration canonique suivante \`20261121201431_academy_training_billing_controls_hardening_v1.sql\` ajoute explicitement ce contrôle avant les validations métier. L'inspection live confirme que la fonction installée contient \`v_owner IS NULL OR v_owner NOT IN ('BA_LABS','PARTNER')\`, est \`SECURITY DEFINER\`, \`search_path=''\`, et n'est pas exécutable par \`anon\`.

La table impose également \`billing_owner NOT NULL\` et un CHECK limité à \`BA_LABS\` ou \`PARTNER\`; ces contraintes constituent un dernier rempart, mais ne remplacent pas le garde-fou explicite du RPC.

**Conclusion facturation :** la lacune de la première version est corrigée dans la migration canonique de hardening suivante. Ne pas restaurer l'archive.

### Couverture de tests renforcée

Les tests statiques de hiérarchie vérifient désormais que la RPC finale autorise les dix types, pas seulement que le CHECK/trigger les autorise. Les tests de facturation vérifient le garde-fou explicite \`v_owner IS NULL\` dans la migration de hardening, plutôt que de contrôler uniquement la première version.

**Limites :** vérification de fichiers Git, ordre des migrations, ACL, définitions de fonctions, contraintes et triggers live en lecture seule. Aucun SQL n'a été exécuté, aucun test PostgreSQL isolé n'a été réalisé, et aucune modification de production n'a été faite.
