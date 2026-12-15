-- Rebootstrap the Academy's canonical disciplinary registry after project restoration.
-- Safe to re-run: existing records are preserved; all new records remain DRAFT/INTERNAL.
begin;

insert into public.departments
  (code,slug,title,summary,color_token,sort_order,status,visibility)
values
  ('MIC','microbiologie','Microbiologie','Bactéries, levures, biologie cellulaire, diversité microbienne, physiologie et interactions.','blue',10,'DRAFT','INTERNAL'),
  ('BIO','sciences-vegetales','Sciences végétales','Physiologie végétale, agronomie, propagation, multiplication, culture et systèmes de production végétale.','green',20,'DRAFT','INTERNAL'),
  ('AGR','sols-ecosystemes','Sols & écosystèmes','Écologie, pédologie, substrats, fertilité, cycles biologiques, agroécologie et fonctionnement des écosystèmes.','earth',30,'DRAFT','INTERNAL'),
  ('BPR','bioprocedes','Bioprocédés','Fermentation, cultures, bioconversion, procédés biologiques, montée en échelle et conduite des bioproductions.','teal',40,'DRAFT','INTERNAL'),
  ('BMT','biomateriaux','Biomatériaux','Mycomatériaux, fibres, matériaux biosourcés, composites, caractérisation et biofabrication.','amber',50,'DRAFT','INTERNAL'),
  ('GEN','ingenierie-instrumentation','Ingénierie & instrumentation','Capteurs, métrologie, équipements, conception mécanique, automatisation, contrôle et maintenance.','slate',60,'DRAFT','INTERNAL'),
  ('INF','sciences-numeriques','Sciences numériques','Programmation, ingénierie logicielle, données, statistiques, intelligence artificielle et modélisation.','indigo',70,'DRAFT','INTERNAL'),
  ('PHY','sciences-physiques-chimiques','Sciences physiques & chimiques','Chimie, physique, thermodynamique, mathématiques, transferts et méthodes quantitatives appliquées.','violet',80,'DRAFT','INTERNAL'),
  ('MYC','mycologie','MYCOLOGIE','Sciences fongiques & mycologie appliquée : biologie fongique, culture, symbioses, écologie, applications et mycomatériaux. Pôle central et transversal relié aux huit autres disciplines.','orange',90,'DRAFT','INTERNAL')
on conflict (code) do nothing;

insert into public.domains
  (code,slug,department_code,title,summary,sort_order,status,visibility)
values
  ('BPR-D01','bpr-d01-fermentation-et-cultures','BPR','Fermentation et cultures','Fermentations solides et liquides, cultures microbiennes et fongiques, milieux et cinétiques.',10,'DRAFT','INTERNAL'),
  ('BPR-D02','bpr-d02-bioconversion-et-valorisation','BPR','Bioconversion et valorisation','Transformation biologique de matières premières, coproduits et résidus en molécules et matériaux utiles.',20,'DRAFT','INTERNAL'),
  ('BPR-D03','bpr-d03-conduite-et-optimisation-des-procedes','BPR','Conduite et optimisation des procédés','Paramètres opératoires, bilans, transferts, rendement, reproductibilité et changement d’échelle.',30,'DRAFT','INTERNAL'),
  ('BPR-D04','bpr-d04-separation-purification-et-formulation','BPR','Séparation, purification et formulation','Opérations aval, concentration, stabilisation, formulation et conditionnement des bioproduits.',40,'DRAFT','INTERNAL'),
  ('BMT-D01','bmt-d01-mycomateriaux','BMT','Mycomatériaux','Matériaux composites à base de mycélium, croissance dirigée, moulage et post-traitement.',10,'DRAFT','INTERNAL'),
  ('BMT-D02','bmt-d02-fibres-et-materiaux-biosources','BMT','Fibres et matériaux biosourcés','Fibres végétales, lignocellulose, matrices naturelles et matériaux renouvelables.',20,'DRAFT','INTERNAL'),
  ('BMT-D03','bmt-d03-caracterisation-et-proprietes','BMT','Caractérisation et propriétés','Propriétés mécaniques, thermiques, hydriques, acoustiques et durabilité des biomatériaux.',30,'DRAFT','INTERNAL'),
  ('BMT-D04','bmt-d04-biofabrication-et-design-materiaux','BMT','Biofabrication et design matériaux','Mise en forme, biofabrication, conception de pièces et procédés de fabrication hybrides.',40,'DRAFT','INTERNAL'),
  ('PHY-D01','phy-d01-chimie-generale-et-analytique','PHY','Chimie générale et analytique','Structure de la matière, solutions, équilibres, analyses et méthodes physicochimiques.',10,'DRAFT','INTERNAL'),
  ('PHY-D02','phy-d02-physique-et-mesures','PHY','Physique et mesures','Grandeurs physiques, instrumentation de mesure, incertitudes et phénomènes physiques.',20,'DRAFT','INTERNAL'),
  ('PHY-D03','phy-d03-thermodynamique-et-transferts','PHY','Thermodynamique et transferts','Thermodynamique, chaleur, matière, fluides et transferts couplés.',30,'DRAFT','INTERNAL'),
  ('PHY-D04','phy-d04-mathematiques-et-modelisation','PHY','Mathématiques et modélisation','Mathématiques appliquées, calcul, équations, modélisation et résolution quantitative.',40,'DRAFT','INTERNAL')
on conflict (code) do nothing;

insert into public.atlas_nodes
  (node_key,entity_type,entity_key,title_override,visibility,status)
select 'DEPARTMENT:'||d.code,'DEPARTMENT',d.code,d.title,'INTERNAL','DRAFT'
from public.departments d
where d.code in ('MIC','BIO','AGR','BPR','BMT','GEN','INF','PHY','MYC')
on conflict (entity_type,entity_key) do nothing;

insert into public.atlas_edges
  (source_node_id,target_node_id,relation_type,rationale,status)
select myco.id,discipline.id,'RELATED_TO',
  'MYCOLOGIE est un pôle central transversal : relation disciplinaire à double lecture, sans subordination hiérarchique.',
  'DRAFT'
from public.atlas_nodes myco
cross join public.atlas_nodes discipline
where myco.entity_type='DEPARTMENT' and myco.entity_key='MYC'
  and discipline.entity_type='DEPARTMENT'
  and discipline.entity_key in ('MIC','BIO','AGR','BPR','BMT','GEN','INF','PHY')
on conflict (source_node_id,target_node_id,relation_type) do nothing;

commit;
