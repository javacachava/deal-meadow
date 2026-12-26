import NextAuth from 'next-auth';
import Keycloak from 'next-auth/providers/keycloak';
import type { JWT } from 'next-auth/jwt';

type RefreshResult={access_token:string;expires_in:number;refresh_token?:string};
const refreshes=new Map<string,{until:number,promise:Promise<RefreshResult>}>();
async function refreshOnce(refreshToken:string):Promise<RefreshResult>{
 const now=Date.now();for(const [key,value] of refreshes)if(value.until<now)refreshes.delete(key);
 const pending=refreshes.get(refreshToken);if(pending)return pending.promise;
 const promise=(async()=>{const response=await fetch(`${process.env.AUTH_KEYCLOAK_ISSUER}/protocol/openid-connect/token`,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',client_id:process.env.AUTH_KEYCLOAK_ID!,client_secret:process.env.AUTH_KEYCLOAK_SECRET!,refresh_token:refreshToken}),cache:'no-store'});if(!response.ok)throw new Error('Refresh failed');const value=await response.json();if(typeof value.access_token!=='string'||typeof value.expires_in!=='number')throw new Error('Invalid refresh response');return value as RefreshResult;})();
 refreshes.set(refreshToken,{until:now+10000,promise});try{return await promise}catch(error){refreshes.delete(refreshToken);throw error;}
}
export const { handlers, auth, signIn, signOut } = NextAuth({
 trustHost: true,
 providers: [Keycloak({clientId:process.env.AUTH_KEYCLOAK_ID!,clientSecret:process.env.AUTH_KEYCLOAK_SECRET!,issuer:process.env.AUTH_KEYCLOAK_ISSUER!})],
 callbacks: {
  async jwt({token,account}):Promise<JWT>{
   if(account){token.accessToken=account.access_token;token.refreshToken=account.refresh_token;token.expiresAt=account.expires_at;return token;}
   if(typeof token.expiresAt==='number'&&Date.now()<token.expiresAt*1000-15000)return token;
   if(typeof token.refreshToken!=='string'){delete token.accessToken;token.error='RefreshTokenError';return token;}
   try{const fresh=await refreshOnce(token.refreshToken);token.accessToken=fresh.access_token;token.expiresAt=Math.floor(Date.now()/1000)+fresh.expires_in;token.refreshToken=fresh.refresh_token||token.refreshToken;delete token.error;}catch{delete token.accessToken;token.error='RefreshTokenError';}
   return token;
  },
  // The browser-facing /api/auth/session response must not contain tokens.
  async session({session}) { return {expires:session.expires}; }
 }
});
