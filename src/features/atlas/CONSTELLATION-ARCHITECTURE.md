# BA Labs Academy — architecture canonique du moteur 2D

**Révision :** 2026-12-15  
**Référence technique :** moteur partagé `balabs-biotech/BA-lab/ecosystem-core/`

## 1. Principe directeur

L'Atlas représente une colonie mycélienne qui se développe dans une boîte de Petri. Sa géométrie doit être organique dans le détail, mais strictement lisible dans son organisation globale. Le modèle spatial est constitué de sphères concentriques et de secteurs angulaires récursifs.

Ce n'est ni un arbre de racines libre, ni un réseau de points distribués au hasard, ni un ensemble de branches qui peuvent dériver d'un territoire à l'autre.

## 2. Noyau et première sphère

MYCOLOGIE est le noyau central, placé à l'origine (0,0). Les huit univers sont disposés sur la première sphère, à distance radiale constante et avec un espacement angulaire égal de 45 degrés. L'ordre scientifique des univers est conservé : MIC, BIO, AGR, BPR, BMT, GEN, INF, PHY.

Les branches propres à MYCOLOGIE se développent dans une colonie interne compacte autour du noyau. Elles ne sont pas confondues avec les huit univers satellites.

## 3. Expansion fractale hiérarchique

Chaque univers reçoit un secteur angulaire réservé sur la sphère suivante. Ses enfants répartissent ce secteur en sous-secteurs proportionnels au poids de leurs sous-arbres. La même règle est appliquée récursivement à chaque génération.

- Les limites de secteur sont explicites et conservées dans les métadonnées géométriques.
- Un enfant ne peut jamais sortir du secteur de son parent.
- Un espace angulaire positif sépare les secteurs frères ; l'écart est réduit uniformément si la densité rend la marge initiale impossible.
- La variation déterministe d'angle et de rayon reste bornée à l'intérieur du secteur.
- Chaque génération progresse vers une sphère de rayon supérieur.
- L'ajout d'un contenu dans un univers ne doit pas redistribuer arbitrairement les autres univers.

Les courbes de Bézier asymétriques, les épaisseurs décroissantes et les hyphes secondaires fines donnent l'apparence biologique. Elles ne modifient jamais la topologie académique.

## 4. Anastomoses

Les territoires restent distincts et lisibles. Les connexions inter-univers sont limitées à un anneau de huit anastomoses visuelles entre territoires voisins. Elles sont explicitement marquées comme visuelles et ne créent aucune relation pédagogique ou parenté Notion. Les relations documentées conservent leur provenance et sont rendues séparément.

Aucune relaxation globale ni aucun solveur de répulsion ne peut déplacer les nœuds hors de leurs secteurs.

## 5. Données, sources et navigation

Les huit univers gardent leurs adaptateurs et sources indépendants. Les identifiants canoniques, parents, modules, parcours, relations et routes ne sont pas modifiés par le moteur géométrique. La sélection ouvre la fiche Academy ; l'ouverture d'une ressource reste une action explicite.

## 6. Couches logicielles

1. Sources et catalogue canoniques.
2. Adaptateurs et normalisation.
3. Graphe académique immuable.
4. Allocation sphérique et sectorisation fractale.
5. Morphologie mycélienne et anastomoses visuelles.
6. Rendu PixiJS et gestion des libellés.
7. Caméra, interactions, sélection et navigation.

## 7. Critères de validation

1. MYCOLOGIE reste au centre exact.
2. Les huit univers occupent une première sphère régulière.
3. Les secteurs hiérarchiques sont récursifs, disjoints et sans fuite entre univers.
4. Les générations s'étendent sur des rayons croissants.
5. Les hyphes restent organiques sans détruire la lecture sphérique.
6. Les anastomoses forment un maillage périphérique contrôlé.
7. Les 330 identifiants canoniques, les relations et les routes sont préservés.
8. La géométrie est déterministe.
9. Tests, build et vérifications Chromium/WebGL desktop et mobile passent avant publication.
