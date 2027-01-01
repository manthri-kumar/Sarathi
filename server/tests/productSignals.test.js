const test=require("node:test");
const assert=require("node:assert/strict");
const {reportFields,Report}=require("../services/productSignals");
test("feedback accepts only bounded reasons and public document identifiers",()=>{
  const payload={area:"history",reason:"outdated",sourceId:"a".repeat(24)};
  assert.deepEqual(reportFields(payload),payload);
  for(const spoof of [{userId:"me"},{lat:1},{text:"private"},{area:"chat"},{reason:{$gt:""}},{version:"invalid"}])
    assert.equal(reportFields({...payload,...spoof}),null);
  assert(Report.schema.indexes().some(([,v])=>v.expireAfterSeconds===0));
});
