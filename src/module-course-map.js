// Correspondances éditoriales explicites entre cours rédigés et modules canoniques.
// Une correspondance indique une couverture pédagogique, pas une équivalence complète.
// Les cours restent DRAFT et ne deviennent pas des ressources publiques par ce lien.
export const moduleCourseMap = [
  {
    editorialRef: "MYC-R01",
    title: "Biologie du mycélium et cycle de développement des champignons",
    summary: "Organisation fongique, croissance hyphale, nutrition et développement.",
    moduleCodes: ["MYC-01-02", "MYC-01-04", "MYC-02-01", "MYC-02-02", "MYC-02-03", "MYC-02-04", "MYC-02-05"],
    editorialStatus: "DRAFT"
  },
  {
    editorialRef: "MYC-R02",
    title: "Écologie trophique, colonisation et interactions des champignons",
    summary: "Stratégies trophiques, décomposition, colonisation et écologie des communautés.",
    moduleCodes: ["MYC-01-05", "MYC-06-03"],
    editorialStatus: "DRAFT"
  },
  {
    editorialRef: "MYC-R03",
    title: "Physiologie fongique : nutrition, métabolisme et réponses environnementales",
    summary: "Fonctionnement cellulaire, acquisition des nutriments, métabolisme et stress.",
    moduleCodes: ["MYC-02-01", "MYC-02-02", "MYC-02-03", "MYC-02-05", "MYC-06-01"],
    editorialStatus: "DRAFT"
  },
  {
    editorialRef: "MYC-R04",
    title: "Systématique et identification des champignons",
    summary: "Taxonomie, nomenclature, caractères morphologiques et identification moléculaire.",
    moduleCodes: ["MYC-01-03", "MYC-03-01"],
    editorialStatus: "DRAFT"
  },
  {
    editorialRef: "MYC-R05",
    title: "Méthodes expérimentales en mycologie et interprétation des résultats",
    summary: "Question scientifique, hypothèses, variables, témoins, méthodes et incertitudes.",
    moduleCodes: [],
    editorialStatus: "DRAFT",
    mappingStatus: "UNMAPPED",
    mappingNote: "Aucun module canonique dédié aux méthodes expérimentales en mycologie n'existe encore. Ne pas rattacher artificiellement ce cours."
  },
  {
    editorialRef: "MYC-R06",
    title: "Champignons et plantes : mycorhizes, endophytes et maladies",
    summary: "Associations fongiques avec les plantes, symbioses et pathogénicité.",
    moduleCodes: ["BIO-04-03"],
    editorialStatus: "DRAFT"
  },
  {
    editorialRef: "MYC-R07",
    title: "Diversité des champignons : grands groupes, structures et formes de croissance",
    summary: "Grands groupes fongiques, structures reproductives et formes de croissance.",
    moduleCodes: ["MYC-01-01", "MYC-01-02", "MYC-01-03", "MYC-01-04"],
    editorialStatus: "DRAFT"
  }
];

export function coursesForModule(moduleCode) {
  return moduleCourseMap.filter((course) => course.moduleCodes.includes(moduleCode));
}
