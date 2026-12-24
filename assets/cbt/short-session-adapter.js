/* Readable short CBT connection adapter, replacing only app's existing bundled connection section. */
(() => {
 const sid=s=>{try{return JSON.parse(atob(s.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).session_id||null}catch{return null}};
 window.ManabigonShortSessionConnection=(supabase,device)=>{
  const client=supabase.createClient('https://fsmkqbctsmjuxmegsutt.supabase.co','sb_publishable_WiQ1L5L9kie0zQR7HBfsCg_n4dvOkHI',{global:{headers:{'x-manabigon-device':device.token}},auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
  let actor=null,activeSession=null,notify=()=>{};
  const clear=()=>{actor=activeSession=null;guard.reset();notify()};
  const guard=window.ManabigonSingleSession(client,{onTakeover:clear});guard.start();
  return {
   onLogout(handler){
    notify=handler;
    const {data}=client.auth.onAuthStateChange((event,s)=>{
     if(event==='SIGNED_OUT'||(event==='SIGNED_IN'&&actor&&(actor!==s?.user?.id||activeSession!==sid(s)))){setTimeout(async()=>{try{const {data}=await client.auth.getSession();if(!data?.session||(actor&&activeSession!==sid(data.session)))clear()}catch{}},0)}
    });
    return ()=>{notify=()=>{};data.subscription.unsubscribe()};
   },
   async run(action,args={}){
    if(action==='logout'){const {error}=await client.auth.signOut({scope:'local'});if(error)throw error;clear();return {state:'guest'}}
    let freshLogin=false;
    if(action==='login'){
     const {error}=await client.auth.signInWithPassword({email:String(args.email||'').trim(),password:args.password});
     if(error){if(['invalid_credentials','email_not_confirmed'].includes(error.code))return {state:'invalidLogin'};throw error}
     action='catalog';freshLogin=true;
    }
    const {data,error:authError}=await client.auth.getSession();if(authError)throw authError;
    const s=data?.session,sessionKey=sid(s);
    if(!s||!sessionKey)return {state:'guest'};
    if(actor&&(actor!==s.user.id||activeSession!==sessionKey)&&!freshLogin&&action!=='status'){clear();return {state:'guest'}}
    actor=s.user.id;activeSession=sessionKey;
    if(!await guard.activate(s))return {state:'guest'};
    if(activeSession!==sessionKey)return {state:'guest'};
    const {data:result,error}=await guard.guardedRpc('cbt_pm_short_series',{p_simulation:args.simulation??1,p_action:action,p_attempt:args.attempt??null,p_version:args.version??null,p_answers:args.answers??null}).catch(error=>({error}));
    if(!error)return result;
    if(['MBD03','MBL01','PGRST301'].includes(error.code))return {state:'guest'};
    if(['MBD00','MBD01','MBD02','MBD04'].includes(error.code))return {state:'device'};
    if(['42501','MBD05'].includes(error.code))return {state:'denied'};
    throw error;
   }
  };
 };
})();
