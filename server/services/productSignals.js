"use strict";
const mongoose = require("mongoose");
const events = ["planGenerated","budgetIdeas","tripSaved","chatPositive","chatNegative","templeOpened","returnVisit","providerFailure","report"];
const areas = ["pricing","history","recommendation","chat"];
const reasons = ["incorrect","outdated","irrelevant","unsupported","unhelpful"];
const aggregate = new mongoose.Schema({
  _id:String, count:Number, expiresAt:Date,
},{versionKey:false});
aggregate.index({expiresAt:1},{expireAfterSeconds:0});
const issue = new mongoose.Schema({
  area:{type:String,enum:areas,required:true},reason:{type:String,enum:reasons,required:true},
  sourceId:String, version:String, status:{type:String,enum:["new","reviewing","corrected","dismissed"],default:"new"},
  decisions:[{status:String,at:Date,reference:String}], expiresAt:Date,
},{timestamps:true});
issue.index({expiresAt:1},{expireAfterSeconds:0});
issue.index({status:1,createdAt:-1});
const Count = mongoose.models.ProductCount || mongoose.model("ProductCount",aggregate);
const Report = mongoose.models.ContentReport || mongoose.model("ContentReport",issue);
function count(event) {
  if (!events.includes(event) || mongoose.connection.readyState!==1) return;
  const key=new Date().toISOString().slice(0,10)+"/"+event;
  Count.updateOne({_id:key},{$inc:{count:1},$setOnInsert:{expiresAt:new Date(Date.now()+90*86400000)}},{upsert:true})
    .catch(()=>{}); // Metrics must never block a user operation.
}
function reportFields(body) {
  if (!body || !areas.includes(body.area) || !reasons.includes(body.reason) ||
      Object.keys(body).some(key=>!["area","reason","sourceId","version"].includes(key))) return null;
  const result={area:body.area,reason:body.reason};
  for (const key of ["sourceId","version"]) {
    if (body[key]!=null) {
      if(body.area!=="history" || typeof body[key]!=="string" || !/^[a-f0-9]{24}$/.test(body[key]))return null;
      result[key]=body[key];
    }
  }
  return result;
}
function recordOutcome(req,res,next) {
  if(req.method!=="POST") return next();
  const path=req.path.replace(/\/$/,"");
  if(!["/api/itinerary/optimize","/api/trip-planner/generate","/api/pricing/compare","/api/trips","/api/chat/feedback","/api/temples/chat"].includes(path)) return next();
  const send=res.json.bind(res);
  res.json=body=>{
    if (res.statusCode>=500 || body?.pricing?.providerStatus?.some(p=>["timeout","rate_limited","unavailable"].includes(p.status))) count("providerFailure");
    if (res.statusCode<300) {
      if(path==="/api/trips") count("tripSaved");
      if(path==="/api/chat/feedback") count(body?.feedback==="up"?"chatPositive":"chatNegative");
      if(path==="/api/temples/chat") count("templeOpened");
      if(path==="/api/pricing/compare" && req.body?.mode==="budget" && body?.comparisons?.length) count("budgetIdeas");
      if(body?.scheduledCount>0 || body?.itinerary?.some?.(day=>day.slots?.length)) count("planGenerated");
    }
    return send(body);
  };
  next();
}
module.exports={Count,Report,count,reportFields,recordOutcome};
