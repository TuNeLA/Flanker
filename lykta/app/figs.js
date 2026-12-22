/* Lykta figures: hand-written SVG. a = victim / main person, b = helper, r = key action */
(() => {
const A='var(--fa)',B='var(--fb)',R='var(--fr)',G='var(--fg)',S='var(--fs)',W='var(--fw)',Y='var(--fy)',P='var(--fp)',N='var(--fn)';
let lang='en';
const L=(pts,c=A,w=13,x='')=>`<polyline points="${pts}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const H=(x,y,r=13,c=A)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const T=(x,y,en,sv,o={})=>`<text x="${x}" y="${y}" text-anchor="${o.a||'start'}" fill="${o.c||'var(--ink)'}" font-size="${o.s||13}" font-weight="${o.b?700:500}">${lang==='sv'?sv:en}</text>`;
const pth=(d,c=G,w=3,f='none',x='')=>`<path d="${d}" fill="${f}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const arr=(x1,y1,x2,y2,c=R,w=5)=>{const a=Math.atan2(y2-y1,x2-x1),h=w*2.4,p=(d)=>`${(x2-h*Math.cos(a+d)).toFixed(1)},${(y2-h*Math.sin(a+d)).toFixed(1)}`;return L(`${x1},${y1} ${x2},${y2}`,c,w)+L(`${p(.6)} ${x2},${y2} ${p(-.6)}`,c,w)};
const rect=(x,y,w,h,f,s='none',sw=0,rx=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`;
const ground=(y,x1=14,x2=346)=>pth(`M${x1} ${y}H${x2}`,G,4);
const lead=(x1,y1,x2,y2)=>pth(`M${x1} ${y1}L${x2} ${y2}`,'var(--ink2)',1.5);
const tree=(x,y,h)=>pth(`M${x} ${y}V${y-h}`,W,11);
const conifer=(x,y,h)=>`<path d="M${x} ${y-h}l${h*.28} ${h*.45}h-${h*.12}l${h*.2} ${h*.4}h-${h*.72}l${h*.2} -${h*.4}h-${h*.12}z" fill="${N}"/>`+pth(`M${x} ${y}V${y-h*.16}`,W,6);
const flame=(x,y,s=1)=>`<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0c-17-2-21-20-9-32 1 7 5 8 6 4 2-9-2-15 4-23 2 12 18 20 17 36C17-5 9 0 0 0z" fill="${R}"/><path d="M1-2c-8-1-9-11-2-18 2 5 9 8 8 13C6-4 4-2 1-2z" fill="${Y}"/></g>`;
const star=(x,y,r=4,c=Y)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const night=(h=220)=>rect(0,0,360,h,'#141B33','none',0,14);
const F={
'cpr':[()=>'Straight arms, middle of the chest'+'|'+'Raka armar, mitt på bröstet',()=>
 ground(196)+H(58,174,15)+L('86,178 182,178',A,27)+L('186,182 322,186',A,14)+L('96,186 118,190 150,190',A,9)
 +L('228,186 196,188 232,128',B,15)+L('228,126 152,76',B,24)+H(130,50,15,B)+L('150,80 132,160',B,11)+L('124,164 142,164',B,12)
 +arr(100,92,100,146)+T(86,84,'5–6 cm down','5–6 cm ned',{a:'middle',b:1,c:R})
 +T(236,44,'100–120 pushes','100–120 tryck',{b:1})+T(236,62,'per minute','per minut')+T(236,90,'30 pushes,','30 tryck,')+T(236,108,'2 breaths','2 inblåsningar')],
'recovery-position':[()=>'On the side, head tilted back, mouth down|På sidan, huvudet bakåt, munnen nedåt',()=>
 H(74,84,17)+L('102,92 190,96',A,30)+L('196,98 326,92',A,15)+L('196,104 222,160 286,156',B,15)
 +L('104,100 92,152 46,156',A,11)+L('112,98 138,132 92,106',B,11)
 +T(20,40,'Head back, mouth down','Huvud bakåt, mun nedåt',{b:1})+''
 +T(14,186,'Lower arm out','Nedre arm ut')+T(20,58,'Back of hand under cheek','Handrygg under kinden',{s:12})
 +T(222,190,'Knee bent 90°','Knä böjt 90°',{b:1})+T(236,72,'Lower leg straight','Nedre ben rakt')],
'choking':[()=>'5 back blows, then 5 thrusts. Repeat.|5 ryggslag, sedan 5 buktryck. Upprepa.',()=>
 pth('M180 24V190',G,2)+ground(196,14,170)+ground(196,190,346)
 +H(52,76,13)+L('66,92 100,124',A,22)+L('100,128 96,160 100,190',A,12)+L('68,98 58,130',A,9)
 +H(134,52,13,B)+L('134,76 132,124',B,22)+L('132,128 130,190',B,12)+L('130,78 112,92 92,98',B,10)+pth('M96 82q-10 -8 -20 -6M100 74q-12-10-24-8',R,4)
 +T(16,34,'1. 5 back blows','1. 5 ryggslag',{b:1})
 +H(250,66,13)+L('252,90 256,134',A,22)+L('256,138 254,190',A,12)+H(284,54,13,B)+L('284,80 282,130',B,22)+L('284,134 288,190',B,12)+L('282,82 270,112 244,118',B,10)+arr(226,136,236,106)
 +T(196,34,'2. 5 thrusts in and up','2. 5 tryck in och upp',{b:1})],
'tourniquet':[()=>'Above the wound, never on a joint. Tighten until the bleeding stops.|Ovanför såret, aldrig på en led. Dra åt tills blödningen stannar.',()=>
 `<path d="M18 78h196c18 0 24-6 40-6 22 0 28 8 46 10h46v66h-46c-20 0-26 8-46 8-16 0-22-6-40-6H18z" fill="${S}"/>`
 +rect(92,68,30,92,A,'none',0,5)+L('78,60 136,92',W,8)+`<circle cx="107" cy="76" r="8" fill="${Y}"/>`
 +pth('M128 54a26 26 0 0 0-42-8',R,4)+pth('M84 36l2 11 11-1',R,4)
 +`<path d="M182 96c12-8 26 0 24 12s-22 18-30 8-4-14 6-20z" fill="${R}"/>`+pth('M194 122v26',R,5)
 +pth('M124 176H176M124 170v12M176 170v12','var(--ink)',2.5)+T(150,196,'5–7 cm','5–7 cm',{a:'middle',b:1})
 +T(18,50,'Twist','Vrid',{b:1,c:R})+T(248,44,'Not on knee','Inte på knä',{s:12})+T(248,60,'or elbow','eller armbåge',{s:12})
 +rect(24,104,60,26,'var(--panel)',A,2,4)+T(54,122,'T 14:35','T 14:35',{a:'middle',b:1})+T(18,182,'Write the time','Skriv tiden',{s:12,b:1})
 +T(346,182,'body ←   → foot','kropp ←   → fot',{s:12,c:'var(--ink2)',a:'end'})],
'pressure-bandage':[()=>'Pad on the wound, then wrap tight over it|Kompress på såret, linda sedan hårt över',()=>{let o='';[0,1,2].forEach(i=>{const x=12+i*116;o+=rect(x,60,104,58,S,'none',0,20);if(i==0)o+=`<circle cx="${x+52}" cy="89" r="13" fill="${R}"/>`+arr(x+52,30,x+52,62,'var(--ink)',4);
  if(i==1)o+=rect(x+34,66,36,46,P,G,2,4)+rect(x+28,58,14,62,P,G,2)+pth(`M${x+42} 58q30-22 52-4`,G,6);
  if(i==2)o+=[20,32,44,56,68].map(k=>rect(x+k,57,14,64,P,G,2,2)).join('')+pth(`M${x+50} 74l10 10-10 10`,R,4)});
  return o+T(64,148,'1. Press','1. Tryck',{a:'middle',b:1})+T(180,148,'2. Pad','2. Kompress',{a:'middle',b:1})+T(296,148,'3. Wrap tight','3. Linda hårt',{a:'middle',b:1})
  +T(180,184,'Fingers cold, blue or numb? Loosen a little.','Kalla, blå eller domnade fingrar? Lossa lite.',{a:'middle'})}],
'fire-lay':[()=>'Small burns first. Leave gaps for air.|Det tunna brinner först. Lämna luft emellan.',()=>
 ground(192)+[0,1,2,3,4].map(i=>`<circle cx="${112+i*34}" cy="180" r="13" fill="${W}"/><circle cx="${112+i*34}" cy="180" r="6" fill="var(--fig)"/>`).join('')
 +[[-58,0],[-36,0],[-16,0],[16,0],[36,0],[58,0]].map(([k])=>L(`${180+k},164 ${180-k*.12},66`,W,7)).join('')+[[-26],[-10],[10],[26]].map(([k])=>L(`${180+k},164 ${180+k*.1},104`,Y,3)).join('')
 +flame(180,164,.8)
 +T(14,60,'Sticks, finger thick','Pinnar, fingertjocka',{b:1})+lead(120,66,148,104)
 +T(238,96,'Thin twigs','Tunna kvistar',{s:12})+lead(236,98,192,122)
 +T(252,140,'Tinder: birch bark,','Fnöske: näver,',{s:12})+T(252,156,'dry grass, paper','torrt gräs, papper',{s:12})+lead(248,146,196,152)
 +T(14,150,'Dry base of','Torrt underlag',{s:12})+T(14,166,'thick wood','av grov ved',{s:12})+lead(76,166,100,176)],
'wood-gauge':[()=>'Collect all four sizes before you light the fire|Samla alla fyra storlekar innan du tänder',()=>
 [[46,4,'Match','Tändsticka','Tinder','Tändved 1'],[126,11,'Pencil','Penna','Small','Tunn'],[218,22,'Thumb ×2','Tumme ×2','Medium','Mellan'],[310,38,'Wrist','Handled','Fuel','Grov']].map(([x,r,a,b,c,d],i)=>`<circle cx="${x}" cy="82" r="${r}" fill="${W}"/>`+(r>10?`<circle cx="${x}" cy="82" r="${r*.62}" fill="none" stroke="var(--fig)" stroke-width="2"/><circle cx="${x}" cy="82" r="${r*.25}" fill="none" stroke="var(--fig)" stroke-width="2"/>`:'')
  +T(x,146,a,b,{a:'middle',b:1})+T(x,166,['1 hand','2 hands','1 armful','Much'][i],['1 näve','2 nävar','1 famn','Mycket'][i],{a:'middle',s:12,c:'var(--ink2)'})).join('')+pth('M20 192H340',G,3)],
'debris-shelter':[()=>'Small inside, thick outside|Litet inuti, tjockt utanpå',()=>
 ground(194)+`<path d="M60 194Q80 96 250 58q46-10 66 20 20 40 24 116z" fill="${N}"/>`+`<path d="M104 194L282 86q10-4 14 8l22 100z" fill="var(--fig)"/>`
 +L('92,190 296,74',W,9)+L('296,74 276,194',W,7)+L('296,74 326,194',W,7)+[.25,.42,.58,.74].map(t=>L(`${92+204*t},${190-116*t} ${100+190*t},192`,W,4)).join('')
 +H(262,178,10)+L('246,182 180,186',A,16)+L('174,186 134,188',A,9)
 +T(14,50,'Leaves, spruce, moss:','Löv, granris, mossa:',{b:1})+T(14,68,'1 m thick','1 m tjockt')+lead(120,76,150,110)
 +T(196,34,'Ridge pole','Bärande stam')+lead(232,40,250,92)],
'lean-to':[()=>'Back to the wind, fire in front|Ryggen mot vinden, elden framför',()=>
 ground(194)+L('140,62 66,194',W,8)+pth('M146 58L60 194',N,16)+L('140,62 140,194',W,7)
 +H(112,150,12)+L('112,168 112,184',A,18)+L('114,188 148,188',A,10)+flame(218,194,1)+[0,1,2].map(i=>L(`262,${190-i*16} 300,${190-i*16}`,W,13)).join('')
 +arr(14,96,54,110,'var(--ink)',4)+arr(10,124,44,136,'var(--ink)',4)+T(12,82,'Wind','Vind',{b:1})
 +pth('M196 160q-14-8-30-2M196 142q-16-12-36-4',R,4)+T(156,118,'Heat','Värme',{c:R,b:1})
 +T(232,130,'Log wall throws','Stockar kastar',{s:12})+T(232,144,'heat back','tillbaka värmen',{s:12})+T(172,216,'about 1.5 m','cirka 1,5 m',{a:'middle',s:12})],
'snow-trench':[()=>'Cold air sinks. Lie higher than the door. Keep the air hole open.|Kall luft sjunker. Ligg högre än ingången. Håll lufthålet öppet.',()=>
 `<path d="M10 72Q120 40 350 66V204H10z" fill="${P}" stroke="${G}" stroke-width="2"/><path d="M58 128Q70 86 160 86h120q26 2 26 34v22H140v50H58z" fill="var(--fig)"/>`
 +rect(218,44,12,46,'var(--fig)')+arr(224,84,224,48,B,4)
 +rect(148,132,152,10,N,'none',0,4)+H(282,120,10)+L('264,122 206,124',A,16)+L('200,125 164,126',A,9)
 +arr(120,120,96,176,B,4)+T(346,30,'Air hole, always open','Lufthål, alltid öppet',{b:1,c:R,s:12,a:'end'})+T(150,166,'Bed: branches, mat','Bädd: granris, underlag',{s:12})
 +T(66,188,'Cold pit','Köldgrop',{s:12})+T(24,38,'Roof 30 cm +','Tak 30 cm +',{b:1})+lead(66,44,90,82)],
'tarp-knots':[()=>'Low and tight in wind and rain|Lågt och stramt i vind och regn',()=>
 ground(194)+tree(40,194,160)+tree(322,194,160)+pth('M44 74H318','var(--ink)',3)+`<path d="M92 74H272L304 170H60z" fill="${B}" opacity=".85"/><path d="M92 74L60 170M272 74L304 170" stroke="var(--ink)" stroke-width="2"/>`
 +pth('M60 170L44 190M304 170L320 190','var(--ink)',2.5)+L('50,184 38,196',W,5)+L('314,184 326,196',W,5)
 +`<circle cx="44" cy="74" r="8" fill="none" stroke="${R}" stroke-width="4"/><circle cx="314" cy="74" r="8" fill="none" stroke="${R}" stroke-width="4"/>`
 +T(58,56,'Bowline','Pålstek',{b:1})+T(302,56,'Clove hitch','Dubbelt halvslag',{a:'end',b:1})+T(182,128,'Tarp','Presenning',{a:'middle',b:1,c:'var(--fig)'})+T(182,216,'Pegs lean away from the tarp','Pinnar lutar bort från duken',{a:'middle',s:12})],
'knot-bowline':[()=>'A loop that does not slip|En ögla som inte glider',()=>{const rope=(d,c=W,w=9)=>pth(d,'var(--fig)',w+6)+pth(d,c,w);
 return rope('M60 26V74')+rope('M60 74C60 112 24 112 24 92S46 70 74 92C90 104 88 160 60 164')+rope('M60 26V80')+T(60,200,'1. Small loop','1. Liten ögla',{a:'middle',s:12,b:1})
 +rope('M184 26V60')+rope('M184 60C184 104 148 104 148 84S170 62 196 82')+rope('M196 82C222 104 216 168 184 168S150 130 168 104')+rope('M168 104L172 66',R)+rope('M184 26V82')+arr(172,70,170,50,R,4)+T(184,200,'2. Up through','2. Upp genom',{a:'middle',s:12,b:1})
 +rope('M308 26V60')+rope('M296 100C262 96 270 68 308 74S346 98 318 106')+rope('M318 106C348 124 338 170 306 170S272 126 298 104')+rope('M298 104L294 52C294 36 324 36 324 52L316 108',R)+rope('M308 26V46')+T(350,200,'3. Around, down','3. Runt och ned',{a:'end',s:12,b:1})}],
'knot-clove-hitch':[()=>'Fast hold on a pole|Snabbt fäste på en stolpe',()=>{const post=x=>rect(x-15,24,30,150,W,'none',0,6),r=(d,c=B)=>pth(d,'var(--fig)',13)+pth(d,c,8);
 return post(66)+r('M20 84L84 100')+T(66,200,'1. Around once','1. Ett varv',{a:'middle',s:12,b:1})
 +post(182)+r('M136 126L200 114')+r('M136 128L202 74')+T(182,200,'2. Cross over','2. Korsa över',{a:'middle',s:12,b:1})
 +post(300)+r('M254 132L320 118')+r('M280 74L320 66')+r('M256 124L320 74')+r('M280 84L344 58',R)+T(352,200,'3. Under itself','3. Under sig själv',{a:'end',s:12,b:1})}],
'stick-shadow':[()=>'The first mark is west, everywhere on Earth|Första märket är väster, överallt på jorden',()=>
 `<ellipse cx="180" cy="150" rx="164" ry="52" fill="${P}"/>`
 +pth('M176 158L104 122','var(--ink2)',6)+pth('M176 158L170 108','var(--ink2)',6)+L('176,158 196,44',W,7)
 +`<circle cx="104" cy="122" r="7" fill="${R}"/><circle cx="170" cy="108" r="7" fill="${B}"/>`+pth('M60 131L250 92','var(--ink)',2.5,'none','stroke-dasharray="6 6"')
 +T(44,150,'W','V',{b:1,s:18})+T(258,96,'E','Ö',{b:1,s:18})+T(20,104,'Mark 1','Märke 1',{b:1,c:R})+T(120,92,'Mark 2','Märke 2',{b:1,c:B})+T(14,30,'Wait 15 minutes or more','Vänta minst 15 minuter',{b:1})+T(14,48,'between the marks','mellan märkena')],
'north-star':[()=>'Northern half of the world|Norra halvan av jorden',()=>{const d=[[34,164],[54,154],[70,160],[88,166],[90,186],[118,190],[122,169]],c=[[196,34],[212,16],[224,36],[242,22],[250,42]];return night()+pth('M'+d.map(p=>p.join(' ')).join('L')+'L88 166','#8FA3D8',2)+d.map(p=>star(...p,3.5,'#fff')).join('')
 +pth('M118 190L122 169L142 70','#FFD21F',2,'none','stroke-dasharray="5 6"')+star(142,70,7)+pth('M142 82V204','#FFD21F',1.5,'none','stroke-dasharray="2 5"')+arr(142,190,142,206,'#FFD21F',3)
 +T(158,76,'North Star','Polstjärnan',{b:1,c:'#FFD21F',s:16})+T(158,200,'Straight below = north','Rakt nedanför = norr',{c:'#fff',b:1})+T(158,130,'5× the distance between','5× avståndet mellan',{c:'#fff',s:12})+T(158,146,'the two outer bowl stars','de två yttre stjärnorna',{c:'#fff',s:12})
 +pth('M'+c.map(p=>p.join(' ')).join('L'),'#8FA3D8',2)+c.map(p=>star(...p,3.5,'#fff')).join('')
 +T(20,136,'Big Dipper','Karlavagnen',{c:'#fff',b:1})+T(262,34,'Cassiopeia','Cassiopeja',{c:'#fff',b:1})}],
'southern-cross':[()=>'Southern half of the world|Södra halvan av jorden',()=>night()+[[190,30],[176,84],[160,54],[206,58]].map(p=>star(...p,5,'#fff')).join('')+star(196,72,2.5,'#fff')
 +pth('M190 30L176 84M160 54L206 58','#8FA3D8',2)+pth('M176 84L152 168','#FFD21F',2,'none','stroke-dasharray="5 6"')+star(152,168,5)+pth('M152 172V196','#FFD21F',3)+pth('M10 198H350','#8FA3D8',3)
 +star(96,72,5,'#fff')+star(62,82,5,'#fff')+T(78,108,'2 pointer stars','2 pekstjärnor',{c:'#fff',a:'middle',s:12})+T(222,40,'Southern Cross','Södra korset',{c:'#fff',b:1})
 +T(178,136,'5× the long side','5× långa sidan',{c:'#FFD21F',b:1})+T(168,188,'South on the horizon','Söder vid horisonten',{c:'#fff',s:12})],
'ground-air-signals':[()=>'Make them 2.5 m or longer, with strong contrast|Gör dem minst 2,5 m, med stark kontrast',()=>
 [['V','Help','Hjälp','M-15-22L0 22L15-22'],['X','Doctor','Läkare','M-15-22L15 22M15-22L-15 22'],['Y','Yes','Ja','M-15-22L0 0L15-22M0 0V22'],['N','No','Nej','M-14 22V-22L14 22V-22'],['↑','I go this way','Jag går hit','M0 22V-22M-14-8L0-22L14-8']].map(([k,e,s,d],i)=>{const x=40+i*70;return rect(x-31,14,62,66,i<2?R:'var(--ink)','none',0,8)+`<g transform="translate(${x} 47)">${pth(d,'var(--fig)',8)}</g>`+T(x,98,e,s,{a:'middle',s:i==4?11:13,b:1})}).join('')
 +pth('M14 112H346',G,2)+ground(206,40,150)+ground(206,210,320)
 +H(95,146,10)+L('95,164 95,184',A,15)+L('95,166 70,132',A,8)+L('95,166 120,132',A,8)+L('92,188 86,204',A,8)+L('98,188 104,204',A,8)+T(24,176,'YES','JA',{b:1,s:16})+T(24,194,'help me','hjälp mig',{s:12})
 +H(265,146,10)+L('265,164 265,184',A,15)+L('265,166 290,132',A,8)+L('265,166 242,194',A,8)+L('262,188 256,204',A,8)+L('268,188 274,204',A,8)+T(306,176,'NO','NEJ',{b:1,s:16})+T(302,194,'I am OK','jag är OK',{s:12})],
'drop-cover-hold':[()=>'Drop. Cover. Hold on.|Ned. Skydda. Håll i.',()=>{let o='';o+=ground(170,8,112)+ground(170,124,236)+ground(170,248,352);
 o+=H(40,108,12)+L('54,120 88,126',A,20)+L('88,130 92,164 64,166',A,11)+L('52,126 44,164',A,9);
 const tb=(x)=>rect(x,72,98,10,W,'none',0,3)+L(`${x+8},84 ${x+8},168`,W,7)+L(`${x+90},84 ${x+90},168`,W,7);
 o+=tb(132)+H(162,118,12)+L('172,130 204,140',A,20)+L('204,144 206,164 182,166',A,10)+L('174,130 160,144 150,120',A,8)+tb(252)+H(284,118,12)+L('294,130 324,140',A,20)+L('324,144 326,164 302,166',A,10)+L('292,130 272,140 262,120',R,8);
 return o+T(60,196,'1. Drop','1. Ned på knä',{a:'middle',b:1})+T(180,196,'2. Cover','2. Skydda huvudet',{a:'middle',b:1,s:12})+T(300,196,'3. Hold on','3. Håll i benet',{a:'middle',b:1})}],
'warm-room':[()=>'One small room, all people, all blankets|Ett litet rum, alla personer, alla filtar',()=>
 rect(20,28,320,168,'var(--fig)',A,6,4)+rect(246,52,66,62,P,G,3)+pth('M279 52V114M246 83H312',G,3)+rect(238,44,82,78,B,'none',0,3).replace('/>',' opacity=".8"/>')+T(279,88,'Blanket','Filt',{a:'middle',b:1,c:'var(--fig)'})
 +rect(34,74,44,120,W,'none',0,2)+rect(30,188,52,8,R)+T(90,190,'Rolled towel','Rullad handduk',{s:12})
 +`<path d="M116 176L170 92H222L262 176z" fill="${Y}" opacity=".5" stroke="${W}" stroke-width="4"/>`+rect(112,168,156,10,N,'none',0,4)
 +H(160,142,9)+L('160,156 162,164',A,14)+H(190,136,10)+L('190,152 190,162',A,17)+H(220,144,8,B)+L('220,156 218,164',B,13)
 +T(100,66,'Tent or table','Tält eller bord',{s:12,b:1})+T(100,81,'+ blankets','+ filtar',{s:12,b:1})+T(326,190,'Mattress, rug','Madrass, matta',{s:12,a:'end'})
 +rect(100,24,34,8,'var(--fig)')+arr(117,42,117,12,R,3.5)+T(140,18,'Open a vent when anything burns','Öppen ventil när något brinner',{s:12,b:1,c:R})],
'water-filter':[()=>'This removes dirt, not germs. Boil after.|Detta tar bort smuts, inte smitta. Koka efteråt.',()=>
 `<path d="M112 20H208V130Q208 146 178 158V172H142V158Q112 146 112 130z" fill="var(--panel)" stroke="${A}" stroke-width="4"/>`
 +rect(115,54,90,24,'#D9C38E')+rect(115,78,90,24,'#3B3F46')+rect(115,102,90,22,'#E9DDB8')+`<path d="M115 124H205V130Q205 142 178 154H142Q115 142 115 130z" fill="#8C939E"/>`+rect(142,155,36,10,B)+rect(116,34,88,20,'#7D8F5B')
 +pth('M160 176v10',B,4)+`<path d="M128 188H192L186 214H134z" fill="${B}" opacity=".75"/>`
 +[[44,'Dirty water','Smutsigt vatten'],[70,'Sand, coarse','Grov sand'],[94,'Charcoal, crushed','Krossat träkol'],[117,'Sand, fine','Fin sand'],[140,'Gravel','Grus'],[164,'Cloth','Tyg']].map(([y,e,s])=>lead(210,y-4,226,y-4)+T(232,y,e,s)).join('')
 +T(14,196,'Then boil','Koka sedan',{b:1,c:R,s:14})+arr(100,191,124,200,R,4)+T(14,60,'Bottle,','Flaska,',{s:12})+T(14,76,'cut and','avskuren',{s:12})+T(14,92,'upside down','upp och ned',{s:12})],
'solar-still':[()=>'Gives little water. Use it as a last resort.|Ger lite vatten. Använd som sista utväg.',()=>
 `<path d="M10 90H70L120 190H240L290 90H350V214H10z" fill="${W}" opacity=".55"/>`+`<circle cx="316" cy="34" r="17" fill="${Y}"/>`
 +pth('M54 88L180 128L306 88',B,4)+`<circle cx="180" cy="118" r="10" fill="${G}"/><ellipse cx="54" cy="84" rx="14" ry="9" fill="${G}"/><ellipse cx="306" cy="84" rx="14" ry="9" fill="${G}"/>`
 +`<path d="M160 164H200L196 188H164z" fill="${A}"/>`+pth('M180 136v5M180 150v5',B,5)+[[116,160],[132,180],[232,176],[246,156]].map(([x,y])=>`<path d="M${x} ${y}q6-12 14-14-2 12-14 14z" fill="${N}"/>`).join('')
 +T(14,60,'Clear plastic','Klar plast',{b:1})+lead(70,66,96,96)+T(196,66,'Stone','Sten',{b:1})+lead(204,72,186,110)+T(208,150,'Cup','Mugg')+T(78,206,'Wet leaves','Fuktiga löv',{s:12})+T(20,30,'Pit 50–60 cm deep','Grop 50–60 cm djup',{s:12})],
'fallout-protection':[()=>'More wall, roof and distance between you and outside = safer|Mer vägg, tak och avstånd mellan dig och utsidan = säkrare',()=>{const ok='var(--good)',c=(x,y,t,k)=>`<circle cx="${x}" cy="${y}" r="15" fill="${k}"/>`+T(x,y+5,t,t,{a:'middle',b:1,c:'var(--onmark)',s:15});
 return [0,1,2,3].map(i=>[0,1,2].map(j=>rect(166+j*48,26+i*34,48,34,'var(--fig)',A,3)).join('')).join('')+rect(166,162,144,34,'var(--fig)',A,3)+pth('M10 162H166M310 162H350',G,4)
 +`<path d="M26 116L70 82L114 116V162H26z" fill="var(--fig)" stroke="${A}" stroke-width="3"/>`+rect(26,162,88,34,'var(--fig)',A,3)
 +[30,60,110,140,190,230,280,320,336].map((x,i)=>`<circle cx="${x}" cy="${[70,58,74,150,16,16,16,60,120][i]}" r="3" fill="${R}"/>`).join('')
 +c(238,179,'A',ok)+c(238,77,'B',ok)+c(70,179,'B',ok)+c(238,43,'D',R)+c(190,111,'D',R)+c(70,138,'C',Y)
 +T(16,22,'A best  ·  B good','A bäst  ·  B bra',{b:1,s:12})+T(16,40,'C poor  ·  D bad','C svagt  ·  D dåligt',{b:1,s:12})+T(238,214,'Large building','Stor byggnad',{a:'middle',s:12})+T(70,214,'Small house','Litet hus',{a:'middle',s:12})}],
'rubble-tap':[()=>'Tap, do not shout|Knacka, ropa inte',()=>
 `<path d="M10 200L40 120L96 84L150 42L236 30L300 74L350 140V200z" fill="${G}" opacity=".5"/><path d="M84 194Q80 112 190 104T290 194z" fill="var(--fig)"/>`+L('60,130 170,70',G,16)+L('200,54 320,120',G,16)
 +H(150,150,13)+L('166,160 216,176',A,22)+L('220,180 270,186',A,12)+L('164,158 146,172 144,160',B,9)+L('172,154 196,130 232,128',A,9)+L('250,96 250,194',W,10)+pth('M262 118l12-6M264 130h14M262 142l12 6',R,4)
 +T(196,26,'Knock 3 times. Pause. Repeat.','Knacka 3 gånger. Paus. Upprepa.',{a:'middle',b:1})+T(14,56,'Cloth over','Tyg över',{s:12})+T(14,72,'mouth and nose','mun och näsa',{s:12})+lead(88,78,138,152)],
'ice-rescue':[()=>'Kick flat, pull, roll. Go back the way you came.|Sparka dig plan, dra, rulla. Samma väg tillbaka.',()=>
 rect(0,96,360,124,B,'none',0,0).replace('/>',' opacity=".28"/>')+rect(0,96,96,18,P,G,2)+rect(214,96,146,18,P,G,2)
 +H(188,88,12)+L('174,100 122,112',A,20)+L('118,114 70,126',A,11)+L('118,120 74,140',A,11)+L('184,102 226,88',A,9)+L('190,106 236,94',A,9)+L('228,80 234,98',R,5)+L('240,84 244,100',R,5)
 +pth('M58 124q-10-8-18 0M60 146q-12-6-20 4',B,4)+T(20,176,'2. Kick hard, body flat','2. Sparka hårt, kroppen plan',{b:1})+T(206,66,'1. Ice prods in the ice','1. Isdubbar i isen',{b:1})
 +arr(262,82,326,82,R,5)+T(246,136,'3. Roll away,','3. Rulla bort,',{b:1})+T(246,154,'do not stand','ställ dig inte upp',{b:1})+T(16,26,'First: control your breath. The cold shock','Först: få kontroll på andningen. Köldchocken',{s:12})+T(16,42,'becomes less after about 1 minute.','avtar efter ungefär 1 minut.',{s:12})],
'river-cross':[()=>'Pole upstream. Lean on it.|Stången uppströms. Luta dig på den.',()=>
 rect(0,120,360,100,B,'none',0,0).replace('/>',' opacity=".3"/>')+[140,166,192].map(y=>pth(`M340 ${y}q-14-8-28 0t-28 0M120 ${y}q-14-8-28 0t-28 0`,B,3)).join('')+arr(340,104,276,104,B,5)+T(346,92,'Current','Ström',{a:'end',b:1,c:B})
 +H(172,44,14)+L('170,70 164,116',A,24)+rect(128,62,26,46,Y,'none',0,8)+L('162,122 150,198',A,12)+L('170,122 184,198',A,12)+L('176,74 204,96 222,84',A,9)+L('230,44 216,204',W,6)
 +T(14,34,'Chest strap open, hip belt','Bröstremmen öppen, höft-',{s:12,b:1})+T(14,50,'ready to open','bältet redo att öppnas',{s:12,b:1})+lead(100,56,130,70)
 +T(246,40,'Move one thing','Flytta en sak',{s:12})+T(246,56,'at a time','i taget',{s:12})+T(180,214,'Faster than you walk? Do not cross.','Snabbare än du går? Gå inte över.',{b:1,c:R,s:12.5,a:'middle'})],
'layers':[()=>'Three layers. Open or remove one before you sweat.|Tre lager. Öppna eller ta av ett innan du svettas.',()=>{const b=(x,s,c,o='')=>`<path d="M${x-22*s} 58L${x-44*s} 78L${x-34*s} 118L${x-24*s} 112V168H${x+24*s}V112L${x+34*s} 118L${x+44*s} 78L${x+22*s} 58Q${x} 72 ${x-22*s} 58z" fill="${c}"/>${o}`;
 return b(62,.86,P,'').replace('/>',` stroke="${G}" stroke-width="3"/>`)+b(180,1,Y)+b(300,1.1,B,pth('M300 66V166','var(--fig)',3))+`<path d="M278 58q22-34 44 0" fill="${B}"/>`
 +T(62,34,'1. Dry','1. Torrt',{a:'middle',b:1,s:15})+T(180,34,'2. Warm','2. Varmt',{a:'middle',b:1,s:15})+T(300,20,'3. Windproof','3. Vindtätt',{a:'middle',b:1,s:15})
 +T(62,190,'Wool or synthetic','Ull eller syntet',{a:'middle',s:12})+T(180,190,'Wool, fleece, down','Ull, fleece, dun',{a:'middle',s:12})+T(300,190,'Shell jacket','Skaljacka',{a:'middle',s:12})+T(62,208,'Not cotton','Inte bomull',{a:'middle',s:12,b:1,c:R})}],
'latrine':[()=>'Far from water, downhill from the camp|Långt från vatten, nedanför lägret',()=>
 `<path d="M0 104H96V190H146V104H270Q290 128 330 128H360V220H0z" fill="${W}" opacity=".55"/><path d="M276 112Q292 128 330 128H360V112z" fill="${B}" opacity=".7"/>`+`<path d="M170 104q14-26 28-26t26 26z" fill="${W}"/>`
 +L('84,102 158,102',A,7)+H(121,50,12)+L('121,70 121,88',A,18)+L('118,92 104,90 104,102',A,9)+L('124,92 140,90 140,102',A,9)
 +pth('M148 70H284M148 64v12M284 64v12','var(--ink)',2.5)+T(216,58,'30 m or more','minst 30 m',{a:'middle',b:1})+T(320,102,'Water','Vatten',{a:'middle',b:1,c:B})
 +T(200,122,'Soil: cover each time','Jord: täck varje gång',{a:'start',s:12}).replace('x="200"','x="156"')+T(121,208,'Bottom above the groundwater','Botten ovanför grundvattnet',{a:'middle',s:12})],
'blast-room':[()=>'Two walls between you and outside. No windows.|Två väggar mellan dig och utsidan. Inga fönster.',()=>
 rect(24,20,312,170,'var(--fig)',A,8)+[[60,18],[150,18],[262,18],[60,188],[262,188]].map(([x,y])=>rect(x,y-2,46,8,B)).join('')
 +pth('M28 86H128M168 86H332M28 128H96M136 128H332M130 24V86M236 24V86M180 128V186','var(--fa)',5)
 +rect(130,90,120,35,'var(--good)').replace('/>',' opacity=".25"/>')+H(160,107,9)+H(186,107,9)+H(212,107,7,B)
 +T(74,60,'Window','Fönster',{a:'middle',s:12,c:R,b:1})+T(180,60,'Bad','Dåligt',{a:'middle',c:R,b:1})+T(286,60,'Bad','Dåligt',{a:'middle',c:R,b:1})+T(286,111,'Hallway: good','Hall: bra',{a:'middle',b:1,c:'var(--good)',s:12.5})
 +T(100,162,'Bad','Dåligt',{a:'middle',c:R,b:1})+T(256,162,'Bad','Dåligt',{a:'middle',c:R,b:1})+T(180,212,'Sit low, against an inner wall, away from doors','Sitt lågt mot en innervägg, bort från dörrar',{a:'middle',s:12})]
};
window.FIG=(id,l)=>{const f=F[id];if(!f)return'';lang=l;const c=f[0]().split('|')[l==='sv'?1:0];return `<figure class="fig"><svg viewBox="0 0 360 220" role="img" aria-label="${c}">${f[1]()}</svg><figcaption>${c}</figcaption></figure>`};
window.FIG.ids=Object.keys(F);
})();
