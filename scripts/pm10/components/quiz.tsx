"use client";
import {useState, useEffect, useRef, type FormEvent} from 'react';
import {Clock3, CircleCheck, LockKeyhole, LogOut, BookOpen, FileText, Bookmark, Grid2X2, ChevronRight, Check, CircleAlert, Eye, EyeOff, RotateCcw,  ClipboardCheck, ShieldCheck, Award} from 'lucide-react';

import {currentLanguage,storageKey,languages,names,translator,type Lang,type Label} from './locale';
type Item={jp:string,options:string[],pic:string,points:number,id:string,translated:string[],key:number,why:string};
type Snapshot={state:string;access_type?:'paid'|'admin';attempt?:string;deadline?:number;answers?:number[];version?:number;server?:number;expired?:boolean;score?:number;items?:Item[];translations?:Partial<Record<Lang,Record<string,string>>>};
type Payload=Record<string,unknown>;
export type Connection={run:(action:string,data?:Payload)=>Promise<Snapshot>;onLogout?:(cb:()=>void)=>()=>void};
const letters='ABCD';
function timeText(t:number){return [Math.floor(t/60),t%60].map(n=>String(n).padStart(2,'0')).join(':')}
const tally=(a:number[])=>a.filter(Boolean).length;
const code=(i:number)=>String(i+1).padStart(2,'0');
const home='https://manabigon.com/';
const full=home+'simulasi-cbt-tg2-pm.html?mode=premium';
function Illustration({q,alt}:{q:Item,alt:string}){
 return q.pic?<img className="figure" src={q.pic} alt={alt}/>:null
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
 const phase=data.state, active=phase==='exam',review=phase==='result';
 const bar=useRef<HTMLDivElement>(null),list=useRef<HTMLDivElement>(null);
 const gen=useRef(0), queued=useRef(Promise.resolve()), version=useRef(0),values=useRef<number[]>([]), deadline=useRef(0);
 const locked=useRef(false), last=useRef('status'), timerExpired=useRef(false);
 function change(newData:Snapshot){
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
  if(newData.state==='exam'||newData.state==='result'||newData.state==='guest')window.scrollTo({top:0});
 }
 async function run(action:string,args:Payload={}){
  if(locked.current)return;
  const ticket=gen.current;
  locked.current=true;setBusy(true);setError('');setModal('');last.current=action;
  try{
   if(action==='submit'||action==='logout')await queued.current;
   if(ticket!==gen.current)return;
   const params=action==='submit'?{answers:values.current,version:version.current}:args;
   const r=await api.run(action,{...params,attempt:data.attempt});
   if(ticket!==gen.current)return;
   if(r.state==='invalidLogin'){setError('invalid');return}
   if(r.state==='conflict'){change({state:'conflict'});return}
   if(!['guest','denied','device','exam','result','paused','ready'].includes(r.state))throw Error();
   change(r);
  }catch{
   if(ticket===gen.current)setError('network');
  }finally{locked.current=false;setBusy(false)}
 }
 useEffect(()=>{
   void run('status');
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
    const res=await api.run('status');
    if(tickGen!==gen.current)return;
    if(res.state==='paused'&&res.attempt===data.attempt){
     deadline.current=Math.min(deadline.current,performance.now()+res.deadline!-res.server!);tick()
    } else if(['denied','device','guest','result'].includes(res.state))change(res);
    else change({state:'conflict'});
   } catch { /* Submissions and auto-save also check access. */ }
  }
  document.addEventListener('visibilitychange',onBack);window.addEventListener('online',onOnline);window.addEventListener('beforeunload',unload);
  return ()=>{clearInterval(interval);document.removeEventListener('visibilitychange',onBack);window.removeEventListener('online',onOnline);window.removeEventListener('beforeunload',unload)};
 },[phase,data.attempt,save]);
 useEffect(()=>{if(modal)dialog.current?.showModal();else dialog.current?.close()},[modal]);
 useEffect(()=>{
  if(!active||!bar.current||!list.current)return;
  const toolbar=bar.current, stack=list.current;
  const cards=Array.from(stack.querySelectorAll<HTMLElement>('.paper'));
  let frame=0;
  function measure(){
   frame=0;
   const offset=toolbar.offsetHeight+14;
   stack.style.setProperty('--question-offset',offset+'px');
   const line=offset+(window.innerHeight-offset)*0.3;
   let visible=0;
   for(let i=1;i<cards.length;i++){
    if(cards[i].getBoundingClientRect().top>line)break;
    visible=i;
   }
   if(window.scrollY+window.innerHeight>=document.documentElement.scrollHeight-2)visible=cards.length-1;
   setIndex(visible);
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(measure)}
  measure();
  const firstBlank=data.answers?.indexOf(0)??-1;
  if(firstBlank>0)cards[firstBlank]?.scrollIntoView({block:'start',behavior:'instant'});
  const resize=new ResizeObserver(schedule);
  resize.observe(toolbar);resize.observe(stack);
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule);
  return ()=>{
   cancelAnimationFrame(frame);resize.disconnect();
   window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);
  }
 },[active,data.attempt,data.answers]);
 function persist(){
  const ticket=gen.current, snapshot=values.current;
  setSave('saving');
  queued.current=queued.current.then(async()=>{
   if(ticket!==gen.current||snapshot!==values.current)return;
   try{
    const result=await api.run('save',{attempt:data.attempt,answers:snapshot,version:version.current});
    if(ticket!==gen.current)return;
    if(result.state!=='saved'){
     if(['guest','denied','device','result','conflict'].includes(result.state)){change(result);return}
     throw Error()
    }
    version.current=result.version!;
    if(snapshot===values.current)setSave('saved');
   }catch{if(ticket===gen.current && snapshot===values.current)setSave('failed')}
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
 const loggedIn=['exam','ready','result','paused','device','denied'].includes(phase);
 return <>
 <header><div className="header"><a href={home} aria-label={t('home')}><img src="/assets/branding/manabigon-bulat.webp" alt="MANABIGON"/></a>
 <div className="tools">
 <label className="mb-language" translate="no"><span className="mb-globe" aria-hidden="true">◎</span><b aria-hidden="true">{lang.toUpperCase()}</b>
 <select aria-label={t('language')} title={t('language')} value={lang} onChange={e=>switchLanguage(e.target.value as Lang)}>
 {languages.map((l,i)=><option key={l} lang={l} value={l}>{names[i]}</option>)}</select></label>
 {loggedIn&&<button className="textbtn quit" aria-label={t('logout')} disabled={busy} onClick={()=>active?setModal('exit'):void run('logout')}><LogOut/><span>{t('logout')}</span></button>}</div></div></header>
 <main className={active?'taking':review?'report':'welcome'}>
 {error&&<div className="error" role="alert">{t(error)} {error==='network'&&last.current!=='login'&&<button onClick={()=>void run(last.current==='logout'?'logout':active&&left&&last.current==='submit'?'submit':active?'resume':'status')} disabled={busy}>{t('again')}</button>}</div>}
 {!active&&!review&&<section className="hero">
 <div className="cover">
 <span className="eyebrow"><span className="sun"/>Tokutei Ginou 2</span>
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
 <span className="smalltitle">{admin?t('adminMode'):'CBT Premium'} · TG2 PM</span>
 <div className="answerstatus"><strong>{t('progress',tally(answers))}</strong>
 <div className="saveline" role="status">{save==='saving'?t('saving'):save==='saved'?<><CircleCheck/>{t('saved')}</>:save==='failed'?<button onClick={persist} disabled={!left||busy}><CircleAlert/>{t('saveAgain')}</button>:''}</div></div>
 <div className={'timer '+(left<=120?'alert':'')} role="timer" aria-label={t('time')}><Clock3/>{timeText(left)}</div>
 <div className="progress"><i style={{width:tally(answers)*10+'%'}}/></div></div>
 <div className="examgrid">
 <aside><div className="navtitle"><b>{t('numbers')}</b><span>{tally(answers)}/10</span></div>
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
 </main>
 <footer><div><span>© MANABIGON</span><span>{admin?t('adminMode'):'CBT Premium'} · TG2 PM</span></div></footer>
 <dialog ref={dialog} onCancel={()=>setModal('')} aria-labelledby="confirmTitle">
 <div className="dialogbody">{modal==='exit'?<LogOut/>:modal==='retry'?<Award/>:<BookOpen/>}
 <h2 id="confirmTitle">{t(modal==='exit'?'logoutAsk':modal==='retry'?'retryAsk':'submitAsk')}</h2>
 {modal==='exit'?<p>{t('logoutInfo')}</p>:modal==='retry'?<p>{t('retryInfo')}</p>:<><p>{t('progress',tally(answers))} {10-tally(answers)>0&&t('unanswered',10-tally(answers))} {flags.length>0&&t('flagged',flags.length)}</p><p>{t('noChange')}</p></>}
 <div className="bottom"><button className="secondary" onClick={()=>setModal('')}>{t('back')}</button><button className="primary" disabled={busy} onClick={()=>void run(modal==='exit'?'logout':modal==='retry'?'retry':'submit')}>{t(modal==='exit'?'logout':modal==='retry'?'restart':'submit')}</button></div>
 </div></dialog>
 </>
}
