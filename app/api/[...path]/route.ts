import { auth } from '../../../auth';
import { NextRequest } from 'next/server';
const allowed=new Set(['organizations','me','companies','contacts','deals','tasks','quotes','metrics','activity','users','team','audit','leads','products','automations','goals']);
async function proxy(req:NextRequest,{params}:{params:Promise<{path:string[]}>}){
 const {path}=await params;
 if(!allowed.has(path[0])) return new Response('Not found',{status:404});
 if(!['GET','HEAD'].includes(req.method)) {const origin=req.headers.get('origin');if(!origin||origin!==req.nextUrl.origin)return new Response('Invalid origin',{status:403});}
 const token=(req as NextRequest & {auth?:{user?:{accessToken?:string}}}).auth?.user;
 if(!token?.accessToken)return new Response('Session expired. Please sign in again.',{status:401});
 const headers:Record<string,string>={authorization:`Bearer ${token.accessToken}`};
 const contentType=req.headers.get('content-type');if(contentType) headers['content-type']=contentType;
 const api=process.env.API_URL || 'http://127.0.0.1:3101';
 if(path[0]!=='organizations') {const memberships=await fetch(`${api}/organizations`,{headers,cache:'no-store'});if(!memberships.ok)return new Response('Unable to verify workspace',{status:memberships.status});const entries=await memberships.json();if(!entries.length)return new Response('No workspace assigned',{status:403});const requested=req.cookies.get('dm-org')?.value;const chosen=requested?entries.find((entry:{organization:{id:string}})=>entry.organization.id===requested):entries[0];if(!chosen)return new Response('Workspace access denied',{status:403});headers['x-org-id']=chosen.organization.id;}
 try {const response=await fetch(`${api}/${path.map(encodeURIComponent).join('/')}${req.nextUrl.search}`,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?undefined:await req.text(),cache:'no-store'});const out=new Headers();for(const k of ['content-type','content-disposition']){const v=response.headers.get(k);if(v)out.set(k,v)}return new Response(response.body,{status:response.status,headers:out});} catch {return new Response('Server unavailable',{status:503});}
}
const protectedProxy=auth((req,context)=>proxy(req,context as unknown as {params:Promise<{path:string[]}>}));
export const GET=protectedProxy;export const POST=protectedProxy;export const PUT=protectedProxy;export const PATCH=protectedProxy;export const DELETE=protectedProxy;
