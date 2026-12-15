# MYCOLOGIE — alignement pédagogique v1

Statut : proposition éditoriale versionnée sur la branche de travail.  
Périmètre : modules pédagogiques MYC-R01 à MYC-R07 et sections existantes du catalogue MYC.  
Aucune donnée Supabase n'est écrite. Aucun nœud Atlas, identifiant métier ou contenu publié n'est créé par ce document.

## 1. Principe d'architecture

Le catalogue disciplinaire reste la taxonomie de navigation. Les fichiers `content/modules/mycology/*.fr.json` portent le contenu pédagogique versionné. Le graphe Atlas doit relier ces deux niveaux par des identifiants stables, sans dupliquer les modules ni transformer les relations visuelles mycéliennes en relations académiques.

À ce stade, les nœuds de modules générés par `academy-catalogue-graph.js` sont des emplacements éditoriaux issus de `catalogue-map.js`. Les modules pédagogiques ne possèdent que des `editorial_ref` provisoires ; ils ne sont donc pas encore importables comme ressources canoniques runtime.

Règle : ne pas remplacer un titre de catalogue par un contenu pédagogique tant qu'une correspondance explicite n'a pas été validée et qu'un identifiant métier stable n'a pas été attribué.

## 2. Progression pédagogique recommandée

| Ordre | Module | Fonction dans la progression | Prérequis conceptuels |
|---:|---|---|---|
| 1 | MYC-R01 — Biologie fongique et organisation du mycélium | Fondations : cellule, hyphes, mycélium, développement | Aucun |
| 2 | MYC-R07 — Diversité des champignons | Grands groupes, structures reproductives, formes de croissance et limites taxonomiques | MYC-R01 |
| 3 | MYC-R04 — Systématique et identification | Démarche d'identification, caractères morphologiques et moléculaires | MYC-R01, MYC-R07 |
| 4 | MYC-R02 — Écologie trophique et interactions | Colonisation, ressources, niches et interactions | MYC-R01, MYC-R07 |
| 5 | MYC-R06 — Associations plante–champignon | Mycorhizes, endophytes et pathogènes végétaux | MYC-R02, MYC-R04 |
| 6 | MYC-R03 — Physiologie fongique | Nutrition, métabolisme, croissance et réponses environnementales | MYC-R01, MYC-R02 |
| 7 | MYC-R05 — Méthodes expérimentales en mycologie | Question, hypothèse, témoins, répétitions, mesures et interprétation | MYC-R01 à MYC-R04 |

Cette séquence est un ordre de progression pédagogique proposé, pas une nouvelle taxonomie et pas encore une règle de verrouillage logiciel. Les prérequis devront être validés au niveau des objectifs, pas seulement au niveau des numéros de modules.

## 3. Correspondance avec le catalogue existant

Les identifiants ci-dessous sont les clés de nœuds déjà générées par le catalogue : `module:<SECTION>:<NN>`. Les nombres sont les positions actuelles dans `src/catalogue-map.js`, pas des identifiants métier Supabase.

| Module pédagogique | Nœuds catalogue candidats | Nature de la correspondance |
|---|---|---|
| MYC-R01 | MYC-01-01, MYC-01-02, MYC-02-01 | Fondements transversaux : introduction, organisation et développement |
| MYC-R07 | MYC-01-02, MYC-01-03, MYC-01-04 | Morphologie, diversité taxonomique, structures et cycles |
| MYC-R04 | MYC-01-03 | Correspondance directe : classification et identification |
| MYC-R02 | MYC-01-05 | Correspondance directe : écologie fongique |
| MYC-R06 | MYC-01-05 | Extension spécialisée de l'écologie vers les associations plante–champignon |
| MYC-R03 | MYC-02-01 à MYC-02-05 | Correspondance directe avec physiologie, nutrition, facteurs, cinétique et stress |
| MYC-R05 | MYC-03-03 et MYC-03-04, partiellement | Méthodes de laboratoire connexes, mais le catalogue ne contient pas encore de module explicite sur le plan expérimental et la qualité des données |

### Écart catalogue identifié

MYC-R05 couvre la conception expérimentale et l'interprétation des résultats. Les entrées MYC-03-03 « Asepsie et organisation du laboratoire » et MYC-03-04 « Isolement et purification » ne couvrent pas intégralement cette compétence. Il faut donc prévoir, lors d'une future décision éditoriale, un emplacement distinct dans MYC-03 du type « Conception expérimentale, témoins et validation des résultats ». Ne pas le créer automatiquement dans cette passe.

## 4. Relations pédagogiques à distinguer

- **Prérequis** : relation dirigée, utilisée pour ordonner l'apprentissage ou déterminer une disponibilité.
- **Complémentarité** : relation non dirigée, utile pour naviguer vers un approfondissement.
- **Application** : lien entre une notion et une situation d'usage, sans prétendre à une dépendance pédagogique.
- **Correspondance catalogue–contenu** : association technique entre un emplacement de catalogue et une ressource pédagogique ; ce n'est pas une relation scientifique entre deux modules.
- **Hyphes visuelles** : éléments de présentation uniquement ; elles ne doivent jamais être converties en prérequis ou en relations académiques.

Les liens de connaissance entre modules ne seront marqués comme vérifiés qu'avec une justification éditoriale explicite. Les prérequis proposés dans le tableau de progression restent à valider avant activation fonctionnelle.

## 5. État et limites

- MYC-R01 à MYC-R07 : sept fichiers pédagogiques français présents sur la branche de travail.
- Les références `editorial_ref` restent provisoires.
- Aucun `business_id` n'est inventé.
- Les modules ne sont pas encore publiables/importables dans le runtime.
- Le catalogue contient encore des intitulés génériques d'emplacements pédagogiques.
- Aucun changement de coordonnées, de géométrie, de branches ou de relations académiques de l'Atlas n'est inclus ici.
- Aucune migration ni écriture Supabase n'est autorisée ou effectuée.
