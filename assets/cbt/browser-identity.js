window.ManabigonBrowserIdentity = function prepareDeviceIdentity(){
 const storageKey='manabigon-cbt-device-v1';
 try{
  if(!window.crypto?.getRandomValues)throw new Error('Crypto unavailable');
  let token=localStorage.getItem(storageKey);
  if(token!==null&&!/^[a-f0-9]{64}$/.test(token))throw new Error('Invalid stored token');
  if(!token){const bytes=new Uint8Array(32);window.crypto.getRandomValues(bytes);token=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');localStorage.setItem(storageKey,token);}
  if(localStorage.getItem(storageKey)!==token)throw new Error('Storage unavailable');
  return {token,error:null};
 }catch{return {token:null,error:'Browser ini belum dapat menyimpan identitas perangkat. Buka website di browser biasa (bukan mode privat), izinkan penyimpanan situs, lalu muat ulang. Jika tetap gagal, hubungi admin.'};}
};
