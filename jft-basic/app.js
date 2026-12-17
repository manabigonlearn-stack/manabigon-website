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
function start(m){if(!data[m])return;state={mode:m,phase:'exam',s:0,i:0,end:Date.now()+catalog[m].minutes*60000,a:Array(n(data[m])).fill(null),flags:[],plays:{}};move()}
function stopAudio(){seq++;pending=false;if(audio){audio.pause();audio=null}}
function move(){stopAudio();translation=false;dialog=null;stash();render(true)}
function finish(){state.phase='result';move()}
function tick(){if(state?.phase!=='exam'){clock.hidden=true;return}const left=Math.max(0,state.end-Date.now());if(!left){finish();return}const seconds=Math.ceil(left/1000);clock.hidden=false;clock.textContent=Math.floor(seconds/60).toString().padStart(2,'0')+':'+(seconds%60).toString().padStart(2,'0');clock.classList.toggle('urgent',seconds<=300)}
function intro(){return '<section class="hero"><p class="kicker">MANABIGON · Latihan CBT</p><h1>Simulasi JFT-Basic</h1><p>Satu tes dengan soal campuran A1 hingga A2. Estimasi level baru muncul setelah tes selesai.</p><div class="metrics"><span class="chip">50 soal</span><span class="chip">60 menit</span><span class="chip">4 bagian</span></div></section><section class="panel rules-panel">'+title('Sebelum mulai')+'<ol class="parts">'+names.map(x=>'<li><strong>'+h(x)+'</strong></li>').join('')+'</ol><ul class="rules"><li>Waktu 60 menit berlaku untuk seluruh tes, termasuk saat halaman dimuat ulang di tab ini.</li><li>Bagian yang sudah selesai terkunci. Untuk Menyimak, Anda hanya bisa maju dan audio maksimal dua kali per layar.</li><li>Petunjuk tersedia dalam bahasa Inggris dengan pilihan bahasa Indonesia. Teks soal tetap dalam format yang dipakai untuk latihan.</li></ul>'+btn('Mulai simulasi','start:jft','primary')+'</section>'}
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
 const total=n(data[state.mode]);
 const ranges=count===1?first:(first+'–'+(first+count-1));
 const status=active().map((block,k)=>{const start=before(s,k),span=block.items.length,done=state.a.slice(start,start+span).filter(y=>y!==null).length;return btn(String(start+1)+(span>1?'–'+(start+span):''),'go:'+k,(done===span?'done ':'')+(state.flags.includes(start)?'flagged':''),'aria-label="Soal '+(start+1)+(span>1?' sampai '+(start+span):'')+', '+(done===span?'lengkap':done?'sebagian dijawab':'belum dijawab')+'" '+(k===i?'aria-current="step"':''))}).join('');
 return '<section class="panel"><div class="row topline"><div><div class="kicker">'+h(catalog[state.mode].short)+' · Bagian '+(s+1)+' dari 4</div>'+title(names[s])+'<p class="sub">Soal '+ranges+' dari '+total+'</p></div>'+btn('Bahasa Indonesia','lang','','aria-expanded="'+translation+'" aria-controls="translation"')+'</div>'+
 '<p lang="en" class="instruction">'+h(x.en)+'</p><p id="translation" class="trans" '+(translation?'':'hidden')+'>'+h(x.id)+'</p>'+
 (listen?audioBox(x):prompt(x))+
 x.items.map((q,j)=>'<div class="subitem" role="group" aria-label="Soal '+(first+j)+'">'+(q.q?'<h3 lang="'+(listen?'en':'ja')+'">'+(count>1?(first+j)+'. ':'')+marked(q.q)+'</h3>':'')+(listen&&q.id?'<p class="trans question-translation" '+(translation?'':'hidden')+'>'+h(q.id)+'</p>':'')+'<div class="options '+(q.visuals?'visual-options':'')+'">'+q.a.map((a,k)=>choice({...q,_j:j},k,a)).join('')+'</div></div>').join('')+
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
 const y=window.scrollY;
 app.innerHTML=(state?.phase==='exam'?exam():state?.phase==='result'?review():intro())+
 '<p class="footer">Latihan orisinal MANABIGON, bukan soal resmi. <a href="https://www.jpf.go.jp/jft-basic/id/about/index.html" target="_blank" rel="noopener">Format resmi</a> · <a href="https://www.jpf.go.jp/jft-basic/sample/q01.html" target="_blank" rel="noopener">Contoh resmi</a> · <a href="audio-credits.html">Kredit audio</a>.</p>'+dialogMarkup();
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
