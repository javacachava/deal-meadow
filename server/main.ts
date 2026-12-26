import "dotenv/config";
import 'reflect-metadata';
import { All, Controller, Module, Req, Res, HttpException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PrismaClient, Prisma, Stage } from '@prisma/client';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z, ZodError } from 'zod';
import { parse } from 'csv-parse/sync';
import PDFDocument from 'pdfkit';
import { applyDealAutomations, handleIntegral, lockDeal, nextQuoteNumber, quoteAmounts, validateOwner } from './integral';

const db = new PrismaClient();
const issuer = process.env.AUTH_KEYCLOAK_ISSUER || 'http://127.0.0.1:8181/realms/deal-meadow';
const jwks = createRemoteJWKSet(new URL(`${issuer}/protocol/openid-connect/certs`));
const text = z.string().trim().min(1).max(160);
const amount = z.coerce.number().finite().min(0).max(100000000).multipleOf(0.01);
const dealSchema = z.object({name:text,company:text,value:amount,stage:z.nativeEnum(Stage).default('New'),probability:z.number().int().min(0).max(100).nullable().optional(),expectedClose:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),ownerSubject:z.string().trim().max(160).nullable().optional(),lossReason:z.string().trim().max(160).nullable().optional()});
const contactSchema = z.object({name:text,company:text,email:z.string().trim().email().max(160),phone:z.string().trim().max(60).nullable().optional(),jobTitle:z.string().trim().max(160).nullable().optional(),location:z.string().trim().max(160).nullable().optional()});
const taskSchema = z.object({title:text,due:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),done:z.boolean().default(false),kind:z.enum(['FollowUp','Call','Meeting']).optional(),priority:z.enum(['Low','Normal','High']).optional(),recurrence:z.enum(['None','Daily','Weekly','Monthly']).optional(),ownerSubject:z.string().trim().max(160).nullable().optional(),dealId:z.string().uuid().nullable().optional()});
const percent=z.coerce.number().finite().min(0).max(100).multipleOf(0.01);
const quoteSchema = z.object({title:text,company:text,dealId:z.string().uuid().nullable().optional(),validUntil:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),terms:z.string().trim().max(2000).nullable().optional(),discountPercent:percent.optional(),taxPercent:percent.optional(),lines:z.array(z.object({description:text,quantity:amount.refine(v=>v>0),unitPrice:amount})).min(1).max(100)});
function parseDate(value?:string|null){if(!value)return null;const date=new Date(`${value}T00:00:00.000Z`);if(Number.isNaN(date.getTime())||date.toISOString().slice(0,10)!==value)fail(400,'Invalid date');return date;}
function nextDue(due:Date,recurrence:string){const date=new Date(due);if(recurrence==='Daily')date.setUTCDate(date.getUTCDate()+1);if(recurrence==='Weekly')date.setUTCDate(date.getUTCDate()+7);if(recurrence==='Monthly'){const day=date.getUTCDate();date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+1);const last=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();date.setUTCDate(Math.min(day,last));}return date;}
function fail(status:number,message:string):never {throw new HttpException(message,status)}
async function company(tx:any,orgId:string,name:string) { return tx.company.upsert({where:{orgId_name:{orgId,name}},create:{orgId,name},update:{}}); }
@Controller()
class ApiController {
 @All('*path') async handle(@Req() req:any,@Res() res:any) {
  try {
   const auth = req.headers.authorization || '';
   if (!auth.startsWith('Bearer ')) fail(401,'Authentication required');
   let subject:string;
   try { const verified = await jwtVerify(auth.slice(7),jwks,{issuer,audience:'deal-meadow'}); subject=verified.payload.sub || ''; if(!subject) throw Error(); } catch { return fail(401,'Invalid or expired token'); }
   const path=req.path.split('/').filter(Boolean), method=req.method;
   if(path[0]==='organizations' && method==='GET') return res.json(await db.membership.findMany({where:{subject},select:{role:true,organization:{select:{id:true,name:true}}}}));
   if(path[0]==='organizations' && method==='POST') {const data=z.object({name:text}).parse(req.body);const org=await db.organization.create({data:{name:data.name,memberships:{create:{subject,role:'admin'}}}});return res.status(201).json(org);}
   const orgId=String(req.headers['x-org-id'] || '');
   if (!z.string().uuid().safeParse(orgId).success) fail(400,'Organization required');
   const membership=await db.membership.findUnique({where:{orgId_subject:{orgId,subject}}});
   if(!membership) fail(403,'Organization access denied');
   if(!['GET','HEAD'].includes(method) && membership.role==='viewer') fail(403,'Read-only role');
   const collection=path[0], id=path[1];
   const parseId=()=> {if(!z.string().uuid().safeParse(id).success) fail(404,'Not found'); return id;};
   const audit=async(tx:any,action:string,entityId?:string)=>tx.auditEvent.create({data:{orgId,subject,action,entityId}});
   const integral=await handleIntegral({db,orgId,subject,role:membership.role,path,method,body:req.body});if(integral){if(integral.status===204)return res.status(204).send();return res.status(integral.status||200).json(integral.data);}
   if(collection==='me' && method==='GET') return res.json({subject,role:membership.role,orgId});
   if(collection==='companies' && method==='GET') return res.json(await db.company.findMany({where:{orgId},orderBy:{name:'asc'}}));
   if(collection==='companies' && method==='POST') {const data=z.object({name:text,website:z.string().trim().max(200).nullable().optional(),location:z.string().trim().max(160).nullable().optional()}).parse(req.body);const result=await db.$transaction(async tx=>{const item=await tx.company.upsert({where:{orgId_name:{orgId,name:data.name}},create:{orgId,...data},update:{}});await audit(tx,'company.create',item.id);return item});return res.status(201).json(result);}
   if(collection==='companies' && method==='PUT'){parseId();const data=z.object({name:text,website:z.string().trim().max(200).nullable().optional(),location:z.string().trim().max(160).nullable().optional()}).parse(req.body);const item=await db.$transaction(async tx=>{if(!await tx.company.findUnique({where:{orgId_id:{orgId,id}}}))fail(404,'Not found');const changed=await tx.company.update({where:{orgId_id:{orgId,id}},data});await audit(tx,'company.update',id);return changed});return res.json(item);}
   if(collection==='users' && method==='POST') {if(membership.role!=='admin') fail(403,'Administrator required');const data=z.object({subject:text,role:z.enum(['admin','seller','viewer'])}).parse(req.body);const result=await db.$transaction(async tx=>{const item=await tx.membership.upsert({where:{orgId_subject:{orgId,subject:data.subject}},create:{orgId,...data},update:{role:data.role}});await audit(tx,'membership.upsert',data.subject);return item});return res.json(result);}
   if(collection==='users' && method==='GET') {if(membership.role!=='admin') fail(403,'Administrator required'); return res.json(await db.membership.findMany({where:{orgId}}));}
   if(collection==='activity' && method==='GET') return res.json(await db.activity.findMany({where:{orgId},orderBy:{createdAt:'desc'},take:200}));
   if(collection==='activity' && method==='POST') {const data=z.object({text,dealId:z.string().uuid().nullable().optional(),companyId:z.string().uuid().nullable().optional(),contactId:z.string().uuid().nullable().optional(),kind:z.enum(['Note','Call','Meeting','EmailDraft']).default('Note')}).parse(req.body);const item=await db.$transaction(async tx=>{const deal=data.dealId?await tx.deal.findUnique({where:{orgId_id:{orgId,id:data.dealId}}}):null;const companyRecord=data.companyId?await tx.company.findUnique({where:{orgId_id:{orgId,id:data.companyId}}}):null;const contact=data.contactId?await tx.contact.findUnique({where:{orgId_id:{orgId,id:data.contactId}}}):null;if(data.dealId&&!deal)fail(404,'Deal not found');if(data.companyId&&!companyRecord)fail(404,'Company not found');if(data.contactId&&!contact)fail(404,'Contact not found');const linkedCompany=companyRecord?.id||deal?.companyId||contact?.companyId;if((deal&&linkedCompany!==deal.companyId)||(contact&&linkedCompany!==contact.companyId))fail(400,'Company does not match record');const item=await tx.activity.create({data:{orgId,...data,companyId:linkedCompany||null}});await audit(tx,'activity.create',item.id);return item});return res.status(201).json(item);}
   if(collection==='metrics' && method==='GET') {
    const date=z.string().datetime({offset:true}); const from=req.query.from?date.parse(req.query.from):undefined, to=req.query.to?date.parse(req.query.to):undefined;
    if(from&&to&&from>to) fail(400,'Invalid period');
    const owner=req.query.owner?text.parse(req.query.owner):undefined;
    const deals=await db.deal.findMany({where:{orgId,...(owner?{ownerSubject:owner}:{}),...(from||to?{createdAt:{...(from?{gte:new Date(from)}:{}),...(to?{lte:new Date(to)}:{})}}:{})}});
    const open=deals.filter(d=>!['Won','Lost'].includes(d.stage)), won=deals.filter(d=>d.stage==='Won'), lost=deals.filter(d=>d.stage==='Lost');
    const sum=(items:typeof deals)=>items.reduce((s,d)=>s.plus(d.value),new Prisma.Decimal(0)).toFixed(2);
    const weighted=open.filter(d=>d.probability!==null);const forecast=weighted.reduce((acc,d)=>acc.plus(d.value.mul(d.probability!).div(100)),new Prisma.Decimal(0));const wonTotal=won.reduce((acc,d)=>acc.plus(d.value),new Prisma.Decimal(0));
    return res.json({openValue:sum(open),wonValue:sum(won),lostValue:sum(lost),openCount:open.length,won:won.length,lost:lost.length,total:deals.length,averageWon:won.length?wonTotal.div(won.length).toFixed(2):null,forecast:weighted.length?forecast.toFixed(2):null,forecastCoverage:weighted.length,conversion:won.length+lost.length?won.length/(won.length+lost.length):null,currency:'USD',periodBasis:'createdAt'});
   }
   if(collection==='contacts' && id==='import' && method==='POST') {
    const raw=z.object({csv:z.string().max(200000)}).parse(req.body).csv;
    let rows:any[]; try {rows=parse(raw,{columns:true,skip_empty_lines:true,trim:true,bom:true});}catch{return fail(400,'Invalid CSV')}
    if(!rows.length||rows.length>1000) fail(400,'CSV must contain 1–1000 rows');
    const valid=rows.map(row=>contactSchema.parse(row));
    const result=await db.$transaction(async tx=>{for(const row of valid){const c=await company(tx,orgId,row.company);await tx.contact.create({data:{orgId,companyId:c.id,name:row.name,email:row.email}})} await audit(tx,'contact.import'); return valid.length});
    return res.status(201).json({imported:result});
   }
   if(['deals','contacts','tasks','quotes'].includes(collection)) {
    const model:any=({deals:db.deal,contacts:db.contact,tasks:db.task,quotes:db.quote} as any)[collection];
    const include:any=collection==='deals'?{company:true,activities:{orderBy:{createdAt:'desc'},take:1,select:{createdAt:true}}}:collection==='contacts'?{company:true}:collection==='quotes'?{company:true,lines:true}:undefined;
    if(method==='GET'&&!id){const items=await model.findMany({where:{orgId},...(include?{include}:{})});return res.json(items)}
    if(method==='GET'&&id){const item=await model.findUnique({where:{orgId_id:{orgId,id:parseId()}},...(include?{include}:{})});if(!item) fail(404,'Not found');
      if(collection==='quotes'&&path[2]==='pdf') {const spanish=req.query.lang==='es';const doc=new PDFDocument({margin:50});res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',`attachment; filename="quote-${id}.pdf"`);doc.pipe(res);doc.fontSize(20).text(spanish?'Deal Meadow · Cotización':'Deal Meadow · Quote');doc.moveDown().fontSize(12).text(item.title).text(`${spanish?'Empresa':'Company'}: ${item.company.name}`).text(`${spanish?'Moneda':'Currency'}: ${item.currency}`);if(item.quoteNumber)doc.text(`${spanish?'Número':'Number'}: ${item.quoteNumber}`);if(item.validUntil)doc.text(`${spanish?'Válida hasta':'Valid until'}: ${item.validUntil.toISOString().slice(0,10)}`);doc.moveDown();for(const line of item.lines){const subtotal=line.quantity.mul(line.unitPrice).toDecimalPlaces(2,Prisma.Decimal.ROUND_HALF_UP);doc.text(`${line.description} · ${line.quantity} × ${line.unitPrice.toFixed(2)} = ${subtotal.toFixed(2)}`)}const totals=quoteAmounts(item.lines,item.discountPercent,item.taxPercent);if(!item.discountPercent.isZero()||!item.taxPercent.isZero()){doc.moveDown().text(`Subtotal: ${item.currency} ${totals.subtotal.toFixed(2)}`).text(`${spanish?'Descuento':'Discount'} (${item.discountPercent}%): -${totals.discount.toFixed(2)}`).text(`${spanish?'Impuesto':'Tax'} (${item.taxPercent}%): ${totals.tax.toFixed(2)}`)}doc.moveDown().fontSize(15).text(`Total: ${item.currency} ${totals.total.toFixed(2)}`);if(item.terms)doc.moveDown().fontSize(10).text(`${spanish?'Condiciones':'Terms'}: ${item.terms}`);doc.end();return;}
      return res.json(item);
    }
    if(method==='POST'||method==='PUT'||(method==='PATCH'&&collection==='deals'&&path[2]==='stage')) {
      if(method!=='POST'){parseId();if(!await model.findUnique({where:{orgId_id:{orgId,id}}})) fail(404,'Not found');}
      let data:any;
      if(collection==='deals'&&path[2]==='stage') data=z.object({stage:z.nativeEnum(Stage)}).parse(req.body);
      else data=({deals:dealSchema,contacts:contactSchema,tasks:taskSchema,quotes:quoteSchema} as any)[collection].parse(req.body);
      const result=await db.$transaction(async tx=>{
        let payload:any={...data};let beforeDeal:any=null,beforeTask:any=null;
        if(collection==='deals'&&method!=='POST'){beforeDeal=await lockDeal(tx,orgId,id);if(!beforeDeal)fail(404,'Not found');}
        if(collection==='tasks'&&method!=='POST'){await tx.$queryRaw`SELECT "id" FROM "Task" WHERE "orgId"=${orgId}::uuid AND "id"=${id}::uuid FOR UPDATE`;beforeTask=await tx.task.findUnique({where:{orgId_id:{orgId,id}}});if(!beforeTask)fail(404,'Not found');}
        if(collection==='quotes'&&method==='POST'&&data.dealId&&!await lockDeal(tx,orgId,data.dealId))fail(404,'Deal not found');
        if(collection==='quotes'&&method!=='POST'){const peek=await tx.quote.findUnique({where:{orgId_id:{orgId,id}}});if(!peek)fail(404,'Not found');const related=[...new Set([peek.dealId,data.dealId].filter((v):v is string=>Boolean(v)))].sort();for(const dealId of related)if(!await lockDeal(tx,orgId,dealId))fail(404,'Deal not found');await tx.$queryRaw`SELECT "id" FROM "Quote" WHERE "orgId"=${orgId}::uuid AND "id"=${id}::uuid FOR UPDATE`;const current=await tx.quote.findUnique({where:{orgId_id:{orgId,id}}});if(!current)fail(404,'Not found');if(current.dealId!==peek.dealId)fail(409,'Record is in use; please retry');if(current.status!=='Draft')fail(409,'Only draft quotes can be edited');}
        if(data.ownerSubject)await validateOwner(tx,orgId,data.ownerSubject);
        if(data.company){const c=await company(tx,orgId,data.company);payload.companyId=c.id;delete payload.company;
          if(collection==='deals'&&beforeDeal&&beforeDeal.companyId!==c.id){const [quotes,leads]=await Promise.all([tx.quote.count({where:{orgId,dealId:id}}),tx.lead.count({where:{orgId,convertedDealId:id}})]);if(quotes||leads)fail(409,'Opportunity has linked records');}
          if(collection==='contacts'&&method!=='POST'){const oldContact=await tx.contact.findUnique({where:{orgId_id:{orgId,id}}});if(!oldContact)fail(404,'Not found');if(oldContact.companyId!==c.id){await tx.lead.updateMany({where:{orgId,contactId:id},data:{contactId:null}});await tx.activity.updateMany({where:{orgId,contactId:id},data:{contactId:null}});}}
        }
        if(collection==='tasks'){payload.due=parseDate(data.due);if(data.dealId&&!await tx.deal.findUnique({where:{orgId_id:{orgId,id:data.dealId}}}))fail(404,'Deal not found');}
        if(collection==='deals'){if(data.expectedClose!==undefined)payload.expectedClose=parseDate(data.expectedClose);if(payload.stage&&(!beforeDeal||beforeDeal.stage!==payload.stage))payload.closedAt=['Won','Lost'].includes(payload.stage)?new Date():null;}
        if(collection==='quotes') {if(data.dealId){const deal=await lockDeal(tx,orgId,data.dealId);if(!deal)fail(404,'Deal not found');if(deal.companyId!==payload.companyId)fail(400,'Company does not match opportunity');}if(data.validUntil!==undefined)payload.validUntil=parseDate(data.validUntil);delete payload.lines;if(method!=='POST')await tx.quoteLine.deleteMany({where:{orgId,quoteId:id}});else payload.quoteNumber=await nextQuoteNumber(tx,orgId);}
        const m:any=(tx as any)[collection.slice(0,-1)];
        const item=method==='POST'?await m.create({data:{...payload,orgId},...(include?{include}:{})}):await m.update({where:{orgId_id:{orgId,id}},data:payload,...(include?{include}:{})});
        if(collection==='quotes') {await tx.quoteLine.createMany({data:data.lines.map((line:any)=>({...line,orgId,quoteId:item.id}))});item.lines=await tx.quoteLine.findMany({where:{orgId,quoteId:item.id}});}
        await audit(tx,`${collection}.${method.toLowerCase()}`,item.id);
        if(collection==='deals'&&(!beforeDeal||beforeDeal.stage!==item.stage)){await tx.activity.create({data:{orgId,dealId:item.id,companyId:item.companyId,text:`${item.name}: ${item.stage}`,kind:'StageChange'}});await applyDealAutomations(tx,orgId,item,subject);}
        if(collection==='tasks'&&beforeTask&&!beforeTask.done&&item.done&&!beforeTask.recurrenceSpawned&&item.recurrence!=='None'&&item.due){await tx.task.create({data:{orgId,title:item.title,due:nextDue(item.due,item.recurrence),done:false,kind:item.kind,priority:item.priority,recurrence:item.recurrence,ownerSubject:item.ownerSubject,dealId:item.dealId}});await tx.task.update({where:{orgId_id:{orgId,id:item.id}},data:{recurrenceSpawned:true}});}
        return item;
      });return res.status(method==='POST'?201:200).json(result);
    }
    if(method==='DELETE'){
      parseId();
      if(!await model.findUnique({where:{orgId_id:{orgId,id}}})) fail(404,'Not found');
      try {
        await db.$transaction(async tx=>{
          // Keep notes and quotes when removing their opportunity; scope every update to the workspace.
          if(collection==='deals') {
            if(!await lockDeal(tx,orgId,id))fail(404,'Not found');
            await tx.activity.updateMany({where:{orgId,dealId:id},data:{dealId:null}});
            await tx.quote.updateMany({where:{orgId,dealId:id},data:{dealId:null}});
            await tx.task.updateMany({where:{orgId,dealId:id},data:{dealId:null}});
            await tx.lead.updateMany({where:{orgId,convertedDealId:id},data:{convertedDealId:null}});
          }
          if(collection==='contacts'){await tx.activity.updateMany({where:{orgId,contactId:id},data:{contactId:null}});await tx.lead.updateMany({where:{orgId,contactId:id},data:{contactId:null}});}
          await (tx as any)[collection.slice(0,-1)].delete({where:{orgId_id:{orgId,id}}});
          await audit(tx,`${collection}.delete`,id);
        });
      } catch(error) {
        // Concurrent relation changes must not be reported as an internal server error.
        if(error instanceof Prisma.PrismaClientKnownRequestError && error.code==='P2003') fail(409,'Record is in use; please retry');
        if(error instanceof Prisma.PrismaClientKnownRequestError && error.code==='P2025') fail(404,'Not found');
        throw error;
      }
      return res.status(204).send();
    }
   }
   fail(404,'Not found');
  } catch(e:any) { if(e instanceof ZodError)return res.status(400).json({error:'Invalid data',details:e.flatten()}); if(e instanceof HttpException)return res.status(e.getStatus()).json({error:e.message});if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==='P2002')return res.status(409).json({error:'Record already exists'});if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==='P2003')return res.status(409).json({error:'Record is in use; please retry'});console.error(e);return res.status(500).json({error:'Server error'}); }
 }
}
@Module({controllers:[ApiController]}) class AppModule {}
async function bootstrap(){const port=Number(process.env.DEAL_API_PORT || 3101);if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid local API port');const app=await NestFactory.create(AppModule);await app.listen(port,'127.0.0.1');} bootstrap();
