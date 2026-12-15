/** Validate the three-way pedagogical coverage of every learning outcome. */
export function validateTraceability(doc, file = "module.json") {
  const errors = [];
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) return errors;
  const outcomes = Array.isArray(doc.learning_outcomes) ? doc.learning_outcomes : [];
  const ids = new Set(outcomes.map((outcome) => outcome?.id).filter((id) => typeof id === "string"));
  const taught = new Set();
  const practiced = new Set();
  for (const lesson of Array.isArray(doc.lessons) ? doc.lessons : []) {
    for (const id of Array.isArray(lesson?.learning_outcome_ids) ? lesson.learning_outcome_ids : []) {
      if (ids.has(id)) taught.add(id);
    }
  }
  for (const activity of Array.isArray(doc.activities) ? doc.activities : []) {
    for (const id of Array.isArray(activity?.learning_outcome_ids) ? activity.learning_outcome_ids : []) {
      if (ids.has(id)) practiced.add(id);
    }
  }
  for (const outcome of outcomes) {
    if (typeof outcome?.id !== "string") continue;
    if (!taught.has(outcome.id)) errors.push(`${file}: learning outcome not taught ${outcome.id}`);
    if (!practiced.has(outcome.id)) errors.push(`${file}: learning outcome not practiced ${outcome.id}`);
  }
  return errors;
}
