const test=require("node:test");
const assert=require("node:assert/strict");
process.env.GOOGLE_GEO_KEY="denied-fixture";
process.env.GOOGLE_API_KEY="working-fixture";
const router=require("../routes/geocode");
const handler=router.stack.find(item=>item.route?.path==="/reverse").route.stack.at(-1).handle;
function response(){return {code:200,body:null,status(n){this.code=n;return this;},json(x){this.body=x;return this;}};}
test("reverse geocoding retries a distinct configured key and caches only verified results",async t=>{
  const urls=[];
  t.mock.method(global,"fetch",async url=>{
    urls.push(String(url));
    const okay=new URL(url).searchParams.get("key")==="working-fixture";
    return {ok:true,json:async()=>okay
      ? {status:"OK",results:[{address_components:[{types:["locality"],long_name:"Visakhapatnam"}]}]}
      : {status:"REQUEST_DENIED",results:[]}};
  });
  const req={query:{lat:"17.6868",lng:"83.2185"},headers:{},ip:"fixture"};
  const first=response();
  await handler(req,first);
  assert.equal(first.code,200);
  assert.equal(first.body.results[0].address_components[0].long_name,"Visakhapatnam");
  assert.equal(urls.length,2);
  await handler(req,response());
  assert.equal(urls.length,2);
});
test("invalid coordinates are rejected before provider calls",async()=>{
  const res=response();
  await handler({query:{lat:"91",lng:"83"},headers:{},ip:"fixture"},res);
  assert.equal(res.code,400);
});
