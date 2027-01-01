import React, {useState} from "react";
import {API_URL} from "../config";

export default function ReportIssue({area,source}) {
  const [reason,setReason]=useState("incorrect");
  const [message,setMessage]=useState("");
  const [pending,setPending]=useState(false);
  async function submit(){
    if (pending) return;
    setPending(true);
    const body={area,reason};
    if (area==="history" && /^[a-f0-9]{24}$/.test(source?.sourceId)) {
      body.sourceId=source.sourceId;
      if (/^[a-f0-9]{24}$/.test(source.documentVersion)) body.version=source.documentVersion;
    }
    try {
      const res=await fetch(API_URL+"/api/feedback",{method:"POST",headers:{"Content-Type":"application/json",
        Authorization:"Bearer "+localStorage.getItem("token")},body:JSON.stringify(body)});
      if (!res.ok) throw new Error();
      setMessage("Reported for review. Reference "+(await res.json()).reference);
    } catch {setMessage("Unable to send. Check your session or try again later.");}
    finally {setPending(false);}
  }
  return <details className="report-issue">
    <summary>Report a problem</summary>
    <p>Only the category, reason and any public source reference are sent with your report.</p>
    <label>Reason <select value={reason} onChange={e=>setReason(e.target.value)}>
      <option value="incorrect">Incorrect information</option><option value="outdated">Out of date</option>
      <option value="unsupported">Missing evidence</option><option value="irrelevant">Irrelevant result</option>
      <option value="unhelpful">Unhelpful answer</option>
    </select></label>
    <button type="button" disabled={pending} onClick={submit}>{pending?"Sending…":"Send report"}</button>
    <p role="status">{message}</p>
  </details>;
}
