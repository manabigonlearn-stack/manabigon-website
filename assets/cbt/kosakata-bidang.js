/* Sector-specific MANABIGON flashcards; independent of existing CBT decks. */
(() => {
 const L={
 id:{head:'Flashcard Kosakata',desc:'Pelajari kosakata penting bidang ini.',open:'Buka Flashcard',close:'Tutup',chapter:'Pilih bab',topic:'Pilih bab/tema',front:'Ketuk untuk melihat bacaan dan arti',back:'Ketuk untuk membalik',prev:'Sebelumnya',next:'Berikutnya',restart:'Ulangi',loading:'Memuat kosakata…',error:'Kosakata belum dapat dimuat. Silakan coba lagi.',retry:'Coba lagi'},
 en:{head:'Vocabulary flashcards',desc:'Learn the key vocabulary for this field.',open:'Open flashcards',close:'Close',chapter:'Choose a chapter',topic:'Choose a chapter/topic',front:'Tap to reveal reading and meaning',back:'Tap to flip',prev:'Previous',next:'Next',restart:'Restart',loading:'Loading vocabulary…',error:'Unable to load vocabulary. Please try again.',retry:'Retry'},
 ja:{head:'単語カード',desc:'この分野の重要な語彙を学びましょう。',open:'単語カードを開く',close:'閉じる',chapter:'章を選択',topic:'章・テーマを選択',front:'タップして読み方と意味を表示',back:'タップして戻す',prev:'前へ',next:'次へ',restart:'最初へ',loading:'語彙を読み込んでいます…',error:'読み込みに失敗しました。もう一度お試しください。',retry:'再試行'},
 my:{head:'ဝေါဟာရကတ်များ',desc:'ဤလုပ်ငန်းကဏ္ဍ၏ အရေးကြီးသော ဝေါဟာရများကို လေ့လာပါ။',open:'ဝေါဟာရကတ် ဖွင့်ရန်',close:'ပိတ်ပါ',chapter:'အခန်းရွေးပါ',topic:'အခန်း သို့မဟုတ် ခေါင်းစဉ်ရွေးပါ',front:'ဖတ်ပုံနှင့် အဓိပ္ပါယ် ကြည့်ရန် နှိပ်ပါ',back:'ပြန်လှန်ရန် နှိပ်ပါ',prev:'နောက်သို့',next:'ရှေ့သို့',restart:'ပြန်စပါ',loading:'ဝေါဟာရများ ရယူနေသည်…',error:'ဝေါဟာရ ရယူ၍မရပါ။ ထပ်မံကြိုးစားပါ။',retry:'ထပ်ကြိုးစားပါ'},
 th:{head:'แฟลชการ์ดคำศัพท์',desc:'เรียนรู้คำศัพท์สำคัญสำหรับสาขานี้',open:'เปิดแฟลชการ์ด',close:'ปิด',chapter:'เลือกบท',topic:'เลือกบทหรือหัวข้อ',front:'แตะเพื่อดูคำอ่านและความหมาย',back:'แตะเพื่อพลิกกลับ',prev:'ก่อนหน้า',next:'ถัดไป',restart:'เริ่มใหม่',loading:'กำลังโหลดคำศัพท์…',error:'โหลดคำศัพท์ไม่สำเร็จ โปรดลองอีกครั้ง',retry:'ลองอีกครั้ง'}
 };
 for(const section of document.querySelectorAll('[data-tg-vocab]')){
   const slug=section.dataset.tgVocab;
   if(!/^tg[12]-[a-z0-9-]+$/.test(slug))continue;
   section.setAttribute('translate','no');
   const host=section.querySelector('[data-vocab-host]'), trigger=section.querySelector('[data-vocab-open]'); 
   if(!host||!trigger)continue;
   const root=host.attachShadow({mode:'open'});
   root.innerHTML=`<style>[hidden]{display:none!important}dialog{box-sizing:border-box;width:min(92vw,29rem);max-height:90vh;max-height:90dvh;overflow:auto;margin:auto;padding:1.25rem;border:3px double #bea063;border-radius:1rem;background:#fffaf0;color:#19263a;font:1rem/1.5 system-ui,sans-serif}dialog::backdrop{background:rgb(8 12 19/.66)}h2{font-size:1.2rem;margin:0}.top{display:flex;align-items:center;justify-content:space-between;gap:.5rem}.top h2{min-width:0;overflow-wrap:anywhere}.close{flex:0 1 auto;max-width:45%}button,select{font:inherit;color:inherit;min-height:44px;cursor:pointer}button:focus-visible,select:focus-visible{outline:3px solid #b80d32;outline-offset:2px}.chapter{display:grid;grid-template-columns:minmax(0,1fr);gap:.3rem;margin:1rem 0;font-weight:600}.chapter-detail{font-size:.86rem;line-height:1.45;color:#536275;overflow-wrap:anywhere;margin:.4rem 0 0;font-weight:400}select{box-sizing:border-box;width:100%;min-width:0;max-width:100%;padding:.35rem;border:1px solid #bcad90;border-radius:.5rem;background:#fff}.face{box-sizing:border-box;width:100%;min-height:11rem;padding:1rem;display:grid;align-content:center;justify-items:center;gap:.5rem;overflow-wrap:anywhere;border:1px solid #d6c19a;border-radius:.9rem;background:#fffdf7;text-align:center}.word{font-size:clamp(1.6rem,6vw,2.2rem);line-height:1.35}.reading{font-size:1.05rem}.roman,.hint,.count{font-size:.875rem;color:#536275}.meaning{font-weight:650}.face span:empty{display:none}.controls{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:.5rem;margin-top:1rem}.controls button,.close,.retry{border:3px double #be995b;border-radius:1.2rem;background:#fff9ea;padding:.3rem .65rem;min-width:0;overflow-wrap:anywhere}.next{background:#b80d32!important;color:white}button:disabled{opacity:.45;cursor:default}@media(max-width:380px){.controls{grid-template-columns:1fr 1fr}.count{grid-column:1/-1;grid-row:1;text-align:center}}</style>
   <dialog aria-labelledby="vocab-title"><div class="top"><h2 id="vocab-title"></h2><button class="close" type="button"></button></div><p class="status" role="status" hidden></p><button class="retry" type="button" hidden></button><div class="study" hidden><label class="chapter"><span class="chapter-label"></span><select></select><span class="chapter-detail"></span></label><button type="button" class="face" aria-pressed="false"><strong class="word" lang="ja"></strong><span class="reading" lang="ja"></span><span class="roman" lang="ja-Latn"></span><span class="meaning"></span><span class="hint"></span></button><div class="controls"><button type="button" class="prev"></button><span class="count" role="status"></span><button type="button" class="next"></button></div></div></dialog>`;
   const $=s=>root.querySelector(s), dialog=$('dialog'), select=$('select');
   let chapters=null, cards=[], idx=0, flipped=false, loading=false, failed=false;
   const locale=()=>L[document.documentElement.lang]?document.documentElement.lang:'id';
   function localize(){
     const l=L[locale()];section.querySelector('[data-vocab-title]').textContent=l.head;section.querySelector('[data-vocab-desc]').textContent=l.desc;trigger.textContent=l.open;
     $('#vocab-title').textContent=l.head;$('.close').textContent=l.close;$('.chapter-label').textContent=chapters?.some(c=>c.explicitChapterLabel)?l.topic:l.chapter;$('.retry').textContent=l.retry;
     if(loading||failed)$('.status').textContent=loading?l.loading:l.error;
     if(chapters){const keep=select.value;select.replaceChildren(...chapters.map((c,i)=>new Option((c.explicitChapterLabel?'':(i+1)+' · ')+(c.titles?.[locale()]||c.title)+' ('+c.cards.length+')',String(i))));select.value=keep||'0';}
     if(cards.length)render();
   }
   function render(){const c=cards[idx],l=L[locale()];const chapter=chapters[Number(select.value)];$('.chapter-detail').textContent=(chapter.titles?.[locale()]||chapter.title)+' ('+chapter.cards.length+')';$('.word').textContent=c.word;$('.reading').textContent=flipped?c.kana:'';$('.roman').textContent=flipped?c.romaji:'';$('.meaning').textContent=flipped?c[locale()]:'';$('.meaning').lang=locale();$('.face').setAttribute('aria-pressed',String(flipped));$('.hint').textContent=flipped?l.back:l.front;$('.count').textContent=(idx+1)+' / '+cards.length;$('.prev').disabled=idx===0;$('.prev').textContent='← '+l.prev;$('.next').textContent=idx===cards.length-1?l.restart+' ↺':l.next+' →';}
   function change(){cards=chapters[Number(select.value)].cards;idx=0;flipped=false;render()}
   async function load(){
     if(loading)return;
     if(!chapters){
       loading=true;failed=false;$('.status').hidden=false;$('.retry').hidden=true;localize();
       try{const res=await fetch('/assets/cbt/kosakata-'+slug+'.json');if(!res.ok)throw Error('fetch');const json=await res.json();if(!Array.isArray(json)||!json.length||json.some(c=>!Array.isArray(c.cards)||!c.cards.length))throw Error('invalid');chapters=json;localize();change();$('.status').hidden=true;}catch{failed=true;$('.retry').hidden=false;}finally{loading=false;localize()}
     }
     if(chapters)$('.study').hidden=false;
   }
   trigger.hidden=false;trigger.onclick=()=>{dialog.showModal();load()};$('.close').onclick=()=>dialog.close();dialog.addEventListener('close',()=>trigger.focus());
   $('.retry').onclick=load;$('.face').onclick=()=>{flipped=!flipped;render()};$('.next').onclick=()=>{idx=(idx+1)%cards.length;flipped=false;render()};$('.prev').onclick=()=>{idx=Math.max(0,idx-1);flipped=false;render()};select.onchange=change;
   document.addEventListener('mb-language-change',localize);document.addEventListener('mb-language-ready',localize,{once:true});localize();
 }
})();
