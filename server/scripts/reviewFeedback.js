"use strict";
// Run in an approved operations environment with the existing Mongo connection variable.
// No network-facing moderation or administration route.
const mongoose=require("mongoose");
const {Report,Count}=require("../services/productSignals");
async function main(){
  const [id,status,reference]=process.argv.slice(2);
  if(!process.env.MONGO_URI) throw Error("Configuration required");
  await mongoose.connect(process.env.MONGO_URI,{serverSelectionTimeoutMS:7000});
  if (!id) {
    console.table(await Count.find().sort({_id:-1}).limit(100).lean());
    console.table(await Report.find({status:{$in:["new","reviewing"]}})
      .sort({createdAt:-1}).select("area reason sourceId version status createdAt").limit(50).lean());
    return;
  }
  if(!/^[a-f0-9]{24}$/.test(id) || !["reviewing","corrected","dismissed"].includes(status) ||
      !/^(?:[a-f0-9]{7,40}|[A-Z]{2,12}-\d+)$/.test(reference||"")) throw Error("Invalid review");
  const result=await Report.updateOne({_id:id,status:status==="reviewing"?"new":"reviewing"},
    {$set:{status},$push:{decisions:{status,at:new Date(),reference}}},{runValidators:true});
  if(!result.modifiedCount) throw Error("Check review transition");
}
main().catch(e=>{console.error("Could not complete review",e.name);process.exitCode=1;}).finally(()=>mongoose.disconnect());
