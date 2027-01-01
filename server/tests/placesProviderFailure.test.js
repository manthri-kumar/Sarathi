const test=require("node:test");
const assert=require("node:assert/strict");
const axios=require("axios");
process.env.GOOGLE_API_KEY="fixture-key";
const {searchPlaces}=require("../controllers/placesController");
const res=()=>({code:200,body:null,status(value){this.code=value;return this;},json(value){this.body=value;return this;}});
test("denied geocoding is reported as a provider failure, not an unknown city",async t=>{
  t.mock.method(axios,"get",async()=>({data:{status:"REQUEST_DENIED",results:[]}}));
  t.mock.method(console,"error",()=>{});
  const response=res();
  await searchPlaces({query:{city:"Visakhapatnam"}},response);
  assert.equal(response.code,502);
  assert.match(response.body.error,/provider/i);
});
test("a genuine zero-result geocode remains a missing city",async t=>{
  t.mock.method(axios,"get",async()=>({data:{status:"ZERO_RESULTS",results:[]}}));
  const response=res();
  await searchPlaces({query:{city:"Unlocated Town"}},response);
  assert.equal(response.code,404);
});
