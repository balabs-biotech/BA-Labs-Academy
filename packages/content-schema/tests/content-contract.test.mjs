import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here=path.dirname(fileURLToPath(import.meta.url)), root=path.resolve(here,"..");
const validator=path.join(root,"scripts/validate-content.mjs"), fixtureDir=path.join(root,"fixtures");
const read=name=>JSON.parse(fs.readFileSync(path.join(fixtureDir,name),"utf8"));
const run=(dir,args=[])=>spawnSync(process.execPath,[validator,dir,...args],{encoding:"utf8"});
const setup=docs=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"academy-content-"));
 fs.mkdirSync(path.join(dir,"schema"),{recursive:true});fs.mkdirSync(path.join(dir,"fixtures"),{recursive:true});
 fs.copyFileSync(path.join(root,"schema/academy-module.schema.json"),path.join(dir,"schema/academy-module.schema.json"));
 for(const [name,doc] of Object.entries(docs))fs.writeFileSync(path.join(dir,"fixtures",name),JSON.stringify(doc,null,2));
 return dir;
};
test("all four v1.2 fixtures pass schema and traceability validation",()=>{
 const docs={"agr.json":read("agr-b01.json"),"zoo.json":read("zoo-b01.json"),"mic.json":read("mic-r01.json"),"myc.json":read("myc-r01.json")};
 const result=run(setup(docs));assert.equal(result.status,0,result.stdout+"\n"+result.stderr);
});
test("rejects assessment weights that do not total 100",()=>{
 const doc=read("mic-r01.json");doc.assessments[0].weight_percent=19;
 const r=run(setup({"mic.json":doc}));assert.notEqual(r.status,0);assert.match(r.stderr,/weights total/);
});
test("rejects duplicate lesson sequence order",()=>{
 const doc=read("mic-r01.json");doc.lessons[1].sequence_order=1;
 const r=run(setup({"mic.json":doc}));assert.notEqual(r.status,0);assert.match(r.stderr,/duplicate lesson sequence_order/);
});
test("rejects unresolved lesson outcome references",()=>{
 const doc=read("mic-r01.json");doc.lessons[0].learning_outcome_ids=["MISSING-LO"];
 const r=run(setup({"mic.json":doc}));assert.notEqual(r.status,0);assert.match(r.stderr,/unresolved lessons learning outcome/);
});
test("rejects unresolved activity outcome references",()=>{
 const doc=read("mic-r01.json");doc.activities[0].learning_outcome_ids=["MISSING-LO"];
 const r=run(setup({"mic.json":doc}));assert.notEqual(r.status,0);assert.match(r.stderr,/unresolved activities learning outcome/);
});
test("rejects objectives that are never assessed",()=>{
 const doc=read("mic-r01.json");doc.assessments.forEach(a=>a.learning_outcome_ids=a.learning_outcome_ids.filter(x=>x!=="MIC-R01-LO01"));
 const r=run(setup({"mic.json":doc}));assert.notEqual(r.status,0);assert.match(r.stderr,/learning outcome not assessed/);
});
test("rejects workflow or registry fields in pedagogical files",()=>{
 const doc=read("mic-r01.json");doc.visibility="PUBLIC";
 const r=run(setup({"mic.json":doc}));assert.notEqual(r.status,0);assert.match(r.stderr,/forbidden workflow/);
});
test("accepts provisional editorial references without inventing a business ID",()=>{
 const doc=read("mic-r01.json");
 assert.equal(doc.business_id,undefined);
 assert.equal(doc.editorial_ref,"MIC-R01");
 const r=run(setup({"mic.json":doc}));assert.equal(r.status,0,r.stdout+"\n"+r.stderr);
});
test("rejects a module without either assigned or provisional identity",()=>{
 const doc=read("mic-r01.json");delete doc.editorial_ref;
 const r=run(setup({"mic.json":doc}));assert.notEqual(r.status,0);assert.match(r.stderr,/requires an assigned business_id or a provisional editorial_ref/);
});
test("rejects duplicate editorial references across files",()=>{
 const doc=read("mic-r01.json"),other=structuredClone(doc);
 const r=run(setup({"a.json":doc,"b.json":other}));assert.notEqual(r.status,0);assert.match(r.stderr,/duplicate editorial_ref/);
});
test("rejects duplicate business IDs across files",()=>{
 const doc=read("agr-b01.json"),other=structuredClone(doc);
 const r=run(setup({"a.json":doc,"b.json":other}));assert.notEqual(r.status,0);assert.match(r.stderr,/duplicate business_id/);
});
test("rejects duplicate entity IDs across modules",()=>{
 const mic=read("mic-r01.json"),myc=read("myc-r01.json");myc.lessons[0].id=mic.lessons[0].id;
 const r=run(setup({"mic.json":mic,"myc.json":myc}));assert.notEqual(r.status,0);assert.match(r.stderr,/duplicate entity id/);
});
test("rejects non-HTTPS resource URLs",()=>{
 const doc=read("mic-r01.json");doc.resources[0].url="ftp://example.org/resource";
 const r=run(setup({"mic.json":doc}));assert.notEqual(r.status,0);assert.match(r.stderr,/must match pattern/);
});
test("requires attribution and license for image resources",()=>{
 const doc=read("mic-r01.json");doc.resources.push({resource_type:"image",title:"Teaching image",url:"https://example.org/image.png"});
 const r=run(setup({"mic.json":doc}));assert.notEqual(r.status,0);assert.match(r.stderr,/attribution.*license/);
});
test("rejects provisional editorial references in runtime import mode",()=>{
 const doc=read("mic-r01.json");
 const r=run(setup({"mic.json":doc}),["--require-business-id"]);
 assert.notEqual(r.status,0);
 assert.match(r.stderr,/missing assigned business_id required for runtime import/);
});

test("rejects a module that mixes provisional and assigned identifiers",()=>{
 const doc=read("mic-r01.json");doc.business_id="MIC-R01";
 const r=run(setup({"mic.json":doc}));assert.notEqual(r.status,0);assert.match(r.stderr,/must match exactly one schema in oneOf/);
});
