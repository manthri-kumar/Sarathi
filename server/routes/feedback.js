"use strict";
const router = require("express").Router();
const requireAuth = require("../middleware/authMiddleware");
const {providerRateLimit}=require("../middleware/providerRateLimit");
const {Report,count,reportFields}=require("../services/productSignals");
router.post("/",requireAuth,providerRateLimit("feedback",8),async(req,res)=>{
  const fields=reportFields(req.body);
  if (!fields) return res.status(400).json({error:"Choose an issue type and reason."});
  const issue = await Report.create({...fields,expiresAt:new Date(Date.now()+90*86400000)});
  count("report");
  return res.status(201).json({reference:issue.id});
});
router.post("/return",requireAuth,providerRateLimit("return",1),(_req,res)=>{
  count("returnVisit");
  res.sendStatus(204);
});
module.exports=router;
