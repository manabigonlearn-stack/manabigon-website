"use client";
import {useState, useEffect, useRef, type FormEvent} from 'react';
import {ArrowLeft, Clock3, CircleCheck, LockKeyhole, LogOut, BookOpen, FileText, Bookmark, Grid2X2, ChevronRight, Check, CircleAlert, Eye, EyeOff, RotateCcw,  ClipboardCheck, ShieldCheck, Award} from 'lucide-react';

import {currentLanguage,storageKey,languages,names,translator,type Lang,type Label} from './locale';
type Item={jp:string,options:string[],pic:string,points:number,id:string,translated:string[],key:number,why:string};
type Entry={simulation:number;state:'ready'|'paused'|'result'|'unavailable';answered:number;deadline:number;score:number|null};
type Snapshot={state:string;simulation?:number;sets?:Entry[];access_type?:'paid'|'admin';attempt?:string;deadline?:number;answers?:number[];version?:number;server?:number;expired?:boolean;score?:number;items?:Item[];translations?:Partial<Record<Lang,Record<string,string>>>};
type Payload=Record<string,unknown>;
export type Connection={run:(action:string,data?:Payload)=>Promise<Snapshot>;onLogout?:(cb:()=>void)=>()=>void};
const letters='ABCD';
const testCount=25, groupSize=10;
function timeText(t:number){return [Math.floor(t/60),t%60].map(n=>String(n).padStart(2,'0')).join(':')}
const tally=(a:number[])=>a.filter(Boolean).length;
const code=(i:number)=>String(i+1).padStart(2,'0');
const home='https://manabigon.com/';
const full=home+'simulasi-cbt-tg2-pm.html?mode=premium';
function Illustration({q,alt}:{q:Item,alt:string}){
 return q.pic?<img className="figure" src={q.pic} alt={alt}/>:null
}
function Catalog({data,busy,lang,open,refresh,preferred}:{data:Snapshot,busy:boolean,lang:Lang,open:(n:number)=>void,refresh:()=>void,preferred:number}){
 const t=translator(lang),sets=data.sets!;
 const groups=Array.from({length:Math.ceil(sets.length/groupSize)},(_,i)=>sets.slice(i*groupSize,(i+1)*groupSize));
 const [page,setPage]=useState(()=>{
  const target=sets.find(s=>s.simulation===preferred)??sets.find(s=>s.state==='paused')??sets.find(s=>s.state==='ready');
  return target?Math.floor(sets.indexOf(target)/groupSize):0;
 });
 const current=Math.min(page,groups.length-1);
 const [now,setNow]=useState(data.server!);
 const refreshed=useRef(false);
 useEffect(()=>{
  const start=performance.now();
  setNow(data.server!);refreshed.current=false;
  if(!sets.some(s=>s.state==='paused'))return;
  function tick(){
   const timestamp=data.server!+(performance.now()-start);
   setNow(timestamp);
   if(!refreshed.current&&sets.some(s=>s.state==='paused'&&s.deadline<=timestamp)){
    refreshed.current=true;refresh();
   }
  }
  const interval=setInterval(tick,1000);
  return ()=>clearInterval(interval);
 },[data]);
 const finished=sets.filter(s=>s.state==='result').length;
 return <section className="catalog">
  <div className="catalogHero"><div className="eyebrow"><ShieldCheck/>{t(data.access_type==='admin'?'adminEnabled':'enabled')}</div>
   <h1>{t('choose')}</h1>
   <p>TG2 PM · {t('each')}</p>
  </div>
  <div className="catalogTotal"><b>{t('series',sets.length)}</b><span>{t('finishedCount',finished,sets.length)}</span></div>
  <div className="catalogTrack"><i style={{width:(sets.length?finished*100/sets.length:0)+'%'}}/></div>
  {groups.length>1&&<div className="rangePicker" role="group" aria-label={t('allTests')}>
   {groups.map((group,i)=>{
    const range=code(group[0].simulation-1)+'–'+code(group[group.length-1].simulation-1);
    const paused=group.some(s=>s.state==='paused'),done=group.every(s=>s.state==='result');
    const label=t('testName',range)+(paused?' · '+t('continueTest'):done?' · '+t('done'):'');
    return <button type="button" key={range} aria-controls="testCards" aria-pressed={i===current}
     aria-label={label} title={label} disabled={busy} onClick={()=>setPage(i)}>
     {paused?<Clock3/>:done?<CircleCheck/>:null}{range}
    </button>
   })}
  </div>}
  <div className="catalogGrid" id="testCards">
  {groups[current]?.map(s=>{
   const done=s.state==='result',running=s.state==='paused';
   return <button key={s.simulation} className={'setRow '+s.state} disabled={busy||s.state==='unavailable'} onClick={()=>open(s.simulation)}>
    <span className="setIcon">{done?<CircleCheck/>:running?<Clock3/>:<FileText/>}</span>
    <span className="setTitle"><b>{t('testName',code(s.simulation-1))}</b>
     <small>{running?t('progress',s.answered):done?t('points',s.score+' / 40'):s.state==='ready'?t('fresh'):t('unavailable')}</small>
    </span>
    {running?<span className="setAction">{t('continueTest')}<small>{timeText(Math.max(0,Math.ceil((s.deadline-now)/1000)))}</small></span>:done?<span className="setAction">{t('openResult')}</span>:null}
    {s.state!=='unavailable'&&<ChevronRight/>}
   </button>
  })}
  </div>
 </section>
}
function Summary({data,retry,busy,lang}:{data:Snapshot,retry:()=>void,busy:boolean,lang:Lang}){
 const t=translator(lang);
 const translated=(s:string)=>lang==='id'?s:data.translations?.[lang]?.[s]||s;
 const items=data.items!,answers=data.answers!;
 const correct=items.filter((q,i)=>q.key===answers[i]).length;
 const blank=10-tally(answers);
 return <div className="results"><section className="scorebox">
   <div className="ring" style={{background:'conic-gradient(var(--navy) '+(data.score!*2.5)+'%, #e9dfca 0)'}}><div><strong>{data.score}</strong><span>{t('outOf')}</span></div></div>
   <div className="breakdown"><div className="eyebrow">{t(data.expired?'expired':'done')}</div><h1>{t('results')}</h1>
   <p><span><b>{correct}</b> {t('correct')}</span><i/><span><b>{10-blank-correct}</b> {t('wrong')}</span><i/><span><b>{blank}</b> {t('empty')}</span></p><small>{t('scoring')}</small></div>
   <button className="primary" onClick={retry} disabled={busy}><RotateCcw/>{t('retry')}</button>
   </section>
   <h2>{t('review')}</h2>
   {lang!=='id'&&<small className="translationNote">{t('reviewNote')}</small>}
   {items.map((q,i)=>{const a=answers[i];return <details className="review" key={i}><summary><b>{t('question',i+1)}</b>
    <span className={!a?'empty':a===q.key?'right':'wrong'}>{t(!a?'empty':a===q.key?'correct':'wrong')}</span><span>{a===q.key?q.points:0} / {t('points',q.points)}</span><ChevronRight/></summary>
    <div className="reviewbody"><h3 lang="ja">{q.jp}</h3>{lang!=='ja'&&<p>{translated(q.id)}</p>}<Illustration q={q} alt={t('picture')}/>
    {q.options.map((o,k)=><div key={k} className={'reviewopt '+(k+1===q.key?'win':k+1===a?'loss':'')}><b>{letters[k]}</b><div><p lang="ja">{o}</p>{lang!=='ja'&&<p>{translated(q.translated[k])}</p>}
    {k+1===q.key&&<strong>{t('key')}</strong>}{k+1===a&&<strong>{t('yourAnswer')}</strong>}</div></div>)}
    <h3>{t('explanation')}</h3><p className="explain">{translated(q.why)}</p>
    {lang!=='id'&&<details className="source"><summary>{t('original')}</summary><div lang="id"><p>{q.id}</p><ol type="A">{q.translated.map((v,k)=><li key={k}>{v}</li>)}</ol><p className="explain">{q.why}</p></div></details>}
    </div></details>})}
   </div>
}
export default function Quiz({connection:api}:{connection:Connection}){
 const [lang,setLang]=useState(currentLanguage);
 const t=translator(lang);
 useEffect(()=>{
  document.documentElement.lang=lang;
  document.dispatchEvent(new CustomEvent('mb-language-change',{detail:{lang}}));
  document.title=translator(lang)('title')+' TG2 PM · '+translator(lang)('questions')+' | MANABIGON';
 },[lang]);
 useEffect(()=>{
  const sync=(e:StorageEvent)=>{if(e.key===storageKey)setLang(currentLanguage())};
  window.addEventListener('storage',sync);return ()=>window.removeEventListener('storage',sync);
 },[]);
 function switchLanguage(next:Lang){
  setLang(next);try{localStorage.setItem(storageKey,next)}catch{}
 }
 const [data,setData]=useState<Snapshot>({state:'loading'}),[busy,setBusy]=useState(false),[error,setError]=useState<Label|''>('');
 const [left,setLeft]=useState(840),[index,setIndex]=useState(0),[flags,setFlags]=useState<number[]>([]);
 const [answers,setAnswers]=useState<number[]>([]),[save,setSave]=useState(''),[show,setShow]=useState(false);
 const [modal,setModal]=useState(''),dialog=useRef<HTMLDialogElement>(null);
 const phase=data.state, active=phase==='exam',review=phase==='result',catalog=phase==='catalog';
 const bar=useRef<HTMLDivElement>(null),list=useRef<HTMLDivElement>(null),panel=useRef<HTMLElement>(null);
 const selectedCard=useRef<{index:number;scrollY:number}|null>(null);
 const preferredTest=useRef(0);
 const gen=useRef(0), queued=useRef(Promise.resolve()), version=useRef(0),values=useRef<number[]>([]), deadline=useRef(0);
 const locked=useRef(false), last=useRef('catalog'), timerExpired=useRef(false);
 const saveError=useRef(false);
 function change(newData:Snapshot){
  saveError.current=false;
  const url=new URL(location.href);
  if(newData.simulation){
   preferredTest.current=newData.simulation;
   url.searchParams.set('sim',String(newData.simulation));
  }
  else url.searchParams.delete('sim');
  if(url.href!==location.href)history.replaceState(null,'',url.href);
  gen.current++; queued.current=Promise.resolve();setModal('');setError('');setSave('');setData(newData);
  const markerKey='pm10-flags-'+newData.attempt;
  let stored:number[]=[];
  try{
   if(newData.state==='exam'){
    const raw=JSON.parse(sessionStorage.getItem(markerKey)||'[]');
    if(Array.isArray(raw))stored=raw.filter(i=>Number.isInteger(i)&&i>=0&&i<10);
   }else if(newData.state==='result'){sessionStorage.removeItem(markerKey)}
  }catch{}
  setFlags(stored);
  version.current=newData.version||0;values.current=newData.answers||[];setAnswers(values.current);
  timerExpired.current=false;deadline.current=performance.now()+Math.max(0,Number(newData.deadline)-Number(newData.server));
  setLeft(newData.deadline?Math.max(0,Math.ceil((deadline.current-performance.now())/1000)):840);
  const empty=values.current.indexOf(0);setIndex(empty<0?0:empty);
  window.scrollTo({top:0,behavior:'instant'});
 }
 async function run(action:string,args:Payload={}){
  if(locked.current)return;
  const ticket=gen.current;
  locked.current=true;setBusy(true);setError('');setModal('');last.current=action;
  try{
   if(action==='submit'||action==='logout'||action==='catalog')await queued.current;
   if(action==='catalog'&&active&&saveError.current){setError('network');return}
   if(ticket!==gen.current)return;
   const params=action==='submit'?{answers:values.current,version:version.current}:args;
   if(action==='logout')preferredTest.current=0;
   const r=await api.run(action,{simulation:data.simulation??1,...params,attempt:data.attempt});
   if(ticket!==gen.current)return;
   if(r.state==='invalidLogin'){setError('invalid');return}
   if(r.state==='conflict'){change({state:'conflict',simulation:data.simulation});return}
   if(!['guest','denied','device','exam','result','paused','ready','catalog'].includes(r.state))throw Error();
   change(r);
  }catch{
   if(ticket===gen.current)setError('network');
  }finally{locked.current=false;setBusy(false)}
 }
 useEffect(()=>{
   const initial=Number(new URLSearchParams(location.search).get('sim'));
   if(Number.isInteger(initial)&&initial>=1&&initial<=testCount){
    preferredTest.current=initial;
    void run('status',{simulation:initial});
   }
   else void run('catalog');
   const off=api.onLogout?.(()=>{change({state:'guest'})});
   return ()=>{off?.()};
 },[]);
 useEffect(()=>{
  if(!active&&phase!=='paused')return;
  function tick(){
   const remaining=Math.max(0, Math.ceil((deadline.current-performance.now())/1000));
   setLeft(remaining);
   if(remaining===0&&!timerExpired.current&&!locked.current){
    timerExpired.current=true;setModal('');void run('resume');
   }
  }
  const interval=setInterval(tick,250);
  function unload(e:BeforeUnloadEvent){if(save==='saving'||save==='failed'){e.preventDefault();e.returnValue=''}}
  function onOnline(){if(timerExpired.current)void run('resume');else if(save==='failed')persist()}
  function onBack(){if(!document.hidden){tick();if(!locked.current&&save!=='saving')void verify()}}
  async function verify(){
   const tickGen=gen.current;
   try {
    const res=await api.run('status',{simulation:data.simulation});
    if(tickGen!==gen.current)return;
    if(res.state==='paused'&&res.attempt===data.attempt){
     deadline.current=Math.min(deadline.current,performance.now()+res.deadline!-res.server!);tick()
    } else if(['denied','device','guest','result'].includes(res.state))change(res);
    else change({state:'conflict',simulation:data.simulation});
   } catch { /* Submissions and auto-save also check access. */ }
  }
  document.addEventListener('visibilitychange',onBack);window.addEventListener('online',onOnline);window.addEventListener('beforeunload',unload);
  return ()=>{clearInterval(interval);document.removeEventListener('visibilitychange',onBack);window.removeEventListener('online',onOnline);window.removeEventListener('beforeunload',unload)};
 },[phase,data.attempt,save]);
 useEffect(()=>{if(modal)dialog.current?.showModal();else dialog.current?.close()},[modal]);
 useEffect(()=>{
  if(!active||!bar.current||!list.current||!panel.current)return;
  const toolbar=bar.current, stack=list.current, navigation=panel.current;
  selectedCard.current=null;
  const cards=Array.from(stack.querySelectorAll<HTMLElement>('.paper'));
  let frame=0;
  function syncOffsets(){
   const height=toolbar.offsetHeight;
   // A sticky row above the questions takes up space. A sidebar does not.
   const row=navigation.offsetWidth===stack.offsetWidth&&getComputedStyle(navigation).position==='sticky';
   const offset=height+(row?navigation.offsetHeight:0)+14;
   toolbar.parentElement?.style.setProperty('--toolbar-height',height+'px');
   stack.style.setProperty('--question-offset',offset+'px');
   return offset;
  }
  let offset=syncOffsets(),width=window.innerWidth,previous=0,pastHeader=false;
  function measure(){
   frame=0;
   // Reflowing from one column to two changes the height of every preceding card.
   if(width!==window.innerWidth){
    width=window.innerWidth;
    offset=syncOffsets();
    if(pastHeader)cards[previous]?.scrollIntoView({block:'start',behavior:'instant'});
   }
   const line=offset+(window.innerHeight-offset)*0.3;
   let visible=0;
   for(let i=1;i<cards.length;i++){
    if(cards[i].getBoundingClientRect().top>line)break;
    visible=i;
   }
   if(window.scrollY+window.innerHeight>=document.documentElement.scrollHeight-2)visible=cards.length-1;
   // Two short questions can share the last screen. Honor an explicit jump until the next scroll.
   if(selectedCard.current && Math.abs(selectedCard.current.scrollY-window.scrollY)<2){
    visible=selectedCard.current.index;
   }else selectedCard.current=null;
   previous=visible;pastHeader=window.scrollY>0&&toolbar.getBoundingClientRect().top<=1;
   setIndex(visible);
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(measure)}
  measure();
  const firstBlank=data.answers?.indexOf(0)??-1;
  if(firstBlank>0)cards[firstBlank]?.scrollIntoView({block:'start',behavior:'instant'});
  const resize=new ResizeObserver(()=>{offset=syncOffsets();schedule()});
  resize.observe(toolbar);resize.observe(stack);resize.observe(navigation);
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule);
  return ()=>{
   cancelAnimationFrame(frame);resize.disconnect();
   window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);
  }
 },[active,data.attempt,data.answers]);
 function persist(){
  const ticket=gen.current, snapshot=values.current;
  setError('');setSave('saving');
  queued.current=queued.current.then(async()=>{
   if(ticket!==gen.current||snapshot!==values.current)return;
   try{
    const result=await api.run('save',{simulation:data.simulation,attempt:data.attempt,answers:snapshot,version:version.current});
    if(ticket!==gen.current)return;
    if(result.state!=='saved'){
     if(['guest','denied','device','result','conflict'].includes(result.state)){change(result.state==='conflict'?{...result,simulation:data.simulation}:result);return}
     throw Error()
    }
    version.current=result.version!;
    if(snapshot===values.current){saveError.current=false;setSave('saved')}
   }catch{if(ticket===gen.current && snapshot===values.current){saveError.current=true;setSave('failed')}}
  });
 }
 function answer(index:number,k:number){
  if(locked.current||!active||performance.now()>=deadline.current||values.current[index]===k)return;
  const a=values.current.slice();a[index]=k;values.current=a;setAnswers(a);persist()
 }
 function mark(index:number){
  const next=flags.includes(index)?flags.filter(i=>i!==index):[...flags,index];
  setFlags(next);
  try{sessionStorage.setItem('pm10-flags-'+data.attempt,JSON.stringify(next))}catch{}
 }
 function jump(i:number){
  document.getElementById('soal-'+(i+1))?.scrollIntoView({block:'start',behavior:'instant'});
  document.getElementById('prompt-'+(i+1))?.focus({preventScroll:true});
  selectedCard.current={index:i,scrollY:window.scrollY};
  setIndex(i);
 }
 function showNumbers(){
  window.scrollTo({top:0,behavior:'instant'});
  document.querySelector<HTMLElement>('nav button.here')?.focus({preventScroll:true});
 }
 function login(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const form=new FormData(e.currentTarget);
  void run('login',{email:form.get('email'),password:form.get('password')})
 }
 const admin=data.access_type==='admin';
 const loggedIn=['catalog','exam','ready','result','paused','device','denied'].includes(phase);
 return <>
 <header><div className="header"><a href={home} aria-label={t('home')}><img src="/assets/branding/manabigon-bulat.webp" alt="MANABIGON"/></a>
 <div className="tools">
 <label className="mb-language" translate="no"><span className="mb-globe" aria-hidden="true">◎</span><b aria-hidden="true">{lang.toUpperCase()}</b>
 <select aria-label={t('language')} title={t('language')} value={lang} onChange={e=>switchLanguage(e.target.value as Lang)}>
 {languages.map((l,i)=><option key={l} lang={l} value={l}>{names[i]}</option>)}</select></label>
 {loggedIn&&<button className="textbtn quit" aria-label={t('logout')} disabled={busy} onClick={()=>active?setModal('exit'):void run('logout')}><LogOut/><span>{t('logout')}</span></button>}</div></div></header>
 <main className={active?'taking':review?'report':catalog?'seriesPage':'welcome'}>
 {error&&<div className="error" role="alert">{t(error)} {error==='network'&&last.current!=='login'&&<button onClick={()=>active&&saveError.current?persist():void run(last.current==='logout'?'logout':active&&left&&last.current==='submit'?'submit':active?'resume':'catalog')} disabled={busy}>{t('again')}</button>}</div>}
 {catalog&&<Catalog data={data} lang={lang} preferred={preferredTest.current} busy={busy} open={simulation=>void run('status',{simulation})} refresh={()=>void run('catalog')}/>}
 {data.simulation&&loggedIn&&<div className="seriesNav">
 <button type="button" className="textbtn" disabled={busy} onClick={()=>active?setModal('catalog'):void run('catalog')}><ArrowLeft/>{t('allTests')}</button>
 <strong>{t('testName',code(data.simulation-1))}</strong>
 </div>}
 {!active&&!review&&!catalog&&<section className="hero">
 <div className="cover">
 <span className="eyebrow"><span className="sun"/>{data.simulation?'Tokutei Ginou 2':t('series',testCount)}</span>
 <h1>{t('title')}<br/>TG2 PM</h1><p>{t('field')}</p>
 <div className="metrics"><span><FileText/>{t('questions')}</span><span><Clock3/>{t('minutes')}</span></div>
 </div>
 <div className="access" aria-live="polite">
 <span className="tag"><LockKeyhole/>CBT PREMIUM</span>
 {phase==='loading'&&<h2>{t('checking')}</h2>}
 {phase==='guest'&&<><h2>{t('enter')}</h2><p>{t('premium')}</p>
 <form onSubmit={login}><label>{t('email')}<input required type="email" name="email" autoComplete="email" maxLength={254}/></label>
 <label>{t('password')}<span className="password"><input required type={show?'text':'password'} name="password" autoComplete="current-password" maxLength={128}/><button type="button" onClick={()=>setShow(!show)} aria-label={t(show?'hide':'show')}>{show?<EyeOff/>:<Eye/>}</button></span></label>
 <button className="primary wide" disabled={busy}>{t(busy?'checking':'login')}</button><a className="quiet" href={full+'#akun'}>{t('forgot')}</a></form></>}
 {phase==='denied'&&<><h2>{t('denied')}</h2><p>{t('deniedInfo')}</p><button className="primary wide" onClick={()=>void run('logout')} disabled={busy}>{t('switchUser')}</button></>}
 {phase==='device'&&<><h2>{t('device')}</h2><p>{t('deviceInfo')}</p><a href={full} className="primary wide">{t('manage')}</a></>}
 {phase==='conflict'&&<><h2>{t('conflict')}</h2><p>{t('reloadInfo')}</p><button className="primary wide" disabled={busy} onClick={()=>void run('resume')}>{t('reload')}</button></>}
 {(phase==='ready'||phase==='paused')&&<><h2>{t(phase==='ready'?'ready':'resume')}</h2>
 <div className="ok"><ShieldCheck/>{t(admin?'adminEnabled':'enabled')}</div>
 <p>{phase==='ready'?t('guide'):t('progress',tally(data.answers!))+' · '+t('keepTime')}</p>
 <p>{t('scroll')}</p>
 {phase==='paused'&&<div className="resumeclock"><Clock3/>{t('time')} {timeText(left)}</div>}
 <p>{t('reviewInfo')}</p>
 <button className="primary wide" disabled={busy} onClick={()=>void run(phase==='ready'?'start':'resume')}>{t(busy?'loading':phase==='ready'?'start':'resume')}</button>
 {phase==='ready'&&<small className="hint">{t('timerInfo')}</small>}</>}
 </div></section>}
 {active&&data.items&&<><div className="statusbar" ref={bar}>
 <button className="numbers" onClick={showNumbers} aria-label={t('question',index+1)+', '+t('list')}><Grid2X2/>{code(index)}/10</button>
 <span className="smalltitle">TG2 PM · {t('testName',code((data.simulation??1)-1))}</span>
 <div className="answerstatus"><strong>{t('progress',tally(answers))}</strong>
 <div className="saveline" role="status">{save==='saving'?t('saving'):save==='saved'?<><CircleCheck/>{t('saved')}</>:save==='failed'?<button onClick={persist} disabled={!left||busy}><CircleAlert/>{t('saveAgain')}</button>:''}</div></div>
 <div className={'timer '+(left<=120?'alert':'')} role="timer" aria-label={t('time')}><Clock3/>{timeText(left)}</div>
 <div className="progress"><i style={{width:tally(answers)*10+'%'}}/></div></div>
 <div className="examgrid">
 <aside ref={panel}><div className="navtitle"><b>{t('numbers')}</b><span>{tally(answers)}/10</span></div>
 <nav aria-label={t('list')}>{answers.map((a,i)=><button key={i} className={(a?'filled ':'')+(index===i?'here':'')} aria-current={index===i?'step':undefined} aria-label={t('question',i+1)+', '+t(a?'answered':'empty')+(flags.includes(i)?', '+t('marked'):'')} onClick={()=>jump(i)}>{i+1}{flags.includes(i)&&<i/>}</button>)}</nav>
 <div className="legend"><span><i/>{t('answered')}</span><span><i/>{t('marked')}</span></div>
 <button className="secondary wide" disabled={busy||!left} onClick={()=>setModal('finish')}>{t('finish')}</button></aside>
 <div className="questionlist" ref={list}>
 {data.items.map((q,i)=><section className="paper" key={i} id={'soal-'+(i+1)}>
 <div className="paperhead"><span className="eyebrow">{t('question',code(i))} <i/> {t(i<7?'theory':'practice')} · {t('points',q.points)}</span>
 <button aria-pressed={flags.includes(i)} className="textbtn mark" onClick={()=>mark(i)}><Bookmark/>{t(flags.includes(i)?'marked':'mark')}</button></div>
 <div role="group" aria-labelledby={'prompt-'+(i+1)}>
 <h2 id={'prompt-'+(i+1)} lang="ja" tabIndex={-1}>{q.jp}</h2>
 <Illustration q={q} alt={t("picture")}/>
 <div className="options">{q.options.map((txt,k)=><button key={k} className="choice" onClick={()=>answer(i,k+1)} disabled={busy||!left} aria-pressed={answers[i]===k+1}><span>{letters[k]}</span><span lang="ja">{txt}</span>{answers[i]===k+1&&<Check/>}</button>)}</div>
 </div></section>)}
 <div className="bottom"><button className="secondary" onClick={showNumbers}><Grid2X2/>{t('list')}</button>
 <button disabled={busy||!left} className="primary" onClick={()=>setModal('finish')}><ClipboardCheck/>{t('finish')}</button></div>
 {(!left||busy)&&<p role="status">{t(left?'busy':'checkingResult')}</p>}
 </div></div></>}
 {review&&<Summary lang={lang} data={data} busy={busy} retry={()=>setModal('retry')}/>}
 {admin&&<small className="hint">{t('adminMode')} · TG2 PM</small>}
 </main>
 <dialog ref={dialog} onCancel={()=>setModal('')} aria-labelledby="confirmTitle">
 <div className="dialogbody">{modal==='exit'?<LogOut/>:modal==='retry'?<Award/>:<BookOpen/>}
 <h2 id="confirmTitle">{t(modal==='catalog'?'backPrompt':modal==='exit'?'logoutAsk':modal==='retry'?'retryAsk':'submitAsk')}</h2>
 {modal==='catalog'?<p>{t('backInfo')}</p>:modal==='exit'?<p>{t('logoutInfo')}</p>:modal==='retry'?<p>{t('retryInfo')}</p>:<><p>{t('progress',tally(answers))} {10-tally(answers)>0&&t('unanswered',10-tally(answers))} {flags.length>0&&t('flagged',flags.length)}</p><p>{t('noChange')}</p></>}
 <div className="bottom"><button className="secondary" onClick={()=>setModal('')}>{t('back')}</button><button className="primary" disabled={busy} onClick={()=>void run(modal==='catalog'?'catalog':modal==='exit'?'logout':modal==='retry'?'retry':'submit')}>{t(modal==='catalog'?'allTests':modal==='exit'?'logout':modal==='retry'?'restart':'submit')}</button></div>
 </div></dialog>
 </>
}
