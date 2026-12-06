from pathlib import Path
import json,collections,subprocess
from lxml import html
root=Path.cwd()
code="""const d=await import('data:text/javascript;base64,'+Buffer.from((await import('node:fs')).readFileSync('assets/jlpt/kanji-level-index.js')).toString('base64'));const result={};for(const [lv,groups] of Object.entries(d.kanjiLevelIndex)){result[lv]=[...Object.entries(groups),[lv,d.kanjiEnrichmentIndex[lv]]].flatMap(([s,ids])=>ids.map(id=>({s,id})));}console.log(JSON.stringify(result))"""
index=json.loads(subprocess.check_output(['node','--input-type=module','-e',code]))

audio=json.load(open(root/'dist/assets/jlpt/audio/manabigon-n5-bab5/index.json'))
rows={};legacy={}
for level in ['n5','n4','n3','n2','n1']:
 legacy[level]={}
 for f in (root/'jlpt'/level).glob('*.html'):
  for card in html.parse(str(f)).xpath('//article[starts-with(@id,"kartu-")]'):
   def get(sel):
    matches=card.xpath('.//*[contains(concat(" ", normalize-space(@class), " "), " '+sel.split('.')[-1]+' ")]');return matches[0].text_content().strip() if matches else ''
   num=int(card.attrib['id'].split('-')[1])
   term,reading=get('.reveal.word'),get('.reveal.reading')
   ss=[];kk=[]
   for line in card.xpath('.//*[contains(concat(" ", @class, " ")," japanese ")]'):
    s=html.fromstring(html.tostring(line));k=html.fromstring(html.tostring(line))
    for label in s.xpath('.//*[@data-speaker]|.//rt|.//rp'):label.drop_tree()
    for label in k.xpath('.//*[@data-speaker]'):label.drop_tree()
    for rub in k.xpath('.//ruby'):
     reading_text=''.join(x.text_content() for x in rub.xpath('.//rt'));rub.clear(keep_tail=True);rub.text=reading_text
    ss.append(s.text_content().strip());kk.append(k.text_content().strip())
   legacy[level][num]=(term,reading,'\n'.join(ss),'\n'.join(kk))
 decks=json.load(open(root/f'assets/jlpt/kanji-tambahan-{level}.json'))
 for n,d in decks.items():
  e=d.get('example'); 
  if e: legacy[level][int(n)]=(e['word'],e['reading'],''.join(i if isinstance(i,str) else i[0] for i in e['segments']),''.join(i if isinstance(i,str) else i[1] for i in e['segments']))
for level in ['n5','n4','n3','n2','n1']:
 for n,z in enumerate(index[level]):
  k=(level,1+n//25,1+n%25,z['s'],z['id']);rows[k]=legacy[z['s']][z['id']]
q={}; stats=collections.Counter()
for (level,ch,pos,s,n),(t,r,st,sr) in rows.items():
 for kind,txt,kana in [('vocabulary',t,r),('sentence',st,sr)]:
  if not txt or not kana:continue
  key=json.dumps([txt,kana],ensure_ascii=False,separators=(',',':')) if kind=='vocabulary' else txt
  if key in audio['words' if kind=='vocabulary' else 'sentences']:stats[(level,'ready')]+=1;continue
  stats[(level,'needed')]+=1
  if s=='n1' and 3139<=n<=3238:continue
  if (kind,key) not in q:q[(kind,key)]=[f'{s}-{n}-{kind}',txt,kana]
json.dump(list(q.values()),open('remaining.json','w'),ensure_ascii=False);print(stats,len(q))
