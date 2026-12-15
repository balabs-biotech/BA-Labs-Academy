import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { validateTraceability } from "./validate-traceability.mjs";

const requireBusinessId = process.argv.includes("--require-business-id");
const rootArg = process.argv.slice(2).find(arg => !arg.startsWith("--"));
const root = rootArg ?? path.resolve("packages/content-schema");
const schema = JSON.parse(fs.readFileSync(path.join(root, "schema/academy-module.schema.json"), "utf8"));
const inputDirIndex = process.argv.indexOf("--input-dir");
const inputDirArg = inputDirIndex >= 0 ? process.argv[inputDirIndex + 1] : null;
if (inputDirIndex >= 0 && (!inputDirArg || inputDirArg.startsWith("--"))) throw new Error("--input-dir requires a directory path");
const fixturesDir = inputDirArg ? path.resolve(process.cwd(), inputDirArg) : path.join(root, "fixtures");
if (!fs.existsSync(fixturesDir) || !fs.statSync(fixturesDir).isDirectory()) throw new Error("Content input directory does not exist: " + fixturesDir);
const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats(ajv);
const validateShape = ajv.compile(schema);
const forbidden = new Set(["status","editorial_status","visibility","published_at","department_code","department_codes","domain_code","domain_codes","atlas_nodes","atlas_edges","relations","membership","editorial","notion_page_id","internal_notes","review_notes","editorial_history"]);
const errors = [], businessIds = new Set(), editorialRefs = new Set(), entityIds = new Map();
const collectJsonFiles = dir => fs.readdirSync(dir, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name)).flatMap(entry => { const full=path.join(dir,entry.name); return entry.isDirectory()?collectJsonFiles(full):entry.isFile()&&entry.name.endsWith(".json")?[full]:[]; });
const files = collectJsonFiles(fixturesDir);
if (!files.length) errors.push("No fixture JSON files found.");
const register = (id,file,kind) => {
 if (typeof id !== "string" || !id) return;
 if (entityIds.has(id)) errors.push(file + ": duplicate entity id " + id + " (already used by " + entityIds.get(id) + ")");
 else entityIds.set(id,file + " " + kind);
};
for (const file of files) {
 const full=file; const relativeFile=path.relative(fixturesDir,file).split(path.sep).join("/"); let doc;
 try { doc=JSON.parse(fs.readFileSync(full,"utf8")); } catch(e) { errors.push(relativeFile+": invalid JSON: "+e.message); continue; }
 if (!validateShape(doc)) errors.push(file+": schema: "+ajv.errorsText(validateShape.errors,{separator:"; "}));
 if (!doc || typeof doc!=="object" || Array.isArray(doc)) continue;
 errors.push(...validateTraceability(doc,file));
 if (typeof doc.business_id==="string") { if(businessIds.has(doc.business_id))errors.push(file+": duplicate business_id "+doc.business_id); businessIds.add(doc.business_id); }
 if (typeof doc.editorial_ref==="string") { if(editorialRefs.has(doc.editorial_ref))errors.push(file+": duplicate editorial_ref "+doc.editorial_ref); editorialRefs.add(doc.editorial_ref); }
 if (typeof doc.business_id!=="string" && typeof doc.editorial_ref!=="string") errors.push(file+": requires an assigned business_id or a provisional editorial_ref");
 if (requireBusinessId && typeof doc.business_id!=="string") errors.push(file+": missing assigned business_id required for runtime import");
 for (const [key,kind] of [["learning_outcomes","learning outcome"],["lessons","lesson"],["activities","activity"],["assessments","assessment"]])
  for (const item of Array.isArray(doc[key])?doc[key]:[]) if(item&&typeof item==="object")register(item.id,file,kind);
 const lessons=Array.isArray(doc.lessons)?doc.lessons:[];
 const orders=lessons.map(x=>x?.sequence_order).filter(Number.isInteger);
 if(new Set(orders).size!==orders.length)errors.push(file+": duplicate lesson sequence_order");
 const assessments=Array.isArray(doc.assessments)?doc.assessments:[];
 const weights=assessments.reduce((s,x)=>s+(typeof x?.weight_percent==="number"?x.weight_percent:0),0);
 if(Math.abs(weights-100)>1e-9)errors.push(file+": assessment weights total "+weights+", expected 100");
 const outcomes=Array.isArray(doc.learning_outcomes)?doc.learning_outcomes:[];
 const outcomeIds=new Set(outcomes.map(x=>x?.id).filter(x=>typeof x==="string"));
 const assessed=new Set();
 for(const assessment of assessments)for(const id of Array.isArray(assessment?.learning_outcome_ids)?assessment.learning_outcome_ids:[]) {
  if(!outcomeIds.has(id))errors.push(file+": unresolved assessment learning outcome "+id);
  assessed.add(id);
 }
 for(const kind of ["lessons","activities"])for(const item of Array.isArray(doc[kind])?doc[kind]:[]) {
  for(const id of Array.isArray(item?.learning_outcome_ids)?item.learning_outcome_ids:[])
   if(!outcomeIds.has(id))errors.push(file+": unresolved "+kind+" learning outcome "+id);
 }
 for(const outcome of outcomes)if(!assessed.has(outcome.id))errors.push(file+": learning outcome not assessed "+outcome.id);
 const scan=(value,at="$")=>{if(Array.isArray(value))value.forEach((x,i)=>scan(x,at+"["+i+"]"));else if(value&&typeof value==="object")for(const [k,v] of Object.entries(value)){if(forbidden.has(k))errors.push(file+": forbidden workflow/registry key "+at+"."+k);scan(v,at+"."+k);}};
 scan(doc);
}
if(errors.length){for(const e of errors)console.error("ERROR:",e);process.exitCode=1;}
else console.log("Validated "+files.length+" pedagogical module(s) from "+fixturesDir+": schema + unique IDs + lesson order + assessment weights + lesson/activity/assessment outcome links + workflow isolation.");