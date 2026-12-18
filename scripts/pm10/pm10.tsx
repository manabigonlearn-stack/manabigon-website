// Entry point only for the MANABIGON website. No private preview endpoints or fixtures.
import {currentLanguage,translator} from './components/locale';
import React from 'react';
import {createRoot} from 'react-dom/client';
import Quiz,{type Connection} from './components/quiz';

const host=document.getElementById("pm10")!;
const sdk=(window as any).supabase;
const browser=(window as any).ManabigonBrowserIdentity?.();
if(!sdk||!browser?.token) {
 host.textContent=translator(currentLanguage())('storage');
}else{
 const client=sdk.createClient('https://fsmkqbctsmjuxmegsutt.supabase.co','sb_publishable_WiQ1L5L9kie0zQR7HBfsCg_n4dvOkHI',
  {global:{headers:{'x-manabigon-device':browser.token}},auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
 const api:Connection={

  onLogout(cb){
   const {data}=client.auth.onAuthStateChange((event:string,session:any)=>{
    if(event==='SIGNED_OUT'||(event==='SIGNED_IN' && thisOwner && session?.user?.id!==thisOwner))cb()
   });
   return ()=>data.subscription.unsubscribe();
  },
  async run(action,p={}){
   if(action==='logout'){
    const {error}=await client.auth.signOut({scope:'local'});if(error)throw error;
    thisOwner='';return {state:'guest'};
   }
   if(action==='login'){
    const {error}=await client.auth.signInWithPassword({email:String(p.email||'').trim(),password:p.password});
    if(error){if(error.code==='invalid_credentials'||error.code==='email_not_confirmed')return {state:'invalidLogin'};throw error;}
    action='catalog';
   }
   const {data:{session}}=await client.auth.getSession();
   if(!session)return {state:'guest'};
   if(thisOwner && thisOwner!==session.user.id && action!=='status')return {state:'guest'};
   thisOwner=session.user.id;
   const {data,error}=await client.rpc('cbt_pm_short_series',{p_simulation:p.simulation??1,p_action:action,p_attempt:p.attempt??null,p_version:p.version??null,p_answers:p.answers??null});
   if(!error)return data;
   if(['MBD03','PGRST301'].includes(error.code))return {state:'guest'};
   if(['MBD00','MBD01','MBD02','MBD04'].includes(error.code))return {state:'device'};
   if(['42501','MBD05'].includes(error.code))return {state:'denied'};
   throw error;
  }
 };
 let thisOwner='';
 createRoot(host).render(<Quiz connection={api}/>);
}
