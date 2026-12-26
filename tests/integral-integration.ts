import 'dotenv/config';
import {PrismaClient} from '@prisma/client';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const db=new PrismaClient(),base=process.env.DEAL_TEST_API_URL||'http://127.0.0.1:3101';
const org='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
async function token(username:string){const r=await fetch('http://127.0.0.1:8181/realms/deal-meadow/protocol/openid-connect/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'password',client_id:'deal-meadow',client_secret:'local-only-client-secret',username,password:'demo-local'})});assert.equal(r.status,200);return (await r.json()).access_token as string;}
async function call(access:string,path:string,method='GET',body?:unknown,orgId=org){return fetch(`${base}/${path}`,{method,headers:{authorization:`Bearer ${access}`,'x-org-id':orgId,'content-type':'application/json'},...(body!==undefined?{body:JSON.stringify(body)}:{})});}
async function ok(r:Response,status=200){assert.equal(r.status,status,await r.clone().text());return r.json();}
async function main(){
 const [admin,seller,viewer,otherUser]=await Promise.all(['admin','seller','viewer','other'].map(token));
 let r=await call(admin,'automations','POST',{name:'Prueba al crear',triggerStage:'New',taskTitle:'Seguimiento ficticio',dueDays:1,enabled:true});const rule=await ok(r,201);
 r=await call(admin,'automations','POST',{name:'Prueba al ganar',triggerStage:'Won',taskTitle:'Preparar entrega ficticia',dueDays:0,enabled:true});await ok(r,201);
 r=await call(seller,'automations','POST',{name:'Denegado',triggerStage:'New',taskTitle:'No crear',dueDays:0});assert.equal(r.status,403);
 const leadData={name:'Oportunidad ficticia integral',company:'Empresa ficticia integral',contactName:'Contacto ficticio',email:'ficticio@example.test',source:'Referido',status:'Qualified',value:150,ownerSubject:'demo-seller'};
 r=await call(viewer,'leads','POST',leadData);assert.equal(r.status,403);
 const lead=await ok(await call(seller,'leads','POST',leadData),201);assert.equal(lead.score,100);
 const conversions=await Promise.all([call(seller,`leads/${lead.id}/convert`,'POST',{}),call(seller,`leads/${lead.id}/convert`,'POST',{})]);assert.deepEqual(conversions.map(x=>x.status).sort(),[201,409]);const deal=await conversions.find(x=>x.status===201)!.json();
 const leads=await ok(await call(seller,'leads'));const converted=leads.find((x:any)=>x.id===lead.id);assert.equal(converted.convertedDealId,deal.id);assert.equal(converted.status,'Converted');assert(converted.contactId);
 assert.equal((await ok(await call(seller,'automations/runs'))).filter((x:any)=>x.ruleId===rule.id&&x.dealId===deal.id).length,1);
 r=await call(otherUser,`leads/${lead.id}/convert`,'POST',{},other);assert.equal(r.status,404);
 const product=await ok(await call(seller,'products','POST',{name:'Servicio ficticio',kind:'Service',price:100,recurrence:'Once',active:true}),201);assert.equal(Number(product.price),100);
 r=await call(seller,'quotes','POST',{title:'Cotización ficticia',company:'Empresa diferente',dealId:deal.id,lines:[{description:'Servicio ficticio',quantity:2,unitPrice:100}]});assert.equal(r.status,400);
 const quote=await ok(await call(seller,'quotes','POST',{title:'Cotización ficticia',company:'Empresa ficticia integral',dealId:deal.id,discountPercent:10,taxPercent:13,terms:'Condiciones de ejemplo',lines:[{description:'Servicio ficticio',quantity:2,unitPrice:100}]}),201);assert(quote.quoteNumber>0);
 r=await call(seller,`deals/${deal.id}`,'PUT',{name:deal.name,company:'Empresa ajena',value:150,stage:'New'});assert.equal(r.status,409);assert.equal((await ok(await call(seller,`deals/${deal.id}`))).companyId,deal.companyId);
 r=await call(seller,`quotes/${quote.id}/pdf?lang=es`);assert.equal(r.status,200);const extracted=spawnSync('pdftotext',['-','-'],{input:Buffer.from(await r.arrayBuffer())});assert.equal(extracted.status,0);assert.match(extracted.stdout.toString(),/203\.40/);assert.match(extracted.stdout.toString(),/Descuento/);
 const accepted=await Promise.all([call(seller,`quotes/${quote.id}/accept`,'POST',{}),call(seller,`quotes/${quote.id}/accept`,'POST',{})]);assert.deepEqual(accepted.map(x=>x.status),[200,200]);const wonDeal=await ok(await call(seller,`deals/${deal.id}`));assert.equal(wonDeal.stage,'Won');assert.equal(Number(wonDeal.value),203.4);assert.equal((await ok(await call(seller,'automations/runs'))).filter((x:any)=>x.stage==='Won'&&x.dealId===deal.id).length,1);
 const metrics=await ok(await call(seller,'metrics'));assert(Number(metrics.wonValue)>=203.4);assert(metrics.won>=1);const ownerMetrics=await ok(await call(seller,'metrics?owner=demo-seller'));assert.equal(Number(ownerMetrics.wonValue),203.4);const otherMetrics=await ok(await call(seller,'metrics?owner=demo-admin'));assert.equal(Number(otherMetrics.wonValue),0);
 const duplicate=await ok(await call(seller,`quotes/${quote.id}/duplicate`,'POST',{}),201);assert.notEqual(quote.quoteNumber,duplicate.quoteNumber);assert.equal(duplicate.status,'Draft');
 r=await call(seller,`quotes/${quote.id}`,'PUT',{title:'Cambio',company:'Empresa ficticia integral',lines:[{description:'x',quantity:1,unitPrice:1}]});assert.equal(r.status,409);
 const recurring=await ok(await call(seller,'tasks','POST',{title:'Repetición ficticia',due:'2026-01-31',done:false,recurrence:'Monthly',dealId:deal.id}),201);
 for(const done of [true,false,true])await ok(await call(seller,`tasks/${recurring.id}`,'PUT',{title:recurring.title,due:'2026-01-31',done}));
 const tasks=await ok(await call(seller,'tasks'));assert.equal(tasks.filter((x:any)=>x.title===recurring.title).length,2);assert(tasks.some((x:any)=>x.title===recurring.title&&x.due.startsWith('2026-02-28')));
 r=await call(seller,'goals','POST',{month:'2026-12',target:5000});assert.equal(r.status,403);await ok(await call(admin,'goals','POST',{month:'2026-12',target:5000}));
 const duplicateContact=await ok(await call(seller,'contacts','POST',{name:'Duplicado ficticio',company:'Empresa ficticia integral',email:'ficticio@example.test',phone:'extension-demo'}),201);await ok(await call(seller,'contacts/merge','POST',{primaryId:converted.contactId,duplicateId:duplicateContact.id}));assert.equal(await db.contact.count({where:{orgId:org,email:'ficticio@example.test'}}),1);assert.equal((await db.contact.findUnique({where:{orgId_id:{orgId:org,id:converted.contactId}}}))?.phone,'extension-demo');const conflict=await ok(await call(seller,'contacts','POST',{name:'Otro duplicado',company:'Empresa ficticia integral',email:'ficticio@example.test',phone:'dato-contrario'}),201);r=await call(seller,'contacts/merge','POST',{primaryId:converted.contactId,duplicateId:conflict.id});assert.equal(r.status,409);assert.equal(await db.contact.count({where:{orgId:org,email:'ficticio@example.test'}}),2);
 const activity=await ok(await call(seller,'activity','POST',{text:'Borrador ficticio',kind:'EmailDraft',dealId:deal.id}),201);assert.equal(activity.companyId,deal.companyId);
 const contactActivity=await ok(await call(seller,'activity','POST',{text:'Nota de empresa',contactId:converted.contactId}),201);assert.equal(contactActivity.companyId,deal.companyId);await ok(await call(seller,`contacts/${converted.contactId}`,'PUT',{name:'Contacto ficticio',company:'Nueva empresa ficticia',email:'ficticio@example.test'}));const afterMove=await ok(await call(seller,'leads'));assert.equal(afterMove.find((x:any)=>x.id===lead.id).contactId,null);const oldActivity=await db.activity.findUnique({where:{orgId_id:{orgId:org,id:contactActivity.id}}});assert.equal(oldActivity?.contactId,null);assert.equal(oldActivity?.companyId,deal.companyId);
 console.log('PASS: lead conversion concurrency, scoped contacts, catalog, decimal quote/PDF, acceptance, automation, recurrence, goals and roles.');
}
main().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>db.$disconnect());
