import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { parse } from 'csv-parse/sync';
const db=new PrismaClient();
const base=process.env.DEAL_TEST_API_URL||'http://127.0.0.1:3101', org='11111111-1111-4111-8111-111111111111', other='22222222-2222-4222-8222-222222222222';
async function token(username:string){const response=await fetch('http://127.0.0.1:8181/realms/deal-meadow/protocol/openid-connect/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'password',client_id:'deal-meadow',client_secret:'local-only-client-secret',username,password:'demo-local'})});assert.equal(response.status,200,await response.clone().text());return (await response.json()).access_token;}
async function call(access:string,path:string,method='GET',body?:unknown,organization=org){const r=await fetch(`${base}/${path}`,{method,headers:{authorization:`Bearer ${access}`,'x-org-id':organization,'content-type':'application/json'},...(body!==undefined?{body:JSON.stringify(body)}:{})});return r;}
async function main(){
 const [seller,viewer,otherUser]=await Promise.all(['seller','viewer','other'].map(token));
 let r=await call(seller,'contacts','POST',{name:'Test Contact',company:'Test Studio',email:'test@example.com'});assert.equal(r.status,201,await r.clone().text());const contact=await r.json();
 r=await call(seller,'deals','POST',{name:'Test Deal',company:'Test Studio',value:123.45,stage:'New'});assert.equal(r.status,201,await r.clone().text());const deal=await r.json();
 r=await call(seller,`deals/${deal.id}/stage`,'PATCH',{stage:'Won'});assert.equal(r.status,200,await r.clone().text());
 r=await call(seller,'metrics');const metrics=await r.json();assert(Number(metrics.wonValue)>=123.45);assert(metrics.conversion>0);
 r=await call(seller,'quotes','POST',{title:'Test quote',company:'Test Studio',dealId:deal.id,lines:[{description:'Design',quantity:2,unitPrice:61.25}]});assert.equal(r.status,201,await r.clone().text());const quote=await r.json();
 r=await call(seller,`quotes/${quote.id}/pdf`);assert.equal(r.status,200);const pdf=Buffer.from(await r.arrayBuffer());assert.equal(pdf.subarray(0,5).toString(),'%PDF-');const extracted=spawnSync('pdftotext',['-','-'],{input:pdf});assert.equal(extracted.status,0);assert.match(extracted.stdout.toString(),/122\.50/);
 r=await call(seller,`quotes/${quote.id}/pdf?lang=es`);assert.equal(r.status,200);const spanishPdf=spawnSync('pdftotext',['-','-'],{input:Buffer.from(await r.arrayBuffer())});assert.equal(spanishPdf.status,0);assert.match(spanishPdf.stdout.toString(),/Cotización/);assert.match(spanishPdf.stdout.toString(),/Empresa: Test Studio/);assert.match(spanishPdf.stdout.toString(),/122\.50/);
 r=await call(viewer,'contacts','POST',{name:'Denied',company:'Test Studio',email:'test@example.com'});assert.equal(r.status,403);
 r=await call(otherUser,`deals/${deal.id}`,'GET',undefined,org);assert.equal(r.status,403);
 r=await call(otherUser,`deals/${deal.id}`,'GET',undefined,other);assert.equal(r.status,404);
 r=await call(seller,`deals/${deal.id}`);assert.equal((await r.json()).stage,'Won');
 const before=(await (await call(seller,'contacts')).json()).length;
 r=await call(seller,'contacts/import','POST',{csv:'name,company,email\nValid,Example,valid@example.com\nInvalid,Example,not-an-email'});assert.equal(r.status,400);
 assert.equal((await (await call(seller,'contacts')).json()).length,before);
 const suspicious=parse('name,company,email,__proto__\nExample,Studio,example@example.com,value',{columns:true})[0];assert.equal(Object.getPrototypeOf(suspicious),Object.prototype);assert(Object.hasOwn(suspicious,'__proto__'));assert.equal(({} as any).polluted,undefined);
 r=await call(seller,'quotes','POST',{title:'Too many lines',company:'Test Studio',lines:Array.from({length:101},()=>({description:'Item',quantity:1,unitPrice:1}))});assert.equal(r.status,400);assert.equal((await r.json()).error,'Invalid data');
 r=await fetch(`${base}/deals`);assert.equal(r.status,401);
 r=await fetch(`${base}/deals`,{headers:{authorization:'Bearer invalid','x-org-id':org}});assert.equal(r.status,401);
 r=await call(seller,'activity','POST',{text:'Test note preserved after opportunity deletion',dealId:deal.id});assert.equal(r.status,201);const note=await r.json();
 const activityIds=(await db.activity.findMany({where:{orgId:org,dealId:deal.id},select:{id:true}})).map(item=>item.id);
 r=await call(viewer,`deals/${deal.id}`,'DELETE');assert.equal(r.status,403);
 r=await call(otherUser,`deals/${deal.id}`,'DELETE',undefined,other);assert.equal(r.status,404);
 r=await call(seller,`deals/${deal.id}`,'DELETE');assert.equal(r.status,204,await r.clone().text());
 r=await call(seller,`deals/${deal.id}`);assert.equal(r.status,404);
 r=await call(seller,`quotes/${quote.id}`);assert.equal(r.status,200);assert.equal((await r.json()).dealId,null);
 const preserved=await db.activity.findMany({where:{orgId:org,id:{in:activityIds}}});assert.equal(preserved.length,activityIds.length);assert(preserved.every(item=>item.dealId===null));assert(preserved.some(item=>item.id===note.id));
 assert(await db.auditEvent.findFirst({where:{orgId:org,action:'deals.delete',entityId:deal.id}}));
 await call(seller,`quotes/${quote.id}`,'DELETE');await call(seller,`contacts/${contact.id}`,'DELETE');await db.activity.deleteMany({where:{orgId:org,id:{in:activityIds}}});
 console.log('PASS: OIDC, seller write, PDF, metrics, viewer restriction, tenant isolation, persistence, atomic CSV, invalid token, safe deal deletion');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
