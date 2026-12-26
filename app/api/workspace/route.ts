import { NextRequest, NextResponse } from 'next/server';
import { auth } from '../../../auth';
async function memberships(req:NextRequest) {
 const token=(req as NextRequest & {auth?:{user?:{accessToken?:string}}}).auth?.user;
 if(!token?.accessToken) return null;
 const r=await fetch(`${process.env.API_URL||'http://127.0.0.1:3101'}/organizations`,{headers:{authorization:`Bearer ${token.accessToken}`},cache:'no-store'});
 if(!r.ok)return null;return r.json() as Promise<Array<{organization:{id:string,name:string},role:string}>>;
}
async function getWorkspace(req:NextRequest){const all=await memberships(req);if(!all)return new Response('Authentication required',{status:401});const selected=req.cookies.get('dm-org')?.value;return NextResponse.json({selected:all.find(x=>x.organization.id===selected)?.organization.id||all[0]?.organization.id||null});}
/** `Secure` solo cuando el origen público es HTTPS (como las cookies de Auth.js). WebKit descarta las cookies `Secure` sobre http, también en localhost,
    y la edición de producción de `next start` se prueba sobre http en la integración continua. */
const secureCookies=()=>{const url=process.env.AUTH_URL;return url?new URL(url).protocol==='https:':process.env.NODE_ENV==='production'};
async function setWorkspace(req:NextRequest){if(req.headers.get('origin')!==req.nextUrl.origin)return new Response('Invalid origin',{status:403});const all=await memberships(req);if(!all)return new Response('Authentication required',{status:401});let id='';try{id=String((await req.json()).orgId||'')}catch{return new Response('Invalid request',{status:400})}if(!all.some(x=>x.organization.id===id))return new Response('Workspace access denied',{status:403});const out=NextResponse.json({selected:id});out.cookies.set('dm-org',id,{httpOnly:true,sameSite:'lax',secure:secureCookies(),path:'/'});return out;}

export const GET=auth(req=>getWorkspace(req));
export const POST=auth(req=>setWorkspace(req));
