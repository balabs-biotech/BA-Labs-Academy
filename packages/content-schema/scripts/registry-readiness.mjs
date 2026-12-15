import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function evaluateRegistryReadiness(modules) {
  const report = { ready: [], pending: [], errors: [] };
  const businessIds = new Map();
  const editorialRefs = new Map();

  for (const module of modules) {
    const file = module.file ?? "unknown.json";
    const businessId = typeof module.business_id === "string" && module.business_id.trim()
      ? module.business_id.trim()
      : null;
    const editorialRef = typeof module.editorial_ref === "string" && module.editorial_ref.trim()
      ? module.editorial_ref.trim()
      : null;

    if (!businessId && !editorialRef) {
      report.errors.push(file + ": missing business_id and editorial_ref");
      continue;
    }
    if (businessId && editorialRef) {
      report.errors.push(file + ": business_id and editorial_ref are mutually exclusive");
      continue;
    }

    if (businessId) {
      if (editorialRefs.has(businessId)) {
        report.errors.push(file + ": duplicate identity " + businessId + " (already used as editorial_ref by " + editorialRefs.get(businessId) + ")");
        continue;
      }
      if (businessIds.has(businessId)) {
        report.errors.push(file + ": duplicate business_id " + businessId + " (already used by " + businessIds.get(businessId) + ")");
        continue;
      }
      businessIds.set(businessId, file);
      report.ready.push({ file, business_id: businessId, title: module.title ?? null, state: "READY_FOR_REGISTRY_IMPORT" });
      continue;
    }

    if (businessIds.has(editorialRef)) {
      report.errors.push(file + ": duplicate identity " + editorialRef + " (already used as business_id by " + businessIds.get(editorialRef) + ")");
      continue;
    }
    if (editorialRefs.has(editorialRef)) {
      report.errors.push(file + ": duplicate editorial_ref " + editorialRef + " (already used by " + editorialRefs.get(editorialRef) + ")");
      continue;
    }
    editorialRefs.set(editorialRef, file);
    report.pending.push({
      file,
      editorial_ref: editorialRef,
      title: module.title ?? null,
      state: "BLOCKED_PENDING_BUSINESS_ID",
      reason: "business_id_required"
    });
  }

  return report;
}

function main() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const packageRoot = path.resolve(scriptDir, "..");
  const fixturesDir = path.join(packageRoot, "fixtures");
  const files = fs.readdirSync(fixturesDir).filter((name) => name.endsWith(".json")).sort();
  const modules = files.map((file) => ({
    ...JSON.parse(fs.readFileSync(path.join(fixturesDir, file), "utf8")),
    file
  }));
  const report = evaluateRegistryReadiness(modules);
  const totals = {
    ready_for_registry_import: report.ready.length,
    blocked_pending_business_id: report.pending.length,
    errors: report.errors.length
  };

  console.log(JSON.stringify({ totals, ...report }, null, 2));
  if (report.errors.length) process.exitCode = 1;
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) main();
