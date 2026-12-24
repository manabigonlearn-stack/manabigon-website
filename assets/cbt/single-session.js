/* MANABIGON CBT single active session. Server-authoritative, no fingerprinting. */
(() => {
 'use strict';
 const texts={
 id:['Akun Anda berpindah perangkat','Akun CBT ini telah masuk di browser atau perangkat lain. Sesi ini telah dinonaktifkan. Jawaban yang sudah tersimpan tetap aman; waktu ujian tetap berjalan jika ujian belum selesai.','Mengerti'],
 en:['Your account moved to another device','This CBT account signed in in another browser or device. This session is no longer active. Saved answers remain safe; the exam timer continues if the exam is unfinished.','OK'],
 ja:['別の端末でログインされました','別のブラウザーまたは端末でCBTアカウントにログインしたため、このセッションは無効になりました。保存済みの回答は保持され、受験中の制限時間は引き続き進みます。','確認'],
 my:['သင့်အကောင့်ကို အခြားစက်တွင် ဝင်ရောက်ထားပါသည်','အခြားဘရောက်ဇာ သို့မဟုတ် စက်တွင် CBT အကောင့်ဝင်ထားသဖြင့် ဤဆက်ရှင်ကို အသုံးမပြုနိုင်တော့ပါ။ သိမ်းထားသည့်အဖြေများ မပျောက်ပါ။ စာမေးပွဲ မပြီးသေးပါက အချိန် ဆက်လက်ရေတွက်ပါမည်။','သိပါပြီ'],
 th:['บัญชีของคุณเข้าสู่ระบบในอุปกรณ์อื่น','บัญชี CBT นี้เข้าสู่ระบบในเบราว์เซอร์หรืออุปกรณ์อื่น เซสชันนี้จึงไม่สามารถใช้งานได้อีก คำตอบที่บันทึกไว้ยังคงอยู่ และเวลาสอบจะเดินต่อหากยังสอบไม่เสร็จ','เข้าใจแล้ว']
 };
 const sessionId=s=>{try{return JSON.parse(atob(s.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).session_id||null}catch{return null}};
 function displayNotice(){
  const copy=texts[document.documentElement.lang?.split('-')[0]]||texts.id;
  if(document.getElementById('mb-session-takeover'))return;
  const d=document.createElement('dialog');d.id='mb-session-takeover';d.setAttribute('aria-labelledby','mb-session-takeover-title');
  Object.assign(d.style,{width:'min(90vw,440px)',maxWidth:'calc(100% - 32px)',padding:'24px',border:'1px solid #d1d5db',borderRadius:'18px',color:'#15253d',background:'#fff',boxShadow:'0 18px 60px #0005',fontFamily:'system-ui,sans-serif',zIndex:2147483647});
  const h=document.createElement('h2');h.id='mb-session-takeover-title';h.textContent=copy[0];h.style.cssText='font-size:1.2rem;margin:0 0 12px';
  const p=document.createElement('p');p.textContent=copy[1];p.style.cssText='line-height:1.55;margin:0 0 18px';
  const b=document.createElement('button');b.type='button';b.textContent=copy[2];b.style.cssText='width:100%;padding:12px;border:0;border-radius:9px;background:#a80d32;color:white;font:inherit;font-weight:bold';
  b.onclick=()=>{d.close();d.remove()};d.addEventListener('cancel',e=>e.preventDefault());d.append(h,p,b);document.body.append(d);d.showModal();
 }
 window.ManabigonSingleSession=function(client,{onTakeover=()=>{},onVerifyError=()=>{}}={}){
  let active=null,verified=null,checking=null,blocked=null,handling=null,disposed=false,interval=null;
  async function current(){const {data,error}=await client.auth.getSession();if(error)throw error;return data?.session||null}
  async function takeOver(sid){
   if(disposed||!sid||blocked===sid)return;
   if(handling?.sid===sid)return handling.promise;
   const promise=(async()=>{
    if(sessionId(await current())!==sid)return;
    blocked=sid;verified=null;
    try{onTakeover()}catch(error){onVerifyError(error)}
    try{displayNotice()}catch(error){onVerifyError(error)}
    // Recheck exact session: stale responses must not affect a newer local session.
    if(sessionId(await current())!==sid)return;
    const {error}=await client.auth.signOut({scope:'local'});
    if(error)onVerifyError(error);
   })().catch(onVerifyError).finally(()=>{if(handling?.sid===sid)handling=null});
   handling={sid,promise};return promise;
  }
  async function activate(s,force=false){
   if(disposed)return false;
   const sid=sessionId(s);
   if(!sid){active=verified=null;return false}
   if(sessionId(await current())!==sid)return false;
   if(blocked===sid){
    if(!handling&&sessionId(await current())===sid){const {error}=await client.auth.signOut({scope:'local'});if(error)onVerifyError(error)}
    return false;
   }
   if(active!==sid){active=sid;verified=null;checking=null}
   if(!force&&verified===sid)return true;
   if(checking?.sid===sid)return checking.promise;
   const promise=(async()=>{
    const {data,error}=await client.rpc('cbt_claim_login');
    if(active!==sid||sessionId(await current())!==sid)return false;
    if(error){if(error.code==='MBL01'){await takeOver(sid);return false}throw error}
    if(!['active','inactive_policy'].includes(data?.state))throw new Error('Verifikasi sesi tidak tersedia.');
    verified=sid;return true;
   })().finally(()=>{if(checking?.sid===sid)checking=null});
   checking={sid,promise};return promise;
  }
  // Heartbeat only for an explicitly activated CBT session. Never claim password recovery or unactivated Auth sessions.
  async function heartbeat(){if(disposed||document.visibilityState==='hidden')return;try{const s=await current();if(s&&(sessionId(s)===active||sessionId(s)===blocked))await activate(s,true)}catch(error){onVerifyError(error)}}
  function start(){if(interval!==null)return;interval=setInterval(heartbeat,10000);document.addEventListener('visibilitychange',heartbeat);window.addEventListener('online',heartbeat)}
  async function guardedRpc(name,args){
   const s=await current(),sid=sessionId(s);
   if(!sid||sid!==active||!(await activate(s)))throw Object.assign(new Error('Sesi CBT tidak aktif.'),{code:blocked===sid?'MBL01':'MBD03'});
   if(sessionId(await current())!==sid)throw Object.assign(new Error('Sesi CBT berubah.'),{code:'MBD03'});
   let response=await client.rpc(name,args);
   // MBL02 is pre-action guard denial; one verified claim and retry if flag enabled mid-login. Do not retry other failures.
   if(response.error?.code==='MBL02'&&sessionId(await current())===sid&&await activate(s,true)&&sessionId(await current())===sid)response=await client.rpc(name,args);
   if(response.error?.code==='MBL01')await takeOver(sid);
   if(blocked===sid)throw Object.assign(new Error('Sesi CBT tidak aktif.'),{code:'MBL01'});
   if(sessionId(await current())!==sid||active!==sid)throw Object.assign(new Error('Sesi CBT berubah.'),{code:'MBD03'});
   return response;
  }
  function reset(){active=verified=null;checking=null}
  function stop(){disposed=true;clearInterval(interval);document.removeEventListener('visibilitychange',heartbeat);window.removeEventListener('online',heartbeat)}
  return {activate,start,reset,stop,guardedRpc};
 };
})();
