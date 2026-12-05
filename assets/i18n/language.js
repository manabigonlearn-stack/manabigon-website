(() => {
  'use strict';
  if (window.ManabigonLanguage) return;
  const names = {id: 'Bahasa Indonesia', en: 'English', ja: '日本語', my: 'မြန်မာဘာသာ', th: 'ภาษาไทย'};
  const labels = {id:'Pilih bahasa', en:'Choose language', ja:'言語を選択', my:'ဘာသာစကား ရွေးချယ်ရန်', th:'เลือกภาษา'};
  const loadErrors = {id:'Bahasa belum dapat dimuat.', en:'Could not load the translation.', ja:'翻訳を読み込めませんでした。', my:'ဘာသာပြန်ချက်ကို ဖွင့်မရပါ။', th:'โหลดคำแปลไม่สำเร็จ'};
  const retries = {id:'Coba lagi', en:'Retry', ja:'再試行', my:'ပြန်ကြိုးစားပါ', th:'ลองอีกครั้ง'};
  const originalNotice = {
    en:'Some text in this review is available in Indonesian only.',
    ja:'この解説の一部はインドネシア語で表示しています。',
    my:'ဤသုံးသပ်ချက်ရှိ စာသားအချို့ကို အင်ဒိုနီးရှားဘာသာဖြင့်သာ ဖော်ပြထားပါသည်။',
    th:'ข้อความบางส่วนในผลสอบนี้มีเฉพาะภาษาอินโดนีเซีย'
  };
  const sourceLabels = {
    id: 'Lihat arti dan pembahasan asli',
    en: 'View the original Indonesian text',
    ja: 'インドネシア語の原文を見る',
    my: 'မူရင်း အင်ဒိုနီးရှားစာသားကို ကြည့်ရန်',
    th: 'ดูข้อความต้นฉบับภาษาอินโดนีเซีย'
  };
  const reviewNotes = {
    en: 'These translations are machine-assisted. The original Indonesian text is available under each explanation.',
    ja: '翻訳には機械翻訳を使用しています。各解説の下からインドネシア語の原文を確認できます。',
    my: 'ဤဘာသာပြန်ချက်များကို စက်ဘာသာပြန်အကူအညီဖြင့် ပြုစုထားပါသည်။ ရှင်းလင်းချက်တစ်ခုစီအောက်တွင် မူရင်း အင်ဒိုနီးရှားစာသားကို ကြည့်နိုင်ပါသည်။',
    th: 'คำแปลนี้ใช้เครื่องมือแปลช่วย คุณสามารถดูต้นฉบับภาษาอินโดนีเซียใต้คำอธิบายแต่ละข้อได้'
  };
  const key = 'manabigon-language';
  const norm = value => value.replace(/\s+/g,' ').trim();
  const supported = lang => Object.hasOwn(names,lang);
  const cached = new Map(), roots = new Set(), activeBundles = new Set(['site']);
  const originals = new WeakMap(), attributeOriginals = new WeakMap();
  const studyRoots = new WeakMap();
  const readingGuides = new Map();
  const jlptLevel = location.pathname.match(/^\/jlpt\/(n[1-5])\//i)?.[1].toLowerCase();
  const jlptBundle = jlptLevel && (document.documentElement.dataset.kanjiBundle || 'kanji-' + jlptLevel);
  const attrNames = ['aria-label','placeholder','alt','title'];
  const skipSelector = 'script,style,noscript,svg,textarea,input,[contenteditable="true"],[translate="no"],[data-mb-guide-rendered],[lang="ja"]:not(html),[lang="ja-Latn"],.mb-language,.cbt-question-text';
  const pending = new Set();
  let lang='id', wanted='id', persistChoice=false, generation=0, catalogs=new Map(), patterns=[], review=null, frame=0;
  let selector, badge, errorBox, errorText, retryButton, retryAction;
  function readLanguage() {
    try { const v=localStorage.getItem(key); return supported(v) ? v : 'id'; } catch { return 'id'; }
  }
  function fetchJSON(url) {
    if (!cached.has(url)) cached.set(url,fetch(url).then(r=>{
      if (!r.ok) throw Error('Language data unavailable');
      return r.json();
    }).catch(e=>{cached.delete(url);throw e;}));
    return cached.get(url);
  }
  function escapeRegex(s) {return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
  function compilePatterns(rows,locale) {
    return rows.filter(row=>row[locale]).map(row=>{
      const ids=[];
      const fragments=row.source.split(/(\{\d+\})/g).map(s=>{
        if (!/^\{\d+\}$/.test(s)) return escapeRegex(s);
        ids.push(s); return '(.+?)';
      });
      return {re:new RegExp('^'+fragments.join('')+'$'),ids,format:row[locale]};
    });
  }
  function lookup(s,extra) {
    if (extra && Object.hasOwn(extra,s)) return extra[s];
    const site=catalogs.get('site');
    return site && Object.hasOwn(site,s) ? site[s] : null;
  }
  function translate(value,extra=null,depth=0) {
    if (lang==='id' || !value || !value.trim()) return value;
    const s=norm(value), hit=lookup(s,extra);
    let result=hit;
    if (result===null && depth<2 && s.length<3000 && /[A-Za-z]/.test(s)) {
      for (const p of patterns) {
        const match=p.re.exec(s);
        if (!match) continue;
        const values={};
        p.ids.forEach((token,i)=>{values[token]=translate(match[i+1],extra,depth+1);});
        result=p.format.replace(/\{\d+\}/g,t=>values[t]??t);
        break;
      }
    }
    if (result===null) return value;
    return (value.match(/^\s*/)[0]||'')+result+(value.match(/\s*$/)[0]||'');
  }
  function privateMap(node) {
    return review && review.data && review.anchor.isConnected && review.container.contains(node) ? review.data : null;
  }
  function updateText(node) {
    const el=node.parentElement;
    if (!el || el.closest(skipSelector)) return;
    let record=originals.get(node);
    if (!record || node.data!==record.rendered) {
      record={source:node.data,rendered:node.data};originals.set(node,record);
    }
    let dictionary=privateMap(node);
    if (!dictionary && el.closest('.meaning,.kanji-meaning,.card .translation')) {
      const bundle=studyRoots.get(el.getRootNode()) || el.closest('.card[data-kanji-bundle]')?.dataset.kanjiBundle || jlptBundle;
      dictionary=catalogs.get(bundle);
    }
    const value=translate(record.source,dictionary);
    if (value!==node.data) {
      if (el.tagName==='OPTION' && !el.hasAttribute('value')) el.value=el.text;
      record.rendered=value;node.data=value;
    }
  }
  function updateAttrs(el) {
    if (el.closest('[translate="no"],.mb-language,svg,script,style')) return;
    for (const name of attrNames) {
      if (!el.hasAttribute(name)) continue;
      let records=attributeOriginals.get(el);
      if (!records) { records={}; attributeOriginals.set(el,records); }
      const now=el.getAttribute(name);
      if (!records[name] || now!==records[name].rendered) records[name]={source:now,rendered:now};
      const value=translate(records[name].source);
      if (now!==value) {records[name].rendered=value;el.setAttribute(name,value);}
    }
  }
  function scan(node) {
    if (node.nodeType===Node.TEXT_NODE) {updateText(node);return;}
    if (node.nodeType===Node.ELEMENT_NODE) {updateAttrs(node);if(node.matches(skipSelector))return;}
    const walker=document.createTreeWalker(node,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
      acceptNode(child){return child.nodeType===Node.ELEMENT_NODE && child.matches('script,style,noscript,svg,textarea,[translate="no"],.mb-language')
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;}
    });
    while(walker.nextNode()) {
      const item=walker.currentNode;
      if(item.nodeType===Node.TEXT_NODE) updateText(item); else updateAttrs(item);
    }
  }
  function flush() {
    frame=0;
    for(const node of pending) if(node.isConnected) scan(node);
    pending.clear();
  }
  function observe(root) {
    if(roots.has(root))return;
    roots.add(root);
    const obs=new MutationObserver(changes=>{
      for(const change of changes) {
        if(change.type==='childList') change.addedNodes.forEach(node=>{if(node.nodeType===1 || node.nodeType===3)pending.add(node);});
        else pending.add(change.target);
      }
      if(!frame){frame=1;queueMicrotask(flush);}
    });
    obs.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrNames});
    if(lang!=='id')scan(root);
  }
  function error(messageLocale, retry) {
    if(!errorBox)return;
    errorText.textContent=loadErrors[messageLocale];
    retryButton.textContent=retries[messageLocale];retryAction=retry;errorBox.hidden=false;
  }
  function collectReadingGuides() {
    for (const p of document.querySelectorAll('details.guide > p')) {
      const parts = [...p.childNodes], examples = [...p.children];
      if (!examples.length || examples.some(el => !el.matches('span[lang],i[lang],b'))) continue;
      const source = norm(parts.map(node => node.nodeType === Node.TEXT_NODE
        ? node.data : '{' + (examples.indexOf(node) + 1) + '}').join(''));
      readingGuides.set(p, {source, parts, examples});
    }
  }
  function renderReadingGuides() {
    for (const [p, guide] of readingGuides) {
      const template = catalogs.get('site')?.[guide.source];
      if (!template) {
        if (p.hasAttribute('data-mb-guide-rendered')) {
          p.removeAttribute('data-mb-guide-rendered');
          p.replaceChildren(...guide.parts);
        }
        continue;
      }
      if (p.getAttribute('data-mb-guide-rendered') === lang) continue;
      const nodes = template.split(/(\{\d+\})/g).filter(Boolean).map(part =>
        /^\{\d+\}$/.test(part) ? guide.examples[Number(part.slice(1, -1)) - 1] : part);
      p.setAttribute('data-mb-guide-rendered', lang);
      p.replaceChildren(...nodes);
    }
  }
  function apply() {
    document.documentElement.lang=lang;
    if(selector){selector.value=lang;selector.setAttribute('aria-label',labels[lang]);selector.title=labels[lang];badge.textContent=lang.toUpperCase();}
    if (review) updateSourceLabels(review.container);
    renderReadingGuides();
    for(const root of roots)scan(root);
    document.dispatchEvent(new CustomEvent('mb-language-change',{detail:{lang}}));
  }
  async function choose(next,persist=true) {
    if(!supported(next))return;
    wanted=next;persistChoice=persist;const ticket=++generation;
    if(errorBox)errorBox.hidden=true;
    try{
      const files=[...activeBundles];
      const loaded=next==='id'?[]:await Promise.all(files.map(n=>fetchJSON('/assets/i18n/'+next+'/'+n+'.json')));
      const forms=next==='id'?[]:await fetchJSON('/assets/i18n/patterns.json');
      if(ticket!==generation)return;
      catalogs=new Map(files.map((file,i)=>[file,loaded[i]]));patterns=compilePatterns(forms,next);lang=next;
      if(review){review.data=null;review.notice?.remove();}
      if(persist)try{localStorage.setItem(key,next);}catch{}
      apply();loadReview();
    }catch{
      if(ticket!==generation)return;
      if(selector)selector.value=lang;error(next,()=>choose(next,persist));
    }
  }
  function updateSourceLabels(container) {
    const note=container.querySelector('.cbt-translation-note');
    if (note) {
      note.textContent=reviewNotes[lang] || '';
      note.hidden=lang==='id';
      note.lang=lang;
    }
    for (const label of container.querySelectorAll('.cbt-source-text > summary')) {
      label.textContent=sourceLabels[lang];
      label.lang=lang;
    }
  }
  function attachOriginalText(container) {
    const note=document.createElement('p');
    note.className='cbt-translation-note';
    note.setAttribute('translate','no');
    container.firstElementChild?.after(note);
    for (const explanation of container.querySelectorAll('.cbt-explanation')) {
      const translation=explanation.parentElement.querySelector('.cbt-translation');
      const details=document.createElement('details');
      details.className='cbt-source-text';
      details.setAttribute('translate','no');
      const summary=document.createElement('summary');
      details.append(summary);
      // Capture the source before a language change can replace the text nodes.
      const sourceText=el=>originals.get(el.firstChild)?.source ?? el.textContent;
      const meaning=translation?.querySelector('p');
      const options=translation ? [...translation.querySelectorAll('li')].map(sourceText) : [];
      const paragraphs=[meaning && sourceText(meaning),
        options.map((value,i)=>String.fromCharCode(65+i)+'. '+value).join('\n'),
        ...[...explanation.querySelectorAll(':scope > p')].map(sourceText)].filter(Boolean);
      details.addEventListener('toggle',()=>{
        if (!details.open || details.childElementCount>1) return;
        for (const text of paragraphs) {
          const p=document.createElement('p');
          p.lang='id';p.textContent=text;details.append(p);
        }
      });
      explanation.append(details);
    }
    updateSourceLabels(container);
  }
  async function loadReview() {
    const state=review,selected=lang;
    if (!state || selected==='id' || !state.anchor.isConnected || !state.valid()) return;
    const req=++state.request;
    try {
      let data=state.translations.get(selected);
      if (!data) {
        data=await state.load(selected);
        if (state!==review || !state.valid()) return;
        state.translations.set(selected,data);
      }
      if (state!==review || req!==state.request || selected!==lang || !state.anchor.isConnected || !state.valid()) return;
      state.data=Object.fromEntries(Object.entries(data||{}).map(([k,v])=>[norm(k),v]));
      scan(state.container);
      const sections = state.container.querySelectorAll('.cbt-explanation p:not(.cbt-reference), .cbt-translation p, .cbt-translation li');
      const missing = Array.from(sections).some(el => {
        const raw = originals.get(el.firstChild)?.source;
        return raw && /[A-Za-z]{2}/.test(raw) && lookup(norm(raw),state.data)===null;
      });
      state.notice?.remove();
      if (missing) {
        state.notice=document.createElement('p');
        state.notice.setAttribute('translate','no');
        state.notice.setAttribute('role','status');
        state.notice.textContent=originalNotice[selected];
        state.container.firstElementChild?.after(state.notice);
      }
    }catch{
      if(state===review && state.valid() && req===state.request && selected===lang) error(lang,loadReview);
    }
  }
  function addBundle(name) {
    if(!name || activeBundles.has(name)) return;
    activeBundles.add(name);if(wanted!=='id')choose(wanted,persistChoice);
  }
  async function kanjiExampleLanguages(example, bundle) {
    const translation = [...example.querySelectorAll('p.translation')].map(line => [...line.childNodes].map(node => {
      if (node.nodeType === Node.ELEMENT_NODE && node.matches('[data-speaker]')) {
        return {speaker: node.textContent};
      }
      return {text: originals.get(node)?.source ?? node.textContent};
    }));
    const resolve = (line, dictionary) => {
      const parts = line.map(({speaker, text}) => {
        if (speaker !== undefined) return speaker;
        const key = norm(text);
        if (!dictionary || !key) return text;
        if (!Object.hasOwn(dictionary, key)) return null;
        return text.match(/^\s*/)[0] + dictionary[key] + text.match(/\s*$/)[0];
      });
      return parts.includes(null) ? null : parts.join('').trim();
    };
    const join = lines => lines.length && !lines.includes(null) ? lines.join('\n') : '';
    const result = {
      id: join(translation.map(line => resolve(line))),
      ja: join([...example.querySelectorAll('p.japanese')].map(line => {
        const copy = line.cloneNode(true);
        copy.querySelectorAll('rt, rp').forEach(annotation => annotation.remove());
        return copy.textContent.trim();
      })),
    };
    await Promise.all(['en', 'my', 'th'].map(async locale => {
      const dictionary = await fetchJSON('/assets/i18n/' + locale + '/' + bundle + '.json');
      result[locale] = join(translation.map(line => resolve(line, dictionary)));
    }));
    return result;
  }
  window.ManabigonLanguage={
    t:translate,get locale(){return lang;},
    kanjiExampleLanguages,
    studyMeaning(deck,source){return translate(source,catalogs.get('vocab-'+deck));},
    observeStudy(root,deck){
      const bundle='vocab-'+deck;
      studyRoots.set(root,bundle);
      observe(root);root.addEventListener('mb-study-open',()=>addBundle(bundle));
    },
    bindReview(container,load,valid){
      review={container,anchor:container.firstElementChild,load,valid,request:0,data:null,translations:new Map()};
      attachOriginalText(container);
      loadReview();
    },
    clearReview(){review=null;}
  };
  function registerKanjiBundles() {
    const oldCount=activeBundles.size;
    for (const card of document.querySelectorAll('.card[data-kanji-bundle]')) {
      activeBundles.add(card.dataset.kanjiBundle);
    }
    return activeBundles.size!==oldCount;
  }
  function start() {
    const bar=document.querySelector('header .bar, header .wrap') || document.querySelector('header');
    if (!bar)return;
    const box=document.createElement('div');box.className='mb-language';box.setAttribute('translate','no');
    const slot=bar.querySelector('.home-actions')||bar;
    const before=slot===bar?slot.querySelector(':scope > nav,:scope > .navcta,:scope > .jlpt-link'):slot.firstChild;
    slot.insertBefore(box,before);
    box.innerHTML='<span class="mb-globe" aria-hidden="true">◎</span><b aria-hidden="true"></b><select></select><div class="mb-locale-error" role="status" hidden><span></span> <button type="button"></button></div>';
    selector=box.querySelector('select');badge=box.querySelector('b');errorBox=box.querySelector('.mb-locale-error');errorText=errorBox.querySelector('span');retryButton=errorBox.querySelector('button');
    retryButton.onclick=()=>{errorBox.hidden=true;retryAction?.();};
    for(const [v,label] of Object.entries(names)){const option=new Option(label,v);option.lang=v;selector.add(option);}
    selector.onchange=()=>choose(selector.value);
    if(jlptBundle){
      activeBundles.add(jlptBundle);
      collectReadingGuides();
      registerKanjiBundles();
      document.addEventListener('mb-jlpt-deck-ready',()=>{
        if(registerKanjiBundles() && wanted!=='id')choose(wanted,persistChoice);
      });
    }
    observe(document.head);observe(document.body);
    apply();choose(readLanguage(),false);
    if (slot === bar && !document.documentElement.classList.contains('exam-page')) {
      import('/assets/branding/header.js').then(({fitHeaderLinks}) => fitHeaderLinks(bar));
    }
    window.addEventListener('storage',e=>{if(e.key===key)choose(readLanguage(),false);});
  }
  document.dispatchEvent(new Event('mb-language-ready'));
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
