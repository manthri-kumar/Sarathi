"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {variants,manualExpenses,compareBudgetPlans,budgetDiscoveryForChat}=require("../services/budget/BudgetIntelligenceService");
const {prepareTurn}=require("../services/ChatLanguageService");
const {searchTravelPrices}=require("../services/pricing/TravelPricingService");
const base={origin:"Visakhapatnam", mode:"budget",days:3,budget:6000,travellers:2,rooms:1,
  transport:"train", hotelType:"budget",startDate:"2032-03-10",endDate:"2032-03-12"};
const now=new Date("2032-02-10T00:00:00Z");
test("budget discovery never ranks an incomplete price as affordable, even with a user amount",async()=>{
  const result=await compareBudgetPlans({...base,manualExpenses:[{label:"Meal",amount:"15.25",quantity:2,classification:"live"}]},
    {providers:[],now});
  assert.equal(result.comparisons.length,3);
  assert.equal(result.cheapestIndex,null);
  assert.equal(result.manual.total,30.5);
  assert.equal(result.manual.entries[0].classification,"user_entered");
  assert(result.comparisons.every(r=>r.pricing.completeTotal===null && r.pricing.budgetStatus==="incomplete"));
  assert.throws(()=>manualExpenses([{amount:-1}]));
});
test("bounded comparisons shift both dates and avoid unsupported inventory calls",async()=>{
  const input={...base,flexibleDates:true,compareTransport:"bus",compareHotel:"standard"};
  const items=variants(input,{now});
  assert.equal(items.length,8);
  assert(items.some(r=>r.startDate==="2032-03-09" && r.endDate==="2032-03-11"));
  assert(items.some(r=>r.transport==="bus" && r.hotelType==="standard"));
  let calls=0;
  await compareBudgetPlans(input,{now,providers:[{id:"restricted",authorized:true,categories:["transport"],search:()=>{calls++;return [];}}]});
  assert.equal(calls,0);
});
test("mismatched occupancy, travellers, missing fees, stale price, invalid currency and demo providers fail closed", async()=>{
  const input={...base,destination:"Araku Valley"};
  const provider={id:"fixture",categories:["accommodation"],authorized:true,search:async scope=>{
    const offer={category:"accommodation",currency:"INR",amount:1,taxes:0,fees:1,availability:"available",
      quoteId:"room",classification:"live",scope,coverage:"requested_trip",sourceUrl:"https://example.test/",
      retrievedAt:now.toISOString(),expiresAt:new Date(+now+60000).toISOString()};
    return [{...offer,scope:{...scope,rooms:2}},{...offer,scope:{...scope,travellers:3}},
      {...offer,fees:undefined},{...offer,expiresAt:now.toISOString()},{...offer,currency:"USD"}];
  }};
  const result=await searchTravelPrices(input,{now,providers:[provider,{...provider,demo:true}]});
  assert.deepEqual(result.quotes,[]);
  assert.deepEqual(result.providerStatus,[{provider:"fixture",status:"rejected"}]);
});
test("choosing a destination and then changing an interest preserves other constraints",()=>{
  const s={};
  budgetDiscoveryForChat(s,"I have Rs 6,000 and three days. Where can I travel from Visakhapatnam?");
  budgetDiscoveryForChat(s,"second option");
  prepareTurn(s,"I prefer nature and heritage");
  assert.equal(s.trip.destination,"Bheemunipatnam");
  assert.equal(s.trip.budget,6000);
  assert.equal(s.trip.days,3);
  assert.deepEqual(s.trip.preferences.interests,["heritage","nature"]);
});
