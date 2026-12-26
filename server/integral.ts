import { HttpException } from '@nestjs/common';
import { Prisma, PrismaClient, Stage } from '@prisma/client';
import { z } from 'zod';

const text=z.string().trim().min(1).max(160);
const optionalText=z.string().trim().max(160).nullable().optional().transform(v=>v||null);
const money=z.coerce.number().finite().min(0).max(100000000).multipleOf(0.01);
const leadInput=z.object({name:text,company:text,contactName:optionalText,email:z.union([z.string().trim().email().max(160),z.literal(''),z.null()]).optional().transform(v=>v||null),source:optionalText,status:z.enum(['New','Qualified','Nurturing','Disqualified']).default('New'),value:money.default(0),ownerSubject:optionalText,lastContactAt:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional()});
const productInput=z.object({name:text,kind:z.enum(['Product','Service']).default('Service'),price:money,recurrence:z.enum(['Once','Monthly']).default('Once'),active:z.boolean().default(true)});
const automationInput=z.object({name:text,triggerStage:z.nativeEnum(Stage),taskTitle:text,dueDays:z.coerce.number().int().min(0).max(365),enabled:z.boolean().default(true)});
const goalInput=z.object({month:z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),target:money});
const uuid=z.string().uuid();
function fail(status:number,message:string):never{throw new HttpException(message,status)}
const nullableDate=(date?:string|null)=>{if(!date)return null;const d=new Date(`${date}T00:00:00.000Z`);if(Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==date)fail(400,'Invalid date');return d;};
const leadScore=(lead:{email?:string|null,source?:string|null,status:string,value:number})=>Math.min(100,(lead.email?20:0)+(lead.source?15:0)+(lead.value>0?25:0)+(lead.status==='Qualified'?40:0));
const audit=(tx:Prisma.TransactionClient,orgId:string,subject:string,action:string,entityId?:string)=>tx.auditEvent.create({data:{orgId,subject,action,entityId}});
export async function validateOwner(tx:Prisma.TransactionClient,orgId:string,owner:string|null|undefined){if(owner&&!await tx.membership.findUnique({where:{orgId_subject:{orgId,subject:owner}}}))fail(400,'Owner is not a workspace member');}
async function ensureCompany(tx:Prisma.TransactionClient,orgId:string,name:string){return tx.company.upsert({where:{orgId_name:{orgId,name}},create:{orgId,name},update:{}});}

// A transaction calls this only after an actual stage transition; tasks and execution records commit together.
export async function applyDealAutomations(tx:Prisma.TransactionClient,orgId:string,deal:{id:string;name:string;stage:Stage},subject:string){
 const rules=await tx.automationRule.findMany({where:{orgId,enabled:true,triggerStage:deal.stage},orderBy:{id:'asc'}});
 for(const rule of rules){const due=new Date();due.setUTCHours(0,0,0,0);due.setUTCDate(due.getUTCDate()+rule.dueDays);const task=await tx.task.create({data:{orgId,dealId:deal.id,title:rule.taskTitle,due,kind:'FollowUp',priority:'Normal'}});await tx.automationRun.create({data:{orgId,ruleId:rule.id,dealId:deal.id,taskId:task.id,stage:deal.stage}});await audit(tx,orgId,subject,'automation.run',rule.id);}
}
export async function lockDeal(tx:Prisma.TransactionClient,orgId:string,id:string){await tx.$queryRaw`SELECT "id" FROM "Deal" WHERE "orgId"=${orgId}::uuid AND "id"=${id}::uuid FOR UPDATE`;return tx.deal.findUnique({where:{orgId_id:{orgId,id}}});}
export async function nextQuoteNumber(tx:Prisma.TransactionClient,orgId:string){const org=await tx.organization.update({where:{id:orgId},data:{quoteCounter:{increment:1}},select:{quoteCounter:true}});return org.quoteCounter;}
export function quoteAmounts(lines:{quantity:Prisma.Decimal;unitPrice:Prisma.Decimal}[],discountPercent:Prisma.Decimal,taxPercent:Prisma.Decimal){const subtotal=lines.reduce((sum,line)=>sum.plus(line.quantity.mul(line.unitPrice).toDecimalPlaces(2,Prisma.Decimal.ROUND_HALF_UP)),new Prisma.Decimal(0));const discount=subtotal.mul(discountPercent).div(100).toDecimalPlaces(2,Prisma.Decimal.ROUND_HALF_UP);const taxable=subtotal.minus(discount);const tax=taxable.mul(taxPercent).div(100).toDecimalPlaces(2,Prisma.Decimal.ROUND_HALF_UP);return {subtotal,discount,tax,total:taxable.plus(tax)};}

type Ctx={db:PrismaClient;orgId:string;subject:string;role:string;path:string[];method:string;body:unknown};
type Answer={status?:number;data?:unknown};
export async function handleIntegral({db,orgId,subject,role,path,method,body}:Ctx):Promise<Answer|null>{
 const [collection,id,action]=path;
 const parseId=()=>{if(!uuid.safeParse(id).success)fail(404,'Not found');return id;};
 const admin=()=>{if(role!=='admin')fail(403,'Administrator required');};
 if(collection==='team'&&method==='GET')return {data:await db.membership.findMany({where:{orgId},select:{subject:true,role:true},orderBy:{subject:'asc'}})};
 if(collection==='audit'&&method==='GET'){admin();return {data:await db.auditEvent.findMany({where:{orgId},orderBy:{createdAt:'desc'},take:100})};}
 if(collection==='contacts'&&id==='merge'&&method==='POST'){
  const data=z.object({primaryId:uuid,duplicateId:uuid}).parse(body);if(data.primaryId===data.duplicateId)fail(400,'Select two contacts');
  const item=await db.$transaction(async tx=>{const ids=[data.primaryId,data.duplicateId].sort();for(const contactId of ids)await tx.$queryRaw`SELECT "id" FROM "Contact" WHERE "orgId"=${orgId}::uuid AND "id"=${contactId}::uuid FOR UPDATE`;const first=await tx.contact.findUnique({where:{orgId_id:{orgId,id:data.primaryId}}});const second=await tx.contact.findUnique({where:{orgId_id:{orgId,id:data.duplicateId}}});if(!first||!second)fail(404,'Not found');if(first.companyId!==second.companyId||first.email.toLowerCase()!==second.email.toLowerCase())fail(400,'Contacts must share company and email');for(const field of ['phone','jobTitle','location'] as const)if(first[field]&&second[field]&&first[field]!.trim()!==second[field]!.trim())fail(409,'Conflicting contact fields');await tx.contact.update({where:{orgId_id:{orgId,id:first.id}},data:{phone:first.phone||second.phone,jobTitle:first.jobTitle||second.jobTitle,location:first.location||second.location}});await tx.activity.updateMany({where:{orgId,contactId:second.id},data:{contactId:first.id}});await tx.lead.updateMany({where:{orgId,contactId:second.id},data:{contactId:first.id}});await tx.contact.delete({where:{orgId_id:{orgId,id:second.id}}});await audit(tx,orgId,subject,'contacts.merge',first.id);return first});return {data:item};
 }
 if(collection==='leads'){
  if(method==='GET'&&!id)return {data:await db.lead.findMany({where:{orgId},include:{company:true,contact:true},orderBy:{createdAt:'desc'}})};
  if(method==='POST'&&id&&action==='convert'){
   parseId();const result=await db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT "id" FROM "Lead" WHERE "orgId"=${orgId}::uuid AND "id"=${id}::uuid FOR UPDATE`;
    const lead=await tx.lead.findUnique({where:{orgId_id:{orgId,id}},include:{company:true}});if(!lead)fail(404,'Not found');if(lead.status==='Converted'||lead.convertedDealId)fail(409,'Lead already converted');if(lead.status==='Disqualified')fail(409,'Disqualified lead cannot be converted');
    let contactId=lead.contactId;if(!contactId&&lead.contactName&&lead.email){const existing=await tx.contact.findFirst({where:{orgId,companyId:lead.companyId,email:{equals:lead.email,mode:'insensitive'}}});const contact=existing||await tx.contact.create({data:{orgId,companyId:lead.companyId,name:lead.contactName,email:lead.email}});contactId=contact.id;}
    const deal=await tx.deal.create({data:{orgId,companyId:lead.companyId,name:lead.name,value:lead.value,stage:'New',ownerSubject:lead.ownerSubject},include:{company:true}});
    await tx.lead.update({where:{orgId_id:{orgId,id}},data:{status:'Converted',convertedDealId:deal.id,contactId}});
    await tx.activity.create({data:{orgId,dealId:deal.id,companyId:lead.companyId,contactId,text:`${lead.name}: New`,kind:'LeadConverted'}});await applyDealAutomations(tx,orgId,deal,subject);await audit(tx,orgId,subject,'lead.convert',id);return deal;
   });return {status:201,data:result};
  }
  if((method==='POST'&&!id)||(method==='PUT'&&id&&!action)){
   if(method==='PUT')parseId();const data=leadInput.parse(body);
   const result=await db.$transaction(async tx=>{await validateOwner(tx,orgId,data.ownerSubject);const company=await ensureCompany(tx,orgId,data.company);const previous=method==='PUT'?await tx.lead.findUnique({where:{orgId_id:{orgId,id}}}):null;if(method==='PUT'&&!previous)fail(404,'Not found');if(previous?.status==='Converted')fail(409,'Converted lead cannot be edited');const payload={name:data.name,companyId:company.id,contactName:data.contactName,email:data.email,source:data.source,status:data.status,value:data.value,ownerSubject:data.ownerSubject,lastContactAt:nullableDate(data.lastContactAt),score:leadScore(data)};const item=method==='POST'?await tx.lead.create({data:{...payload,orgId},include:{company:true,contact:true}}):await tx.lead.update({where:{orgId_id:{orgId,id}},data:payload,include:{company:true,contact:true}});await audit(tx,orgId,subject,`lead.${method.toLowerCase()}`,item.id);return item});return {status:method==='POST'?201:200,data:result};
  }
  if(method==='DELETE'){parseId();await db.$transaction(async tx=>{const existing=await tx.lead.findUnique({where:{orgId_id:{orgId,id}}});if(!existing)fail(404,'Not found');if(existing.status==='Converted')fail(409,'Converted lead cannot be deleted');await tx.lead.delete({where:{orgId_id:{orgId,id}}});await audit(tx,orgId,subject,'lead.delete',id)});return {status:204};}
 }
 if(collection==='products'){
  if(method==='GET'&&!id)return {data:await db.product.findMany({where:{orgId},orderBy:{name:'asc'}})};
  if((method==='POST'&&!id)||(method==='PUT'&&id&&!action)){if(method==='PUT')parseId();const data=productInput.parse(body);const item=await db.$transaction(async tx=>{if(method==='PUT'&&!await tx.product.findUnique({where:{orgId_id:{orgId,id}}}))fail(404,'Not found');const p=method==='POST'?await tx.product.create({data:{...data,orgId}}):await tx.product.update({where:{orgId_id:{orgId,id}},data});await audit(tx,orgId,subject,`product.${method.toLowerCase()}`,p.id);return p});return {status:method==='POST'?201:200,data:item};}
  if(method==='DELETE'){parseId();await db.$transaction(async tx=>{if(!await tx.product.findUnique({where:{orgId_id:{orgId,id}}}))fail(404,'Not found');await tx.product.delete({where:{orgId_id:{orgId,id}}});await audit(tx,orgId,subject,'product.delete',id)});return {status:204};}
 }
 if(collection==='automations'){
  if(method==='GET'&&!id)return {data:await db.automationRule.findMany({where:{orgId},include:{_count:{select:{runs:true}}},orderBy:{name:'asc'}})};
  if(method==='GET'&&id==='runs')return {data:await db.automationRun.findMany({where:{orgId},include:{rule:true},orderBy:{createdAt:'desc'},take:50})};
  if((method==='POST'&&!id)||(method==='PUT'&&id&&!action)){admin();if(method==='PUT')parseId();const data=automationInput.parse(body);const item=await db.$transaction(async tx=>{if(method==='PUT'&&!await tx.automationRule.findUnique({where:{orgId_id:{orgId,id}}}))fail(404,'Not found');const rule=method==='POST'?await tx.automationRule.create({data:{...data,orgId}}):await tx.automationRule.update({where:{orgId_id:{orgId,id}},data});await audit(tx,orgId,subject,`automation.${method.toLowerCase()}`,rule.id);return rule});return {status:method==='POST'?201:200,data:item};}
 }
 if(collection==='goals'){
  if(method==='GET')return {data:await db.salesGoal.findMany({where:{orgId},orderBy:{month:'desc'}})};
  if(method==='POST'){admin();const data=goalInput.parse(body);const item=await db.$transaction(async tx=>{const goal=await tx.salesGoal.upsert({where:{orgId_month:{orgId,month:data.month}},create:{orgId,...data},update:{target:data.target}});await audit(tx,orgId,subject,'goal.upsert',goal.id);return goal});return {data:item};}
 }
 if(collection==='quotes'&&method==='POST'&&id&&action==='accept'){
  parseId();const result=await db.$transaction(async tx=>{
   const preview=await tx.quote.findUnique({where:{orgId_id:{orgId,id}}});if(!preview)fail(404,'Not found');const before=preview.dealId?await lockDeal(tx,orgId,preview.dealId):null;if(preview.dealId&&!before)fail(404,'Deal not found');
   await tx.$queryRaw`SELECT "id" FROM "Quote" WHERE "orgId"=${orgId}::uuid AND "id"=${id}::uuid FOR UPDATE`;
   const quote=await tx.quote.findUnique({where:{orgId_id:{orgId,id}},include:{lines:true}});if(!quote)fail(404,'Not found');if(quote.dealId!==preview.dealId)fail(409,'Record is in use; please retry');if(quote.status==='Accepted')return quote;if(quote.status==='Rejected')fail(409,'Rejected quote cannot be accepted');const total=quoteAmounts(quote.lines,quote.discountPercent,quote.taxPercent).total;if(quote.dealId&&total.gt(100000000))fail(400,'Quote total exceeds opportunity limit');
   const updated=await tx.quote.update({where:{orgId_id:{orgId,id}},data:{status:'Accepted'}});
   if(quote.dealId){if(!before)fail(404,'Deal not found');if(before.companyId!==quote.companyId)fail(409,'Company does not match opportunity');const deal=await tx.deal.update({where:{orgId_id:{orgId,id:quote.dealId}},data:{stage:'Won',value:total,closedAt:before.stage==='Won'?before.closedAt:new Date()}});await tx.activity.create({data:{orgId,dealId:deal.id,companyId:quote.companyId,text:`${deal.name}: Won`,kind:'QuoteAccepted'}});if(before.stage!=='Won')await applyDealAutomations(tx,orgId,deal,subject);}
   await audit(tx,orgId,subject,'quote.accept',id);return updated;
  });return {data:result};
 }
 if(collection==='quotes'&&method==='POST'&&id&&action==='reject'){
  parseId();const result=await db.$transaction(async tx=>{await tx.$queryRaw`SELECT "id" FROM "Quote" WHERE "orgId"=${orgId}::uuid AND "id"=${id}::uuid FOR UPDATE`;const quote=await tx.quote.findUnique({where:{orgId_id:{orgId,id}}});if(!quote)fail(404,'Not found');if(quote.status==='Accepted')fail(409,'Accepted quote cannot be rejected');const item=await tx.quote.update({where:{orgId_id:{orgId,id}},data:{status:'Rejected'}});await audit(tx,orgId,subject,'quote.reject',id);return item});return {data:result};
 }
 if(collection==='quotes'&&method==='POST'&&id&&action==='duplicate'){
  parseId();const result=await db.$transaction(async tx=>{const quote=await tx.quote.findUnique({where:{orgId_id:{orgId,id}},include:{lines:true}});if(!quote)fail(404,'Not found');const item=await tx.quote.create({data:{orgId,companyId:quote.companyId,dealId:quote.dealId,title:quote.title,quoteNumber:await nextQuoteNumber(tx,orgId),terms:quote.terms,discountPercent:quote.discountPercent,taxPercent:quote.taxPercent,validUntil:quote.validUntil}});await tx.quoteLine.createMany({data:quote.lines.map(line=>({orgId,quoteId:item.id,description:line.description,quantity:line.quantity,unitPrice:line.unitPrice}))});await audit(tx,orgId,subject,'quote.duplicate',item.id);return item});return {status:201,data:result};
 }
 return null;
}
