import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
const db=new PrismaClient();
async function main(){
 const first='11111111-1111-4111-8111-111111111111',second='22222222-2222-4222-8222-222222222222';
 await db.organization.upsert({where:{id:first},update:{},create:{id:first,name:'Meadow workspace'}});
 await db.organization.upsert({where:{id:second},update:{},create:{id:second,name:'Second workspace'}});
 for(const [orgId,subject,role] of [[first,'demo-admin','admin'],[first,'demo-seller','seller'],[first,'demo-viewer','viewer'],[second,'demo-other','admin']] as const) await db.membership.upsert({where:{orgId_subject:{orgId,subject}},create:{orgId,subject,role},update:{role}});
 if(!await db.company.count({where:{orgId:first}})){
  const company=await db.company.create({data:{orgId:first,name:'Estudio Norte'}});
  await db.contact.create({data:{orgId:first,companyId:company.id,name:'Andrea Vega',email:'andrea@example.com'}});
  await db.deal.create({data:{orgId:first,companyId:company.id,name:'Renovación del espacio',value:'4800.00',stage:'New'}});
  await db.task.create({data:{orgId:first,title:'Preparar seguimiento',due:new Date('2026-12-15T00:00:00Z')}});
 }
}
main().finally(()=>db.$disconnect());
