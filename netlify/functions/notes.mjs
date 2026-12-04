import { createHash } from "node:crypto";
import { getDatabase } from "@netlify/database";

export const config = { path: "/api/notes" };
export default async function notes(request) {
  const headers = {"Cache-Control":"no-store","Access-Control-Allow-Origin":"https://antivergil.cc","Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Allow-Methods":"GET, POST, OPTIONS"};
  const send = (body,status=200)=>Response.json(body,{headers,status});
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  const token=request.headers.get("authorization")?.match(/^Bearer ([\w-]{43})$/)?.[1];
  if(!token)return send({error:"Sign in required"},401);
  const {sql}=getDatabase();
  const hash=createHash("sha256").update(token).digest("hex");
  const [user]=await sql`SELECT google_subject AS subject FROM course_schedule_sessions WHERE token_hash=${hash} AND expires_at>now()`;
  if(!user)return send({error:"Session expired"},401);
  await sql`CREATE TABLE IF NOT EXISTS private_paper_notes(subject text NOT NULL,id text NOT NULL,paper jsonb,changed timestamptz DEFAULT now(),PRIMARY KEY(subject,id))`;
  if(request.method==="GET"){
    const rows=await sql`SELECT paper FROM private_paper_notes WHERE subject=${user.subject} AND paper IS NOT NULL ORDER BY changed DESC`;
    return send(rows.map(r=>r.paper));
  }
  if(request.method!=="POST")return send({},405);
  const raw=await request.text();if(raw.length>20000)return send({},413);
  let op;try{op=JSON.parse(raw)}catch{return send({},400)}
  if(!/^[\w-]{1,128}$/.test(op?.id||"") || !["remove","save","import"].includes(op.type))return send({},400);
  const n=op.note;
  if(op.type!=="remove" && (n?.id!==op.id||typeof n.text!=="string"||!n.text.trim()||n.text.length>8000||typeof n.target!=="string"||n.target.length>1200))return send({},400);
  const paper=op.type==="remove"?null:JSON.stringify(n);
  if(op.type==="import")await sql`INSERT INTO private_paper_notes(subject,id,paper) VALUES(${user.subject},${op.id},${paper}::jsonb) ON CONFLICT DO NOTHING`;
  else await sql`INSERT INTO private_paper_notes(subject,id,paper) VALUES(${user.subject},${op.id},${paper}::jsonb) ON CONFLICT(subject,id) DO UPDATE SET paper=excluded.paper,changed=now()`;
  return send({ok:true});
}
