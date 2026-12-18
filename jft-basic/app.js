const catalog={jft:{short:'Paket 01',minutes:60,help:'Soal campuran A1 hingga A2. Level ditampilkan setelah tes selesai.'}};
const names=['Huruf dan Kosakata','Percakapan dan Ungkapan','Menyimak','Membaca'];
const app=document.querySelector('#app'),clock=document.querySelector('#clock');
const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(text,act,cl='',attrs='')=>'<button type="button" class="'+cl+'" data-act="'+act+'" '+attrs+'>'+text+'</button>';
const title=s=>'<h2 id="title" tabindex="-1">'+h(s)+'</h2>';
const active=()=>data[state.mode][state.s];
const screen=()=>active()[state.i];
const key='manabigon-jft-terpadu-p01';
let data, state=null, translation=false, dialog=null, audio=null, pending=false, seq=0;
const n=bank=>bank.flat().reduce((a,x)=>a+x.items.length,0);
const before=(s,i=0)=>data[state.mode].slice(0,s).reduce((a,x)=>a+x.reduce((b,y)=>b+y.items.length,0),0)+data[state.mode][s].slice(0,i).reduce((a,x)=>a+x.items.length,0);
const qno=j=>before(state.s,state.i)+j;
function stash(){try{sessionStorage.setItem(key,JSON.stringify(state))}catch{}}
function load(){try{const x=JSON.parse(sessionStorage.getItem(key));if(x&&(x.phase==='exam'||x.phase==='result')&&data[x.mode]?.[x.s]?.[x.i]&&Number.isFinite(x.end)&&x.a?.length===n(data[x.mode])&&Array.isArray(x.flags)&&x.plays)state=x}catch{}}
function start(m){if(!data[m])return;state={mode:m,phase:'exam',language:introLanguage,s:0,i:0,end:Date.now()+catalog[m].minutes*60000,a:Array(n(data[m])).fill(null),flags:[],plays:{}};move()}
function stopAudio(){seq++;pending=false;if(audio){audio.pause();audio=null}}
function move(){stopAudio();translation=false;dialog=null;stash();render(true)}
function finish(){state.phase='result';move()}
function tick(){if(state?.phase!=='exam'){clock.hidden=true;return}const left=Math.max(0,state.end-Date.now());if(!left){finish();return}const seconds=Math.ceil(left/1000);clock.hidden=false;clock.textContent=Math.floor(seconds/60).toString().padStart(2,'0')+':'+(seconds%60).toString().padStart(2,'0');clock.classList.toggle('urgent',seconds<=300)}
const uiLanguageKey='manabigon-language';
const uiNames={id:'Bahasa Indonesia',en:'English',ja:'日本語',my:'မြန်မာဘာသာ',th:'ภาษาไทย'};
const introCopy={
 id:{label:'Bahasa tampilan',tag:'Latihan CBT',home:'Kembali ke beranda MANABIGON',heading:'Simulasi JFT-Basic',metrics:['50 soal','60 menit','4 bagian'],before:'Sebelum mulai',parts:names,rules:['Waktu 60 menit berlaku untuk seluruh tes, termasuk saat halaman dimuat ulang di tab ini.','Bagian yang sudah selesai terkunci. Untuk Menyimak, Anda hanya bisa maju dan audio maksimal dua kali per layar.','Petunjuk langsung tampil dalam bahasa Indonesia. Teks dan pilihan jawaban berbahasa Jepang tetap seperti aslinya.'],start:'Mulai simulasi',foot:['Latihan orisinal MANABIGON, bukan soal resmi.','Format resmi','Contoh resmi','Kredit audio']},
 en:{label:'Display language',tag:'CBT practice',home:'Back to the MANABIGON homepage',heading:'JFT-Basic Practice Test',metrics:['50 questions','60 minutes','4 sections'],before:'Before you start',parts:['Script and Vocabulary','Conversation and Expression','Listening Comprehension','Reading Comprehension'],rules:['You have 60 minutes for the entire test. Reloading this tab does not reset the timer.','Completed sections are locked. In Listening, you can only move forward and can play the audio up to twice per screen.','During the test, instructions are in English, with an Indonesian option. The question text stays unchanged.'],start:'Start practice test',foot:['Original MANABIGON practice material, not official exam questions.','Official format','Official samples','Audio credits']},
 ja:{label:'表示言語',tag:'CBT練習',home:'MANABIGONのホームに戻る',heading:'JFT-Basic 模擬試験',metrics:['50問','60分','4セクション'],before:'始める前に',parts:['文字と語彙','会話と表現','聴解','読解'],rules:['試験全体の制限時間は60分です。このタブを再読み込みしても、残り時間はリセットされません。','終了したセクションには戻れません。聴解では前の画面に戻れず、音声は1画面につき2回まで再生できます。','試験中の説明は英語で表示され、インドネシア語でも確認できます。問題文は変更されません。'],start:'模擬試験を始める',foot:['MANABIGONのオリジナル練習問題です。公式問題ではありません。','公式の試験形式','公式のサンプル問題','音声クレジット']},
 my:{label:'ပြသမည့် ဘာသာစကား',tag:'CBT လေ့ကျင့်မှု',home:'MANABIGON ပင်မစာမျက်နှာသို့ ပြန်သွားရန်',heading:'JFT-Basic အစမ်းစာမေးပွဲ',metrics:['မေးခွန်း ၅၀','မိနစ် ၆၀','အပိုင်း ၄ ပိုင်း'],before:'မစတင်မီ',parts:['အက္ခရာနှင့် ဝေါဟာရ','စကားပြောနှင့် အသုံးအနှုန်း','နားထောင်နားလည်မှု','ဖတ်ရှုနားလည်မှု'],rules:['စာမေးပွဲတစ်ခုလုံးအတွက် မိနစ် ၆၀ ရပါမည်။ ဤတက်ဘ်ကို ပြန်ဖွင့်တင်လျှင်ပင် ကျန်ချိန်ကို အစမှ ပြန်မတွက်ပါ။','ပြီးသွားသော အပိုင်းသို့ ပြန်သွား၍မရပါ။ နားထောင်မှုအပိုင်းတွင် ရှေ့သို့သာ ဆက်သွားနိုင်ပြီး မျက်နှာပြင်တစ်ခုလျှင် အသံကို နှစ်ကြိမ်အထိ ဖွင့်နိုင်ပါသည်။','ညွှန်ကြားချက်များကို မြန်မာဘာသာဖြင့် အလိုအလျောက် ပြပါမည်။ ဂျပန်ဘာသာဖြင့် ရေးထားသော မေးခွန်းနှင့် အဖြေရွေးချယ်စရာများကို မပြောင်းလဲပါ။'],start:'အစမ်းစာမေးပွဲ စတင်ရန်',foot:['MANABIGON ၏ ကိုယ်ပိုင်လေ့ကျင့်ခန်းများ ဖြစ်ပြီး တရားဝင်စာမေးပွဲမေးခွန်းများ မဟုတ်ပါ။','တရားဝင် စာမေးပွဲပုံစံ','တရားဝင် နမူနာမေးခွန်းများ','အသံဆိုင်ရာ အချက်အလက်']},
 th:{label:'ภาษาที่แสดง',tag:'แบบฝึกหัด CBT',home:'กลับหน้าแรก MANABIGON',heading:'แบบทดสอบจำลอง JFT-Basic',metrics:['50 ข้อ','60 นาที','4 ส่วน'],before:'ก่อนเริ่มทำแบบทดสอบ',parts:['ตัวอักษรและคำศัพท์','บทสนทนาและสำนวน','การฟัง','การอ่าน'],rules:['มีเวลา 60 นาทีสำหรับการทดสอบทั้งหมด การโหลดแท็บนี้ใหม่จะไม่รีเซ็ตเวลา','เมื่อจบแต่ละส่วนแล้วจะย้อนกลับไม่ได้ ในส่วนการฟังจะไปข้างหน้าได้เท่านั้นและเปิดเสียงได้สูงสุดสองครั้งต่อหน้าจอ','คำชี้แจงจะแสดงเป็นภาษาไทยโดยอัตโนมัติ โจทย์และตัวเลือกที่เป็นภาษาญี่ปุ่นจะไม่เปลี่ยน'],start:'เริ่มทำแบบทดสอบ',foot:['แบบฝึกหัดที่ MANABIGON จัดทำขึ้น ไม่ใช่ข้อสอบจริง','รูปแบบข้อสอบอย่างเป็นทางการ','ตัวอย่างข้อสอบอย่างเป็นทางการ','เครดิตเสียง']}
};
const localizedGuidance={
 "Look at the picture and choose the correct word.": {
  "th": "ดูภาพแล้วเลือกคำที่ถูกต้อง",
  "my": "ပုံကိုကြည့်ပြီး မှန်ကန်သော စကားလုံးကို ရွေးပါ။"
 },
 "Look at the picture. What are the people doing?": {
  "th": "ดูภาพ แล้วตอบว่าคนในภาพกำลังทำอะไร",
  "my": "ပုံကိုကြည့်ပါ။ ပုံထဲက လူတွေ ဘာလုပ်နေကြပါသလဲ။"
 },
 "Choose the word that best completes the sentence.": {
  "th": "เลือกคำที่เติมลงในประโยคได้เหมาะสมที่สุด",
  "my": "ဝါကျကို အပြည့်စုံဆုံး ဖြစ်စေမည့် စကားလုံးကို ရွေးပါ။"
 },
 "Choose the correct reading of the marked word.": {
  "th": "เลือกคำอ่านที่ถูกต้องของคำที่ทำเครื่องหมายไว้",
  "my": "အမှတ်အသားပြထားသော စကားလုံး၏ မှန်ကန်သည့် ဖတ်ပုံကို ရွေးပါ။"
 },
 "Choose the option that best completes the conversation.": {
  "th": "เลือกคำตอบที่เติมบทสนทนาได้เหมาะสมที่สุด",
  "my": "စကားပြောခန်းကို အပြည့်စုံဆုံး ဖြစ်စေမည့် အဖြေကို ရွေးပါ။"
 },
 "You will hear two people talking about a picnic.": {
  "th": "คุณจะได้ฟังคนสองคนคุยกันเรื่องการไปปิกนิก",
  "my": "ပျော်ပွဲစားထွက်မည့်အကြောင်း လူနှစ်ယောက် ပြောနေသည်ကို နားထောင်ရပါမည်။"
 },
 "Listen and choose the correct picture.": {
  "th": "ฟังแล้วเลือกภาพที่ถูกต้อง",
  "my": "နားထောင်ပြီး မှန်ကန်သော ပုံကို ရွေးပါ။"
 },
 "You will hear two people deciding where to meet.": {
  "th": "คุณจะได้ฟังคนสองคนคุยกันว่าจะนัดเจอกันที่ไหน",
  "my": "ဘယ်နေရာမှာ တွေ့ကြမလဲဆိုတာ လူနှစ်ယောက် ဆွေးနွေးနေသည်ကို နားထောင်ရပါမည်။"
 },
 "You will hear two people preparing a room for guests.": {
  "th": "คุณจะได้ฟังคนสองคนเตรียมห้องสำหรับแขก",
  "my": "ဧည့်သည်များအတွက် အခန်းပြင်ဆင်နေသည့် လူနှစ်ယောက်၏ စကားပြောခန်းကို နားထောင်ရပါမည်။"
 },
 "You will hear a customer and a shop assistant.": {
  "th": "คุณจะได้ฟังบทสนทนาระหว่างลูกค้ากับพนักงานร้าน",
  "my": "ဖောက်သည်တစ်ဦးနှင့် ဆိုင်ဝန်ထမ်းတစ်ဦးတို့၏ စကားပြောခန်းကို နားထောင်ရပါမည်။"
 },
 "You will hear a customer ordering a drink.": {
  "th": "คุณจะได้ฟังลูกค้าสั่งเครื่องดื่ม",
  "my": "ဖောက်သည်တစ်ဦး သောက်စရာမှာယူနေသည်ကို နားထောင်ရပါမည်။"
 },
 "You will hear a conversation at a library.": {
  "th": "คุณจะได้ฟังบทสนทนาที่ห้องสมุด",
  "my": "စာကြည့်တိုက်ထဲက စကားပြောခန်းတစ်ခုကို နားထောင်ရပါမည်။"
 },
 "You will hear an announcement at a bus terminal. Answer both questions.": {
  "th": "คุณจะได้ฟังประกาศที่สถานีขนส่งรถโดยสาร ตอบคำถามทั้งสองข้อ",
  "my": "ဘတ်စ်ကားဂိတ်မှ ကြေညာချက်တစ်ခုကို နားထောင်ရပါမည်။ မေးခွန်းနှစ်ခုလုံးကို ဖြေပါ။"
 },
 "You will hear a swimming pool announcement. Answer both questions.": {
  "th": "คุณจะได้ฟังประกาศที่สระว่ายน้ำ ตอบคำถามทั้งสองข้อ",
  "my": "ရေကူးကန်မှ ကြေညာချက်တစ်ခုကို နားထောင်ရပါမည်။ မေးခွန်းနှစ်ခုလုံးကို ဖြေပါ။"
 },
 "Read the text and answer the questions.": {
  "th": "อ่านข้อความแล้วตอบคำถาม",
  "my": "စာကိုဖတ်ပြီး မေးခွန်းများကို ဖြေပါ။"
 },
 "Look at the information and answer the questions.": {
  "th": "ดูข้อมูลแล้วตอบคำถาม",
  "my": "အချက်အလက်များကို ကြည့်ပြီး မေးခွန်းများကို ဖြေပါ။"
 },
 "What will the woman bring to the picnic?": {
  "th": "ผู้หญิงจะนำอะไรไปปิกนิก",
  "my": "အမျိုးသမီးက ပျော်ပွဲစားကို ဘာယူလာမလဲ။"
 },
 "What time will they meet tomorrow?": {
  "th": "พรุ่งนี้ทั้งสองคนจะเจอกันกี่โมง",
  "my": "မနက်ဖြန် သူတို့ ဘယ်နှနာရီမှာ တွေ့ကြမလဲ။"
 },
 "Where will they meet tomorrow?": {
  "th": "พรุ่งนี้ทั้งสองคนจะเจอกันที่ไหน",
  "my": "မနက်ဖြန် သူတို့ ဘယ်နေရာမှာ တွေ့ကြမလဲ။"
 },
 "What will the man do before the guests arrive?": {
  "th": "ผู้ชายจะทำอะไรก่อนแขกมาถึง",
  "my": "ဧည့်သည်များ မရောက်ခင် အမျိုးသားက ဘာလုပ်မလဲ။"
 },
 "Which bag will the customer buy?": {
  "th": "ลูกค้าจะซื้อกระเป๋าใบไหน",
  "my": "ဖောက်သည်က ဘယ်အိတ်ကို ဝယ်မလဲ။"
 },
 "How many rolls does the customer ask for?": {
  "th": "ลูกค้าขอขนมปังกี่ชิ้น",
  "my": "ဖောက်သည်က ပေါင်မုန့် ဘယ်နှလုံး တောင်းပါသလဲ။"
 },
 "What will the customer drink?": {
  "th": "ลูกค้าจะดื่มอะไร",
  "my": "ဖောက်သည်က ဘာသောက်မလဲ။"
 },
 "Where should the visitor return the book?": {
  "th": "ผู้ใช้ห้องสมุดควรคืนหนังสือที่ไหน",
  "my": "စာကြည့်တိုက်သို့ လာသူက စာအုပ်ကို ဘယ်နေရာမှာ ပြန်အပ်ရမလဲ။"
 },
 "Which bus bay should passengers go to?": {
  "th": "ผู้โดยสารควรไปที่ช่องจอดรถโดยสารหมายเลขเท่าไร",
  "my": "ခရီးသည်တွေ ဘတ်စ်ကားတက်ရမည့် ဘယ်နံပါတ်ဂိတ်ကို သွားရမလဲ။"
 },
 "What should passengers have in their hands while waiting?": {
  "th": "ระหว่างรอ ผู้โดยสารควรถืออะไรไว้ในมือ",
  "my": "စောင့်နေစဉ် ခရီးသည်တွေ လက်ထဲမှာ ဘာကိုင်ထားရမလဲ။"
 },
 "Where should swimmers return the locker key?": {
  "th": "ผู้ใช้สระว่ายน้ำควรคืนกุญแจล็อกเกอร์ที่ไหน",
  "my": "ရေကူးသူတွေ ပစ္စည်းသိမ်းဗီရိုသော့ကို ဘယ်နေရာမှာ ပြန်အပ်ရမလဲ။"
 },
 "What time will the swimming pool close today?": {
  "th": "วันนี้สระว่ายน้ำจะปิดกี่โมง",
  "my": "ဒီနေ့ ရေကူးကန် ဘယ်နှနာရီမှာ ပိတ်မလဲ။"
 }
};
function guide(english,indonesian,lang){
 return lang==='id'?indonesian||english:localizedGuidance[english]?.[lang]||english;
}
function readUiLanguage(){try{const l=localStorage.getItem(uiLanguageKey);return Object.hasOwn(uiNames,l)?l:'id'}catch{return 'id'}}
let introLanguage=readUiLanguage();
function intro(){
 const c=introCopy[introLanguage];
 return '<section class="hero"><p class="kicker">MANABIGON · '+h(c.tag)+'</p><h1 id="title" tabindex="-1">'+h(c.heading)+'</h1><div class="metrics">'+c.metrics.map(x=>'<span class="chip">'+h(x)+'</span>').join('')+'</div></section><section class="panel rules-panel"><h2>'+h(c.before)+'</h2><ol class="parts">'+c.parts.map(x=>'<li><strong>'+h(x)+'</strong></li>').join('')+'</ol><ul class="rules">'+c.rules.map(x=>'<li>'+h(x)+'</li>').join('')+'</ul>'+btn(c.start,'start:jft','primary')+'</section>';
}
function estimateLevel(correct,total){
 const score=total>0?Math.round(10+240*correct/total):10;
 return {score,level:score>=200?'A2.2':score>=175?'A2.1':score>=145?'A1':'Belum mencapai A1'};
}
function marked(s){return h(s).replace(/【([^】]+)】/g,'<mark>$1</mark>')}
function visual(q,j){return typeof window.previewVisual==='function' ? window.previewVisual(q.a[j],q.visuals?.[j]) : ''}
function choice(q,j,x){
 const artwork=q.visuals ? visual(q,j):'';
 return btn('<span class="letter">'+String.fromCharCode(65+j)+'</span>'+(artwork?'<span class="picture-choice">'+artwork+'</span>':'<span lang="ja" class="choice-text">'+h(x)+'</span>'),'ans:'+q._j+':'+j,'option'+(state.a[qno(q._j)]===j?' chosen':'')+(artwork?' picture-opt':''),'aria-pressed="'+(state.a[qno(q._j)]===j)+'"');
}
function audioBox(x){
 let left=2-(state.plays[x.file]??0);
 return '<div class="row audioarea">'+btn('Putar audio','play','',left<1||pending?'disabled':'')+'<span id="audio-count">Sisa pemutaran: '+left+'</span><span id="audio-msg" class="muted" role="status"></span></div>';
}
function prompt(x){if(x.svg)return '<div class="illustration">'+x.svg+'</div>';if(!x.p)return '';
 if(x.format==='table'){
   const lines=x.p.split('\n');return '<div class="document" lang="ja"><strong>'+marked(lines.shift())+'</strong><div class="table-lines">'+lines.map(line=>'<div>'+marked(line)+'</div>').join('')+'</div></div>';
 }
 return '<div lang="ja" class="prompt">'+marked(x.p)+'</div>';
}
function exam(){
 const x=screen(), s=state.s, i=state.i, listen=s===2, count=x.items.length, first=qno(0)+1, last=i===active().length-1;
 // Keep an attempt's instruction language on reload. Older attempts use the saved display preference.
 const selected=state.language??introLanguage;
 const localized=['id','th','my'].includes(selected);
 const primary=localized?selected:'en', secondary=localized?'en':'id';
 const total=n(data[state.mode]);
 const ranges=count===1?first:(first+'–'+(first+count-1));
 const status=active().map((block,k)=>{const start=before(s,k),span=block.items.length,done=state.a.slice(start,start+span).filter(y=>y!==null).length;return btn(String(start+1)+(span>1?'–'+(start+span):''),'go:'+k,(done===span?'done ':'')+(state.flags.includes(start)?'flagged':''),'aria-label="Soal '+(start+1)+(span>1?' sampai '+(start+span):'')+', '+(done===span?'lengkap':done?'sebagian dijawab':'belum dijawab')+'" '+(k===i?'aria-current="step"':''))}).join('');
 return '<section class="panel"><div class="row topline"><div><div class="kicker">'+h(catalog[state.mode].short)+' · Bagian '+(s+1)+' dari 4</div>'+title(names[s])+'<p class="sub">Soal '+ranges+' dari '+total+'</p></div>'+btn(uiNames[secondary],'lang','','aria-expanded="'+translation+'" aria-controls="translation"')+'</div>'+
 '<p lang="'+primary+'" class="instruction">'+h(guide(x.en,x.id,primary))+'</p><p lang="'+secondary+'" id="translation" class="trans" '+(translation?'':'hidden')+'>'+h(guide(x.en,x.id,secondary))+'</p>'+
 (listen?audioBox(x):prompt(x))+
 x.items.map((q,j)=>'<div class="subitem" role="group" aria-label="Soal '+(first+j)+'">'+(q.q?'<h3 lang="'+(listen?primary:'ja')+'">'+(count>1?(first+j)+'. ':'')+marked(listen?guide(q.q,q.id,primary):q.q)+'</h3>':'')+(listen&&q.id?'<p lang="'+secondary+'" class="trans question-translation" '+(translation?'':'hidden')+'>'+h(guide(q.q,q.id,secondary))+'</p>':'')+'<div class="options '+(q.visuals?'visual-options':'')+'">'+q.a.map((a,k)=>choice({...q,_j:j},k,a)).join('')+'</div></div>').join('')+
 '<div class="row navbox"><div class="buttons">'+(listen?'':btn('Sebelumnya','go:'+(i-1),'',i===0?'disabled':''))+(!last?btn('Berikutnya','go:'+(i+1),'primary'):'')+'</div>'+(!listen||last?btn(s===3?'Akhiri ujian':'Selesaikan bagian','advance',last?'primary':''):'')+'</div>'+
 (listen?'<p class="sub">Setelah melanjutkan, layar Menyimak ini tidak bisa dibuka lagi.</p>':'<div class="map">'+btn(state.flags.includes(qno(0))?'Hapus tanda tinjau':'Tandai untuk ditinjau','flag',state.flags.includes(qno(0))?'flagged':'','aria-pressed="'+state.flags.includes(qno(0))+'"')+'<p class="sub">Navigasi soal bagian ini</p><div class="qnav">'+status+'</div></div>')+'</section>';
}
function review(){
 const sections=data[state.mode];let i=0,good=0,blank=0, details=[];
 const per=sections.map((sc,s)=>{let local=0,max=0;sc.forEach(x=>x.items.forEach(q=>{const idx=i++, ans=state.a[idx];max++;if(ans===q.k){good++;local++}if(ans===null)blank++;
 details.push('<details><summary>Soal '+(idx+1)+' · '+(ans===q.k?'Benar':ans===null?'Tidak dijawab':'Salah')+'</summary>'+(x.svg?prompt(x):'')+(x.p?'<div class="prompt" lang="ja">'+marked(x.p)+'</div>':'')+(q.q?'<p lang="'+(s===2?'en':'ja')+'">'+marked(q.q)+'</p>':'')+'<p>Jawaban Anda: <span lang="ja">'+(ans===null?'Tidak dijawab':h(q.a[ans]))+'</span></p><p>Jawaban benar: <strong lang="ja">'+h(q.a[q.k])+'</strong></p><p>'+h(q.why)+'</p></details>');}));return [local,max]});
 const percentage=(a,b)=>b?Math.round(100*a/b):0;
 const estimate=estimateLevel(good,i);
 const perf=per.map(([a,b],idx)=>{
  const percent=percentage(a,b);
  return '<li class="score-row"><div class="score-row-top"><strong>'+h(names[idx])+'</strong><span class="score-row-value"><span>'+a+' / '+b+' benar</span><strong>'+percent+'%</strong></span></div><div class="score-track" role="meter" aria-label="'+h(names[idx])+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+percent+'" aria-valuetext="'+a+' dari '+b+' benar, '+percent+' persen"><span style="width:'+percent+'%"></span></div></li>'
 }).join('');
 const pos=((estimate.score-10)/240*100).toFixed(3);
 const scale='<div class="estimate-scale" role="img" aria-label="Skor estimasi '+estimate.score+' dari 250"><div class="scale-line"><span class="s0"></span><span class="s1"></span><span class="s2"></span><span class="s3"></span><i class="scale-marker" style="left:'+pos+'%"></i></div><div class="scale-labels"><span>10</span><span style="left:56.25%">145</span><span style="left:68.75%">175</span><span style="left:79.1667%">200</span><span>250</span></div></div>';
 return '<section class="panel score-report" aria-labelledby="title"><div class="report-brand"><p class="kicker">MANABIGON · LAPORAN LATIHAN</p><span class="report-tag">Bukan hasil resmi</span></div>'+title('Hasil latihan JFT-Basic')+'<p class="sub">Paket 01 · Satu tes campuran</p><div class="result-top"><div class="score-total"><span>Estimasi skor latihan</span><p class="score">'+estimate.score+' <small>/ 250</small></p></div><div class="estimate-level"><span>Estimasi level</span><strong>'+estimate.level+'</strong></div></div>'+scale+'<ul class="level-legend"><li>Di bawah A1: 10–144</li><li>A1: 145–174</li><li>A2.1: 175–199</li><li>A2.2: 200–250</li></ul><p class="notice">Simulasi memakai konversi sederhana dari jawaban benar, lalu memakai batas level resmi. Ujian resmi memakai metode statistik berbeda. Hasil latihan ini bukan skor resmi dan tidak menjamin hasil ujian.</p><details class="score-method"><summary>Cara menghitung estimasi</summary><p>Skor latihan = 10 + 240 × (jawaban benar ÷ jumlah soal), dibulatkan ke bilangan bulat terdekat. Salah dan kosong tidak menambah skor. <a href="https://www.jpf.go.jp/jft-basic/id/about/index.html" target="_blank" rel="noopener">Lihat penilaian resmi</a>.</p></details><p class="raw-summary"><strong>'+good+' / '+i+' benar</strong> · '+percentage(good,i)+'% · '+(i-good-blank)+' salah · '+blank+' kosong</p><h3>Persentase benar per bagian</h3><ul class="score-breakdown">'+perf+'</ul>'+btn('Kembali ke awal','menu','primary')+'</section><section class="panel review rules-panel"><h2>Pembahasan</h2>'+details.join('')+'</section>';

}
function dialogMarkup(){return dialog?'<div class="veil"><div class="panel modal" role="alertdialog" aria-modal="true" aria-labelledby="warn"><h2 id="warn">'+h(dialog.text)+'</h2><div class="buttons">'+btn('Periksa lagi','cancel')+btn('Lanjutkan','ok','primary')+'</div></div></div>':''}
function render(focus=false){
 const y=window.scrollY, locale=state?'id':introLanguage, ui=introCopy[locale];
 document.documentElement.lang=locale;
 document.querySelector('.brand')?.setAttribute('aria-label',ui.home);
 const tag=document.querySelector('.examtag');if(tag)tag.textContent=ui.tag;
 const languageBox=document.querySelector('#jft-language-box'), languageSelect=document.querySelector('#jft-intro-language');
 if(languageBox)languageBox.hidden=!!state;
 if(languageSelect){languageSelect.value=introLanguage;languageSelect.setAttribute('aria-label',introCopy[introLanguage].label);}
 const badge=document.querySelector('#jft-language-badge');if(badge)badge.textContent=introLanguage.toUpperCase();

 app.innerHTML=(state?.phase==='exam'?exam():state?.phase==='result'?review():intro())+
 '<p class="footer">'+h(ui.foot[0])+' <a href="https://www.jpf.go.jp/jft-basic/id/about/index.html" target="_blank" rel="noopener">'+h(ui.foot[1])+'</a> · <a href="https://www.jpf.go.jp/jft-basic/sample/q01.html" target="_blank" rel="noopener">'+h(ui.foot[2])+'</a> · <a href="audio-credits.html">'+h(ui.foot[3])+'</a>.</p>'+dialogMarkup();
 if(focus){window.scrollTo(0,0);document.querySelector('#title')?.focus({preventScroll:true})}else if(y!==window.scrollY)window.scrollTo(0,y);
 tick();
}
function warn(text,task){dialog={text,task};render();app.querySelector('[data-act="cancel"]')?.focus()}
function playUI(status){const b=app.querySelector('[data-act="play"]');if(!b||state.phase!=='exam')return;const rem=2-(state.plays[screen().file]??0);b.disabled=pending||rem<1;app.querySelector('#audio-count').textContent='Sisa pemutaran: '+rem;app.querySelector('#audio-msg').textContent=status}
async function listen(){
 const x=screen();if(pending||(state.plays[x.file]??0)>=2)return;
 const token=++seq;audio=new Audio(x.voiceFile??x.file);const track=audio;pending=true;playUI('Memuat audio…');
 track.addEventListener('ended',()=>{if(token===seq){audio=null;pending=false;playUI('Audio selesai.')}},{once:true});
 try{await track.play();if(token!==seq)return;state.plays[x.file]=(state.plays[x.file]??0)+1;stash();playUI('Sedang diputar…')}
 catch{if(token!==seq)return;pending=false;audio=null;playUI('Audio gagal dimuat. Coba lagi.')}
}
document.querySelector('#jft-intro-language')?.addEventListener('change',e=>{
 if(state||e.target.id!=='jft-intro-language'||!Object.hasOwn(uiNames,e.target.value))return;
 introLanguage=e.target.value;
 try{localStorage.setItem(uiLanguageKey,introLanguage)}catch{}
 render();
});
app.addEventListener('click',e=>{
 const b=e.target.closest('button[data-act]');if(!b||b.disabled)return;
 const [act,a,j]=b.dataset.act.split(':');
 if(act==='start'){start(a);return}
 if(act==='menu'){state=null;stopAudio();dialog=null;try{sessionStorage.removeItem(key)}catch{}render(true);return}
 if(state?.phase!=='exam')return;
 if(act==='cancel'){dialog=null;render();return}
 if(act==='ok'&&dialog){const fn=dialog.task;dialog=null;fn();return}
 if(dialog)return;
 if(act==='lang'){translation=!translation;b.setAttribute('aria-expanded',String(translation));app.querySelectorAll('#translation,.question-translation').forEach(x=>x.hidden=!translation);return}
 if(act==='ans'){const number=Number(a), k=Number(j);state.a[qno(number)]=k;stash();const msg=app.querySelector('#audio-msg')?.textContent??'';render();if(state.s===2)playUI(msg);app.querySelector('[data-act="'+b.dataset.act+'"]')?.focus({preventScroll:true});return}
 if(act==='flag'){const number=qno(0);if(state.flags.includes(number))state.flags=state.flags.filter(x=>x!==number);else state.flags.push(number);stash();render();app.querySelector('[data-act="flag"]')?.focus();return}
 if(act==='play'){listen();return}
 if(act==='go'){
 const go=Number(a);if(go<0||go>=active().length||(state.s===2&&go!==state.i+1))return;
 const proceed=()=>{state.i=go;move()};if(state.s===2&&screen().items.some((_,k)=>state.a[qno(k)]===null))warn('Masih ada soal Menyimak yang kosong. Setelah lanjut, Anda tidak bisa kembali.',proceed);else proceed();
 }
 if(act==='advance'){
 const from=before(state.s),len=active().reduce((g,x)=>g+x.items.length,0);
 const blank=state.a.slice(from,from+len).filter(x=>x===null).length,flagged=state.flags.filter(x=>x>=from&&x<from+len).length;
 const text=[blank?blank+' soal belum dijawab.':'',flagged?flagged+' layar ditandai.':'',state.s===3?'Akhiri ujian dan lihat hasil?':'Selesaikan bagian ini? Anda tidak bisa kembali.'].filter(Boolean).join(' ');
 warn(text,()=>{if(state.s===3)finish();else{state.s++;state.i=0;move()}});
 }
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&dialog){dialog=null;render();app.querySelector('[data-act="advance"]')?.focus()}});
if(window.JFT_DATA){data=window.JFT_DATA;load();render();setInterval(tick,250)}else{app.textContent='Paket soal belum bisa dimuat. Muat ulang halaman.'}
