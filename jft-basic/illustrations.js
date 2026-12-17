// Original inline SVG illustrations for MANABIGON JFT practice.
// No official test graphics are reused. Visible text is limited to natural signs/numerals.
const navy="#254052", blue="#2978ac", teal="#2a877a", cream="#fff7e5", paper="#f5f7fa", gray="#8095a5", orange="#e99151", red="#c95651", gold="#f2c15c";
const rect=(x,y,w,h,fill,rx=0,stroke=navy,sw=2.6)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
const circle=(x,y,r,fill,stroke=navy,sw=2.6)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
const path=(d,fill="none",stroke=navy,sw=2.6)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
const translate=(x,y,s,inside)=>`<g transform="translate(${x} ${y}) scale(${s})">${inside}</g>`;
const label=(x,y,s,size=21,fill=navy)=>`<text x="${x}" y="${y}" font-family="system-ui, sans-serif" font-weight="750" font-size="${size}" text-anchor="middle" fill="${fill}">${esc(s)}</text>`;
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const person=(color=blue)=>circle(0,0,8,"#efbc93")+path("M-10 12 Q0 6 10 12 L11 34 H-11 Z",color)+path("M-8 34L-9 51M8 34L9 51M-10 14L-17 26M10 14L17 25","none",navy,3.8);
const books=(s=1)=>translate(0,0,s,rect(0,3,10,26,red,1)+rect(10,7,10,22,gold,1)+rect(21,0,11,29,teal,1)+path("M4 9H7 M14 14H17 M25 6H29","none",cream,1.7));
const trainFront=()=>rect(0,0,29,25,blue,5)+rect(5,5,19,8,cream,2)+circle(7,19,2,cream)+circle(22,19,2,cream)+path("M5 26L0 31 M24 26l5 5","none",navy,2);
const library=(inside=false,station=false)=>{
 if(inside){return rect(24,16,130,82,"#e4eef2",5)+rect(31,25,44,60,"#ad835e",2)+rect(104,25,43,60,"#ad835e",2)+translate(36,31,1,books())+translate(109,31,1,books())+path("M30 60H75M104 60H148M20 101H156")+translate(89,45,1,person(teal));}
 return path("M23 45L87 14l66 31Z","#bfd2dd")+rect(30,45,116,51,"#dfeaf2",2)+rect(37,49,33,25,cream,2)+translate(42,50,.72,station?trainFront():books())+rect(101,54,27,42,"#a0ced5",2)+path("M115 56V94M22 98H157")+translate(81,62,.77,person(teal));
};
const onigiri=()=>[47,88,128].map((x,i)=>translate(x,i===1?34:46,i===1?1.15:1,path("M-22 35Q-27 25-9 3Q0-10 9 3Q27 25 22 35Q0 42-22 35Z","#fffdfa")+rect(-8,23,16,17,navy,2))).join("");
const bottle=()=>path("M79 38V26H99V38L105 49V91Q105 97 99 97H79Q73 97 73 91V49Z","#8bcde6")+rect(78,18,22,12,blue,3)+rect(74,59,30,17,cream,1)+path("M80 79V88","none","white",2);
const apples=()=>[55,87,117].map((x,i)=>translate(x,53+(i===1?-14:4),1,`<g transform="rotate(${[-24,14,28][i]})">${path("M-19 24Q-27 4 0-16Q12-3 16 22Q-4 35-19 24Z",red)}${path("M-15 21Q-22 6 0-11Q9 0 11 19Q-4 28-15 21Z","#fff1bf","none",0)}${path("M-3 1L-4 5M2 3L3 7","none",navy,2)}</g>`)).join("");
const clockDigital=(v)=>rect(23,34,134,56,navy,12)+rect(30,41,120,42,"#e0f1de",6)+label(90,72,v,28,"#133e3a");
const floorSign=(v)=>rect(34,21,112,78,"#dcebf3",8)+rect(41,28,98,64,blue,5)+path("M51 78H67V65H79V50","none","white",4)+label(111,70,v,23,"white");
const chair=()=>path("M-12-23H5V-5H17V4H-12Z","#ca965f")+path("M-10 4V15M14 4V15","none",navy,3.2);
const chairs=()=>translate(44,78,.86,chair())+translate(79,78,.86,chair())+translate(115,78,.86,chair())+translate(143,44,1,person());
const table=()=>translate(45,43,.9,person())+translate(135,43,.9,person(teal))+rect(56,61,68,11,"#ca965f",3)+path("M63 72V88M116 72V88","none",navy,4);
const windowOpen=()=>rect(69,19,75,62,"#bde5ed",2)+path("M107 21V79M72 50H143")+path("M73 24L48 37V94L73 80Z","#d4eff7")+path("M57 51V71","none",teal,2.5)+translate(37,56,.82,person());
const bag=(col,big)=>translate(90,big?58:69,big?1.35:.88,path("M-15-13V-25Q-14-38 0-38Q14-38 15-25V-13","none",navy,4)+rect(-36,-19,72,50,col,8)+path("M-35-4H35","none",col==="#2d3440"?"#dae4ed":navy,2)+rect(-6,-9,12,13,gold,2));
const shoes=()=>translate(58,69,1,path("M-23 20V5L-19-12Q-16-18-8-14L1 1L22 10Q29 11 28 20Z",orange)+path("M-22 16H25M-8-5L2-7M-4 1L6-1","none",cream,2.9))+translate(111,55,1,path("M-23 20V5L-19-12Q-16-18-8-14L1 1L22 10Q29 11 28 20Z",orange)+path("M-22 16H25M-8-5L2-7M-4 1L6-1","none",cream,2.9));
const clockWall=()=>circle(90,56,33,"#fffdfa")+path("M90 30V33M90 80V83M64 56H67M113 56H116M90 56V37M90 56L104 65","none",navy,3.2)+circle(90,56,2,navy);
const drink=(cold=false,coffee=false)=>{
 if(!cold) return path("M104 51h13c16 0 16 18 0 18h-13","#f9ead2")+path("M55 47H109L105 77Q104 87 94 87H69Q59 87 58 77Z","#eed2a7")+path("M57 49Q80 56 106 49L104 60Q81 66 59 60Z","#a5672f","none",0)+path("M73 31q-8-8 0-15M87 30q-8-8 0-15","none",gray,2)+path("M98 54Q100 70 103 77","none",cream,2)+rect(99,73,11,13,teal,2)+path("M48 91H114","none",gray,2);
 const col=coffee?"#754728":"#cf914a";
 return path("M64 30H116L108 91H72Z","#d9f1f4")+path("M67 45H114L108 90H72Z",col,"none",0)+path("M76 48l12-5 4 10-12 6zM96 53l12 3-2 11-12-3zM82 68l11-3 3 11-11 3z","#ffdba6",cream,1.4)+path("M103 48l7-32h13","none",teal,3)+ (coffee ? path("M124 80q9-10 17 0q2 11-12 12q-13-2-5-12z","#795137")+path("M125 89q7-2 11-10","none",cream,1.6) : circle(63,48,13,"#ffe079")+path("M63 39V57M55 45l16 7M57 54l12-12","none",cream,1.7));
};
const counter=(side)=>{
 const x=side==='left'?39:108;
 return path("M25 87V24H154V87H108M72 87H25","none",navy,4)+rect(x,33,32,21,teal,4)+translate(x+16,42,.45,person())+path("M90 87V67","none",blue,3)+path("M84 74l6-7 6 7","none",blue,3)+path("M90 66L"+(x+16)+" 61","none",blue,2.3);
};
const dropBox=()=>rect(24,28,66,64,"#deeaf0",2)+path("M19 29L56 12L94 29Z","#b7ccd9")+translate(36,39,1,books())+rect(104,55,49,38,teal,3)+rect(111,62,35,5,navy,1)+translate(117,69,.66,books())+path("M19 94H157","none",gray,2);
const busFront=()=>rect(1,0,29,23,cream,4)+rect(5,4,21,9,"#b3d5e5",2)+circle(7,18,2,gold)+circle(24,18,2,gold)+path("M1 8H-3M30 8H34M7 24v4M24 24v4","none",navy,3);
const busBay=(n)=>rect(39,12,100,58,"#dcebf3",8)+rect(47,20,84,41,blue,5)+translate(55,25,.89,busFront())+label(109,50,String(n),27,"white")+path("M65 71V96M114 71V96M38 98H141","none",navy,3.2);
const handContent=(what)=>{
 const held=what==="phone"?rect(76,18,38,57,navy,7)+rect(82,24,26,38,"#b8e5f1",4)+circle(95,68,2,cream,"none",0):what==="ticket"?path("M59 34H118V43Q111 43 111 50Q111 57 118 57V66H59V57Q66 57 66 50Q66 43 59 43Z","#fff4c4")+path("M77 42h23M77 49h19M77 56h23","none",blue,1.7):translate(91,47,.67,path("M-13-12V-23Q-13-37 0-37Q13-37 13-23V-12","none",navy,4)+rect(-34,-18,68,49,blue,6));
 return held+path("M53 99L65 74Q65 67 72 65L91 60Q95 62 93 66L82 71L106 69Q111 70 108 76L95 84L83 102Z","#efbc93");
};
const locker=()=>rect(43,13,85,80,"#a9cddc",5)+path("M85 15V90M44 52H127M69 33h9M109 33h9M69 72h9M109 72h9","none",navy,3)+path("M24 97H154","none",gray,2);
const staff=()=>rect(35,60,109,34,teal,4)+translate(93,38,.82,person())+rect(32,56,116,12,"#aed6c8",3)+path("M52 78h74","none",cream,2);
const exitBox=()=>rect(37,25,62,66,"#d4e8ef",3)+rect(46,34,43,57,"#a7ccdc",2)+path("M75 63H82M31 91H150","none",gray,2)+path("M117 69h30v23h-30zM117 69l6-7h19l5 7M128 69h7","#ce995f")+path("M47 17H88M78 10l10 7-10 7","none",teal,3);
const catFace=()=>path("M-12-3V-14L-4-8H4L12-14V-3Q13 10 0 10Q-13 10-12-3Z",orange)+circle(-4,-1,1,navy,navy,0)+circle(4,-1,1,navy,navy,0)+path("M-3 4H3M-9 4l-8 2M9 4l8 2","none",navy,1.4);
const catChair=(pos)=>{
 const c=path("M64 32H78V61H112V68H66Z","#c59462")+path("M69 68V93M108 68V93","none",navy,5);
 const xy=pos==='above'?[94,49]:pos==='below'?[89,82]:[132,76];
 return c+translate(xy[0],xy[1],pos==='below'?.69:.82,catFace());
};
const a1Drink=(kind)=>{
 if(kind==='water')return path("M65 27H115L109 86H71Z","#d9f1f4")+path("M68 53H112L109 85H71Z","#80c4e7","none",0)+circle(94,71,3,"#edf9ff","none",0)+circle(83,63,4,"#edf9ff","none",0);
 if(kind==='green')return path("M59 39H121L112 83H69Z","#f2d9b3")+path("M60 42Q90 32 120 42Q117 54 90 55Q64 54 60 42Z","#83ab5e")+path("M57 89H123","none",gray,2.5)+path("M88 25q-7-4 0-10M102 26q-7-3 0-9","none",gray,2.4);
 return path("M109 48h11c16 0 16 22 0 22h-11","#7a97b5")+path("M58 42H111V84H58Z","#477ba6")+path("M58 43Q84 32 111 43Q109 56 84 55Q59 56 58 43Z","#784a30")+path("M83 33q-8-6 0-13","none",gray,2.4);
};
const rolls=(n)=>Array.from({length:n},(_,i)=>translate(90+(i-(n-1)/2)*37,59,1,path("M-16 6Q-19-9-8-14Q6-22 14-8Q24 6 14 14Q-4 21-16 6Z","#df9b54")+path("M-10-4l8-8m-1 13 9-8m-2 12 9-8","none","#f7cf96",2.3))).join('');
const form=(name)=>rect(29,16,122,76,"white",6)+label(90,34,"申込書",13)+rect(40,43,100,29,"#e3f0fb",4)+label(90,64,name,16)+path("M45 80H134","none",gray,1.6);
const trainSides=(side)=>{
 const platform=(x,on)=>rect(x,27,27,60,on?"#78c9b2":"#e0e8ec",3,on?teal:gray);
 const arrow=(x)=>path(x<90?"M60 58H45m6-7-6 7 6 7":"M120 58H135m-6-7 6 7-6 7","none",teal,3.5);
 return platform(20,side!=='right')+platform(133,side!=='left')+rect(66,16,48,76,blue,8)+rect(72,24,36,13,cream,3)+path("M75 43H106M76 74H104","none",cream,2)+path("M65 53V67M115 53V67","none",navy,4)+(side!=='right'?arrow(36):'')+(side!=='left'?arrow(144):'');
};
const keyArt=()=>circle(63,49,22,gold)+circle(63,49,9,paper)+path("M82 48h46v14h-14v11h-11V62H82Z",gold);
const glovesArt=()=>[60,116].map((x,i)=>translate(x,64,1,`<g transform="rotate(${i?17:-17})">${path("M-16 19V-1L-22-14q-3-5 2-6q6-2 11 7v-19q0-7 5-7q5 0 5 5v16l2-22q1-5 5-4q4 0 4 6l-1 21 5-17q2-4 5-2q4 1 2 7L17-2v21Z",orange)}${path("M-15 12H17","none",cream,2.4)}</g>`)).join('');
const bikeArt=()=>circle(52,72,26,"none")+circle(130,72,26,"none")+path("M52 72l24-44 28 44H52l52-1 18-39 8 40M70 29h18M116 31h14l8 8","none",teal,4)+circle(104,72,4,navy);
const lineArt=()=>path("M29 95H153M17 34V81M11 38h12M8 63h18v23H8z","none",gray,2.5)+[48,83,118].map((x,i)=>translate(x,40,.85,person([blue,teal,red][i]))).join('');
const options={
 'おにぎり':['Tiga kepal nasi berbentuk segitiga dengan rumput laut',onigiri],
 '飲み物':['Botol minuman berwarna biru',bottle],
 '切ったりんご':['Tiga irisan apel dengan kulit merah',apples],
 '午後3時':['Jam digital menunjukkan 15:00',()=>clockDigital("15:00")],
 '午後3時15分':['Jam digital menunjukkan 15:15',()=>clockDigital("15:15")],
 '午後3時30分':['Jam digital menunjukkan 15:30',()=>clockDigital("15:30")],
 '図書館の入口の外':['Orang berdiri di luar pintu gedung dengan papan bergambar buku',()=>library(false,false)],
 '駅の前':['Orang berdiri di depan gedung dengan papan bergambar kereta',()=>library(false,true)],
 '図書館の中':['Orang berdiri di antara dua rak buku dalam ruangan',()=>library(true,false)],
 'いすを並べる':['Orang berjejer dengan tiga kursi yang disusun sebaris',chairs],
 'テーブルを動かす':['Dua orang mengangkat sebuah meja',table],
 '窓を開ける':['Orang membuka daun jendela ke arah luar',windowOpen],
 '大きい青いかばん':['Tas biru besar',()=>bag(blue,true)],
 '小さい黒いかばん':['Tas hitam kecil',()=>bag("#2d3440",false)],
 '小さい青いかばん':['Tas biru kecil',()=>bag(blue,false)],
 '二階':['Petunjuk tangga dengan tulisan 2F',()=>floorSign("2F")],
 '一階':['Petunjuk tangga dengan tulisan 1F',()=>floorSign("1F")],
 '三階':['Petunjuk tangga dengan tulisan 3F',()=>floorSign("3F")],
 'a1-shoes':['Sepasang sepatu bertali',shoes],
 'a1-clock':['Jam dinding berbentuk bulat',clockWall],
 'clock:09:00':['Jam digital menunjukkan 09:00',()=>clockDigital("09:00")],
 'clock:10:00':['Jam digital menunjukkan 10:00',()=>clockDigital("10:00")],
 'clock:12:00':['Jam digital menunjukkan 12:00',()=>clockDigital("12:00")],
 'cat:above-chair':['Kucing berada di atas dudukan kursi',()=>catChair('above')],
 'cat:next-to-chair':['Kucing berada di samping kursi',()=>catChair('next')],
 'cat:below-chair':['Kucing berada di bawah kursi',()=>catChair('below')],
 'drink:green-tea-cup':['Cangkir teh hijau',()=>a1Drink('green')],
 'drink:water-glass':['Gelas bening berisi air',()=>a1Drink('water')],
 'drink:coffee-mug':['Mug biru berisi kopi',()=>a1Drink('coffee')],
 'bread-rolls:2':['Dua roti bulat',()=>rolls(2)],
 'bread-rolls:3':['Tiga roti bulat',()=>rolls(3)],
 'bread-rolls:4':['Empat roti bulat',()=>rolls(4)],
 'form:電話番号':['Bagian formulir bertuliskan 電話番号',()=>form('電話番号')],
 'form:住所':['Bagian formulir bertuliskan 住所',()=>form('住所')],
 'form:名前':['Bagian formulir bertuliskan 名前',()=>form('名前')],
 'train:right-side':['Denah kereta dilihat dari atas; peron kanan disorot',()=>trainSides('right')],
 'train:left-side':['Denah kereta dilihat dari atas; peron kiri disorot',()=>trainSides('left')],
 'train:both-sides':['Denah kereta dilihat dari atas; kedua peron disorot',()=>trainSides('both')],
 'a2-key':['Sebuah anak kunci',keyArt],
 'a2-gloves':['Sepasang sarung tangan',glovesArt],
 'a2-bike':['Sebuah sepeda',bikeArt],
 'a2-line':['Beberapa orang berbaris menghadap meja layanan',lineArt],
 'tea-hot':['Secangkir teh panas dengan uap dan kantong teh',()=>drink(false,false)],
 'tea-cold':['Es teh berwarna kuning kecokelatan, dengan irisan lemon',()=>drink(true,false)],
 'coffee-cold':['Es kopi berwarna gelap, dengan biji kopi di samping gelas',()=>drink(true,true)],
 'counter-left':['Denah ruangan: loket disorot di sisi kiri dari arah pintu masuk',()=>counter('left')],
 'counter-right':['Denah ruangan: loket disorot di sisi kanan dari arah pintu masuk',()=>counter('right')],
 'book-drop-outside':['Kotak pengembalian buku di luar gedung perpustakaan',dropBox],
 'bus-bay-4':['Papan jalur bus bernomor 4',()=>busBay(4)],
 'bus-bay-3':['Papan jalur bus bernomor 3',()=>busBay(3)],
 'bus-bay-2':['Papan jalur bus bernomor 2',()=>busBay(2)],
 'smartphone-in-hand':['Tangan memegang ponsel',()=>handContent('phone')],
 'bag-in-hand':['Tangan memegang tas',()=>handContent('bag')],
 'ticket-in-hand':['Tangan memegang tiket kertas',()=>handContent('ticket')],
 'locker-inside':['Deretan loker penyimpanan di dalam ruangan',locker],
 'reception-staff':['Petugas di belakang loket layanan',staff],
 'box-at-exit':['Kotak penyimpanan di samping pintu keluar',exitBox],
 'clock-1700':['Jam digital menunjukkan 17:00',()=>clockDigital("17:00")],
 'clock-1630':['Jam digital menunjukkan 16:30',()=>clockDigital("16:30")],
 'clock-1800':['Jam digital menunjukkan 18:00',()=>clockDigital("18:00")]
};
const aliases={
 'rice-balls':'おにぎり','drink-bottle':'飲み物','clock-1500':'午後3時','clock-1515':'午後3時15分','clock-1530':'午後3時30分',
 'library-outside':'図書館の入口の外','station-outside':'駅の前','library-inside':'図書館の中','line-up-chairs':'いすを並べる','carry-table':'テーブルを動かす',
 'bag-large-blue':'大きい青いかばん','bag-small-black':'小さい黒いかばん','bag-small-blue':'小さい青いかばん',
 'onigiri':'おにぎり','bottle':'飲み物','apple-slices':'切ったりんご','time-1500':'午後3時','time-1515':'午後3時15分','time-1530':'午後3時30分',
 'library-out':'図書館の入口の外','station-front':'駅の前','library-in':'図書館の中','chairs':'いすを並べる','move-table':'テーブルを動かす','open-window':'窓を開ける',
 'large-blue-bag':'大きい青いかばん','small-black-bag':'小さい黒いかばん','small-blue-bag':'小さい青いかばん','floor-2':'二階','floor-1':'一階','floor-3':'三階'
};
function renderSvg(alt,draw){return `<svg role="img" aria-label="${esc(alt)}" width="180" height="108" viewBox="0 0 180 108" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg"><rect width="180" height="108" rx="9" fill="${paper}"/>${draw()}</svg>`;}
function listeningVisual(japaneseLabel,keyHint=''){
 const k=aliases[keyHint]||keyHint;
 const item=options[k]||options[japaneseLabel];
 return item ? renderSvg(item[0],item[1]) : null;
}
const picturePrompt = (id)=>listeningVisual(id,id);
window.previewVisual = listeningVisual; window.picturePrompt = picturePrompt;
