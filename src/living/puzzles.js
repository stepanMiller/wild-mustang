// Local paper theatre. The order of pieces is reproducible after a reload.
// All art is inline SVG: no asset requests, sprite fonts or remote helpers.
const palette = ['#ffbc58','#64d8ce','#fc8e73','#9fafff','#a4d979'];
const markNames = ['копыто','лапа','птичка','олень','заяц'];
const shapes = ['ромб','круг','треугольник','звезда','квадрат'];
const objects = ['звезда','конверт','молоток','гитара','фонарь','семена','щепка','уголь',
  'балка','скоба','колесо','ворота','подкова','лошадка','малый фонарь','круглый фонарь'];
const residents = ['Рэй','Роза','Бен','Сэм','Мира','Алекс','Капитан'];
// A parcel is paired with a person or a labelled supply box.
const shipments={
  ray:{4:[[2,2],[6,11],[1,1]]},
  ben:{18:[['Колесо',10],['Скоба',9],['Балка',8]],37:[['Балка',8],['Щепка',6],['Скоба',9]]},
  rose:{22:[[0,0],[3,3],[2,2]],45:[[0,4],[1,14],[2,15]],61:[['Форт',11],['Долина',12],[5,13]]},
  may:{33:[['Семена',5],['Щепка',6],['Уголь',7]]}
};
const stamp = [
  'M0 -21 21 0 0 21 -21 0Z',
  'M-20 0a20 20 0 1 0 40 0a20 20 0 1 0 -40 0Z',
  'M0 -22 23 17 -23 17Z',
  'M0 -22 7 -8 22 -6 11 5 14 21 0 13 -14 21 -11 5 -22 -6 -7 -8Z',
  'M-17 -17H17V17H-17Z',
];
const lineRoutes = [
  [0,1,5,6,2,3], [4,5,1,2,6,7], [0,4,5,1,2,6,7,3],
  [4,0,1,5,6,2,3,7], [0,1,2,6,7], [4,5,6,2,3],
  [0,4,5,6,2,3],[4,0,1,2,6,7],[0,1,5,6,7],[4,5,1,2,3]
];
// Clockwise from north. Straight tiles have two states, elbows have four.
const ports=[[0,1],[1,2],[2,3],[3,0],[0,2],[1,3]];
const forward=(r,delta)=>r<4?(r+delta)%4:4+((r+delta)%2);
const direction=(from,to)=>({[-4]:0,1:1,4:2,[-1]:3})[to-from];
function trackPlan(route,seed) {
  const solved=Array(8).fill(null);
  route.forEach((cell,i)=>{
    const sides=[i?direction(cell,route[i-1]):3,i+1<route.length?direction(cell,route[i+1]):1];
    solved[cell]=ports.findIndex(pair=>pair.every(side=>sides.includes(side)));
  });
  const tiles=solved.map((v,i)=>{
    if(v===null)return null;
    const offset=(i*5+seed*7)%4;
    return forward(v,v<4?offset:offset%2);
  });
  if(tiles[route[0]]===solved[route[0]])tiles[route[0]]=forward(tiles[route[0]],1);
  const last=route[route.length-1];
  if(tiles[last]===solved[last])tiles[last]=forward(tiles[last],1);
  return {route,tiles,solved};
}
export function traceRail({route,tiles}) {
  const connected=[];
  let cell=route[0],incoming=3;
  while(cell>=0&&cell<8&&!connected.includes(cell)){
    const edges=ports[tiles[cell]];
    if(!edges?.includes(incoming))break;
    connected.push(cell);
    const exit=edges.find(v=>v!==incoming);
    if(exit===1 && cell%4===3)return {connected,won:cell===route[route.length-1]};
    if(exit===3 && cell%4===0)break;
    cell+=[-4,1,4,-1][exit];incoming=(exit+2)%4;
  }
  return {connected,won:false};
}
function permute(entries,v){
  const result=[],pool=entries.slice();
  while(pool.length){
    result.push(pool.splice(v%pool.length,1)[0]);
    v=Math.floor(v/(pool.length+1));
  }
  return result;
}
export function puzzlePlan(kind,variant=0) {
  const v=Math.abs(Math.trunc(Number(variant)||0))%100;
  const hand=permute([0,1,2,3,4],(v*67+18)%120);
  if(kind==='tracks'){
    // The first tracks at the ford and the springs always belong to horses.
    if(v===2||v===9||v===51)hand.unshift(...hand.splice(hand.indexOf(0),1));
    return {target:hand[0],lanes:permute(hand.slice(0,3),v%6),v};
  }
  if(kind==='song'){
    // Bell's two-beat call comes back on the platform and in Alex's song.
    if(v===7||v===60)return {notes:[2,2,1,1],v,pairs:true};
    if(v===68)return {notes:[2,2,1,1,4],v,pairs:true};
    if(v===37||v===54)return {notes:hand.slice(0,3),v};
    const pattern=[[0,1,2],[0,1,0,2],[0,1,2,1],[0,0,1,2],[0,1,2,3,0]][v%5];
    return {notes:pattern.map(i=>hand[i]),v};
  }
  if(kind==='bridge'||kind==='cargo'){
    const slots=hand.slice(0,kind==='bridge'?3+(v%2):3);
    const order=permute(slots,1+v%(slots.length===4?23:5));
    return {slots,order,v};
  }
  if(kind==='wire')return {...trackPlan(lineRoutes[v%lineRoutes.length],Math.floor(v/10)),v};
  throw new RangeError('Unknown prairie puzzle');
}

const svg=(view,content,cls='')=>`<svg class="${cls}" viewBox="${view}" aria-hidden="true" focusable="false" fill="none" stroke-linecap="round" stroke-linejoin="round">${content}</svg>`;
const circle=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const path=(d,fill,stroke='none',width=1)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const stroke=(d,c,w=2)=>path(d,'none',c,w);
const g=(x,y,art,s=1,turn=0)=>`<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})">${art}</g>`;
const rect=(x,y,w,h,r,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
const many=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
const wood='#7b422a',ink='#162735',cream='#ffedbd',gold='#ffca68',bright='#7df2ce';
function print(id,c){
  switch(id) {
    case 0:return path('M-9 10C-33 -25 33 -25 9 10L4 10C22 -14 -22 -14 -4 10Z',c)+path('M-5 -4Q0 -10 5 -4L0 6Z',c);
    case 1:return path('M-10 6Q-5 -4 0 -4Q6 -3 10 6Q12 13 0 10Q-13 13 -10 6',c)+many(4,i=>circle(-12+i*8,i===0||i===3?-4:-11,3.6,c));
    case 2:return stroke('M0 12V-14M-11 -8L0 3 12 -8',c,4);
    case 3:return path('M-3 -14Q-18 6 -5 9Q2 8 -3 -14M3 -14Q18 6 5 9Q-2 8 3 -14',c)+circle(-6,13,2,c)+circle(6,13,2,c);
    case 4:return path('M-8 -14C-14 -14 -13 5 -7 5S-3 -14 -8 -14M8 -14C14 -14 13 5 7 5S3 -14 8 -14',c)+circle(-4,10,3,c)+circle(4,14,3,c);
  }
}
const tuft=(x,y,s=1)=>g(x,y,path('M0 0l-11 -9 9 5 1 -12 4 13 7 -5 -4 8Z','#7f7541')+path('M0 0l-4 -9 5 6 9 -9 -6 12Z','#a49b55'),s);
const stone=(x,y,s=1)=>g(x,y,path('M-11 2l3 -9 10 -3 9 6 -3 6Z','#875e49')+path('M-11 0l3 -7 10 -3 5 4 -7 5Z','#c69c76'),s);
function lane(id,index,v,bySize=false){
  const bend=12+v%7;
  const theta=(v*.53+index)*2;
  const prints=many(8,i=>{
    const x=86+Math.sin(i*.86+theta)*bend+(i%2?6:-6);
    const size=bySize?(id===0 ? .43 : .86):.75;
    return g(x,202-i*24,print(bySize?0:id,'#653c2b'),size,Math.cos(i*.86+theta)*26);
  });
  const bg=['#e5b677','#f0c58a','#e2ad72'][Math.floor(v/3)%3];
  return svg('0 0 174 224',
    rect(0,0,174,224,15,bg)+
    path('M0 137Q21 78 0 30L0 0H38Q52 39 30 90Q7 170 48 224H0ZM174 0H136Q154 54 126 123Q114 175 153 224H174Z','#d29c63')+
    path('M0 0H174V19Q137 0 116 10Q60 24 0 10Z','#c38d58')+
    many(31,i=>circle((i*61+v)%170+2,(i*67+v)%220+2,1+(i%2)*.35,'#b4814c77'))+
    stone(15,39,1.15)+stone(27,48,.72)+tuft(11,59,.8)+tuft(155,195,1.5)+tuft(143,192,.75)+stone(38,192,1.22)+tuft(34,194)+tuft(137,51)+stone(150,95,1.12)+prints);
}
function bell(i) {
  const c=palette[i];
  return svg('0 0 100 139',
    stroke('M50 0V36','#583b26',7)+stroke('M49 0V36','#eeb871',3)+
    g(50,19,stroke('M-9 4Q0 -2 9 4M-8 8Q0 2 8 8',wood,4)+stroke('M-9 3Q0 -3 9 3M-8 7Q0 1 8 7',gold))+
    `<g class="wpz-sway">`+
    circle(50,42,12,'#7b4628')+circle(50,41,10,cream)+circle(50,41,6,ink)+
    circle(50,118,12,'#af6121')+circle(49,116,9,gold)+
    path('M10 104C27 88 11 44 50 44S73 88 90 104L90 112H10Z',c,ink,4)+
    path('M50 46Q73 48 70 85Q70 96 76 105H90C75 88 87 45 50 46Z','#49283955')+
    stroke('M29 72Q30 56 41 55','#ffffffb0',6)+
    circle(50,79,17,ink)+g(50,79,path(stamp[i],c),.56)+
    rect(6,103,88,15,7,ink)+rect(8,103,84,11,5,c)+stroke('M14 106H59','#fff8cb',2)+'</g>');
}
function plank(id,filled){
  if(!filled)return svg('0 0 80 96',
    rect(3,4,74,88,10,'#0c2637bb')+`<path d="${stamp[id]}" transform="translate(40 48)" stroke="#fff5cd" stroke-width="3.5" stroke-dasharray="4 6"/>`);
  return svg('0 0 80 96',rect(3,6,74,88,8,'#4c2e24')+rect(4,3,72,86,7,'#c47a3d')+
    rect(5,3,70,80,6,'#eda65e')+stroke('M12 8H68','#ffdb94',4)+
    stroke('M9 52Q14 28 11 19M17 40L15 69M63 25Q59 34 63 47T64 70M69 25L70 59M27 76L27 68','#c18042',1.5)+
    [[16,16],[16,74],[64,16],[64,74]].map(([x,y])=>circle(x,y,3.5,wood)+circle(x-.6,y-.7,2,'#e3ddbd')).join('')+
    g(40,45,path(stamp[id],palette[id],wood,3)));
}
function stream(v){
  const water=['#3b91a0','#3986a6','#297f87'][v%3];
  const bank=path('M-2 0H65L81 13L68 39L84 74L71 119L92 150H-2Z','#ab7c47')+
    path('M-2 0H58L73 13L60 39L76 74L63 119L80 150H-2Z','#6b9a59')+
    tuft(40,25,1.5)+stone(23,128,1.6)+tuft(45,136)+stone(64,14);
  return svg('0 0 544 148',rect(0,0,544,148,0,water)+
    many(28,i=>stroke(`M${77+(i*149)%386} ${(i*11)%145}q-6 10 0 19`,'#9bdae28c',2))+
    bank+'<g transform="translate(544 148) rotate(180)">'+bank+'</g>'+
    [41,109].map(y=>stroke(`M39 ${y}H504`,wood,16)+stroke(`M39 ${y-5}H504`,'#e59851',3)+
    circle(37,y,13,wood)+circle(37,y-4,11,'#fec876')+circle(508,y,13,wood)+circle(508,y-4,11,'#fec876')).join(''),'wpz-water');
}
function item(id,empty) {
  const c=empty?'#112f3a':palette[id%5], dark=empty?c:ink, paper=empty?c:cream;
  switch(id){
    case 5:return many(3,i=>g(0,0,path('M0 -24Q16 -6 0 -4Q-16 -6 0 -24',c,dark,1),1,i*120));
    case 6:return path('M-19 19L-5 -11 21 -22 8 -1 12 2Z',paper,dark,2)+stroke('M-8 9L7 -8',dark,2);
    case 7:return path('M-20 -4L-9 -18 11 -20 23 -1 14 16 -9 20 -20 9Z',empty?c:'#475063',empty?c:'#e1dcce',2)+
      path('M-18 -4L-8 -16 10 -18 5 -5Z',empty?c:'#9baabd');
    case 8:return g(0,0,rect(-25,-9,50,18,3,paper)+stroke('M-20 -4H9M-7 4H20',dark,2),1,-35);
    case 9:return path('M-21 -17H21V17H10V-6H-10V17H-21Z',c,dark,2)+circle(-15,-12,2,paper)+circle(15,-12,2,paper);
    case 10:return many(4,i=>g(0,0,stroke('M0 -20V20',paper,4),1,45*i))+
      stroke('M-20 0a20 20 0 1 0 40 0a20 20 0 1 0 -40 0Z',c,6)+circle(0,0,5,c);
    case 11:return path('M-20 19V-19H-11V-12H-5V-19H5V-12H11V-19H20V19H7V4A7 7 0 0 0 -7 4V19Z',paper,dark,2);
    case 12:return g(0,1,print(0,c),1.36);
    case 13:return path('M-22 -5L-18 -11 2 -10 8 -21 14 -23 19 -11 22 -9 18 -4 12 -6 9 4 10 19 4 19 0 6 -10 6 -14 19 -20 19 -16 2Z',c,dark,1.5);
    case 14:return g(0,0,item(4,empty),.59);
    case 15:return circle(0,1,18,paper)+rect(-8,-21,16,6,1,c)+rect(-9,16,18,6,2,c)+stroke('M0 -10V11',c,6);
  }
  const images=[
    path(stamp[3],c,dark,2)+circle(0,0,6,paper)+circle(0,0,4,c),
    rect(-22,-16,44,32,3,paper)+stroke('M-20 -13L0 1 20 -13M-20 13L-8 0M20 13L8 0',dark,2.5)+circle(0,0,5,c),
    g(0,0,rect(-4,-10,8,34,2,c)+rect(-18,-15,26,12,2,paper)+path('M6 -15L21 -6 6 -4Z',paper)+stroke('M-2 12H2M-2 17H2',dark),1,33),
    g(0,0,circle(0,11,13,c)+circle(0,-1,10,c)+rect(-4,-22,8,26,1,paper)+circle(0,4,5,dark)+rect(-6,-26,12,7,2,c)+stroke('M-5 15H5',paper,2),1,37),
    stroke('M-10 -9V-15C-10 -29 10 -29 10 -15V-9',c,4)+rect(-14,-8,28,23,3,paper)+rect(-17,-13,34,6,2,c)+rect(-18,14,36,7,3,c)+path('M0 -5C14 16 -13 16 0 -5',c)
  ];
  return images[id];
}
function face(id){
  // The same wardrobe as the neighbours in the 3D town.
  const skin=['#f7b27c','#f5b586','#ad6045','#da9060','#d88954','#e0ac82','#ab654b'][id];
  const hair=['#603429','#562823','#3d2828','#452527','#75301e','#33231a','#e5c192'][id];
  const hat=['#e7a452','#bd4748','#846256','#74526c','#288379','#ae7347','#365287'][id];
  const jacket=['#396b84','#ad374c','#9e5636','#903a49','#238782','#8a5a32','#365f91'][id];
  const scarf=['#e94731','#fbd56d','#70bdb2','#52bdc3','#ffb33e','#b2402e','#ffc54b'][id];
  const long=id===1||id===4;
  return g(0,0,rect(-21,-15,42,long?43:25,14,hair)+
    path('M-27 29Q-26 9 0 9T27 29Z',jacket)+
    path('M-11 13L0 28 11 13Z',scarf)+
    circle(-17,1,5,skin)+circle(17,1,5,skin)+rect(-17,-17,34,34,15,skin)+
    circle(-6,0,2.1,ink)+circle(6,0,2.1,ink)+stroke('M-5 7Q0 13 5 7','#7b3b2d',2)+
    (id===0||id===2||id===6?path('M0 6Q-6 1 -13 10Q-4 13 0 9Q4 13 13 10Q6 1 0 6',hair):'')+
    (long?many(3,i=>circle(17,11+i*5,5,hair))+circle(16,27,3.5,scarf):'')+
    path('M-18 -13L-15 -25Q-10 -31 0 -26Q10 -31 15 -25L18 -13Z',hat)+
    stroke('M-14 -15H14',hair,5)+stroke('M-27 -13Q0 -6 27 -13',wood,7)+stroke('M-27 -15Q0 -8 27 -15',hat,5)+
    (id===0?g(0,-16,path(stamp[3],'#fff3be'),.28):''));
}
function parcel(id,letter){
  if(letter)return svg('0 0 148 100',rect(13,11,122,83,6,wood)+rect(13,7,122,81,6,cream)+
    stroke('M16 10L74 60 132 10M16 85L58 44M132 85L90 44','#dc904b',4)+
    circle(74,47,29,'#ad3a2c')+circle(74,47,25,ink)+g(74,47,item(id,false),.85));
  return svg('0 0 148 100',rect(21,15,106,79,8,wood)+rect(21,9,106,76,8,'#ce8141')+
    rect(21,9,106,22,6,'#e9a557')+stroke('M21 32H127M44 10V85M104 10V85',wood,4)+
    stroke('M42 10V85M102 10V85','#f6c976',3)+
    rect(15,8,118,10,4,'#d88d49')+stroke('M20 9H128','#ffdd92',3)+
    circle(74,49,30,wood)+circle(74,47,28,ink)+g(74,47,item(id,false),.93));
}
const destination=who=>residents[who]||who;
function label([who,id],done){
  const person=typeof who==='number',x=person?117:81,y=person?47:35;
  return svg('0 0 162 98',(person?g(42,38,face(who),1.12):rect(29,4,104,63,7,wood)+rect(25,3,112,11,4,'#cf8a44'))+
    circle(x,y,32,done?bright:'#e1d7ba')+
    '<text x="'+(person?42:81)+'" y="89" text-anchor="middle" fill="#fff3dd" font-family="system-ui,sans-serif" font-size="18" font-weight="700">'+destination(who)+'</text>'+
    g(x,y,item(id,!done))+(done?g(x+24,y-23,circle(0,0,11,bright)+stroke('M-6 0l4 4 7 -8',ink,3)):''));
}
function rail(r,fed,cable) {
  if(r===null)return svg('0 0 100 100',stone(35,68,2.2)+tuft(62,62,2.2)+stone(64,74));
  const track=r<4?'M50 -2V0A50 50 0 0 0 100 50H102':'M50 -2V102';
  if(cable){
    const end=(x,y)=>circle(x,y,14,wood)+circle(x,y,10,'#df9b45')+circle(x-2,y-3,5,cream);
    return svg('0 0 100 100',g(50,50,g(-50,-50,stroke(track,ink,24)+
      stroke(track,fed?'#fff1aa':'#d68048',15)+stroke(track,fed?'#ffcd58':'#ffb86e',6)+
      end(50,0)+(r<4?end(100,50):end(50,100))),1,(r%4)*90));
  }
  const ties=r<4?many(6,i=>{
    const a=i*Math.PI/10;
    return g(100-50*Math.cos(a),50*Math.sin(a),rect(-23,-5,46,10,2,wood)+stroke('M-19 -3H19','#df9a52'),1,-18*i);
  }):many(6,i=>rect(29,5+i*16,42,10,2,wood)+stroke('M31 '+(7+i*16)+'h38','#df9a52'));
  const edge=fed?'#ffe278':'#c1d6d3';
  return svg('0 0 100 100',g(50,50,g(-50,-50,stroke(track,'#173344',31)+ties+stroke(track,ink,25)+stroke(track,edge,21)+stroke(track,'#354452',12)),1,(r%4)*90));
}
function signal(motor,lit){
  if(motor)return svg('0 0 100 110',rect(15,35,70,55,10,'#c47640')+
    rect(28,23,44,14,5,gold)+rect(8,90,84,8,3,cream)+circle(50,61,25,ink)+circle(50,61,21,'#37616e')+
    path('M55 42L33 64H49L43 81L67 57H51Z',lit?bright:gold));
  return svg('0 0 100 110',circle(50,49,36,lit?'#ffda6599':'#183946')+
    g(50,57,item(4,false),1.8)+circle(50,58,10,lit?gold:'#537284'));
}
function locomotive(){
  return svg('0 0 100 110',circle(63,22,10,'#ffffff91')+circle(49,14,13,'#ffffff88')+
    path('M55 56L50 30H74L68 56Z','#394960')+rect(48,29,28,7,2,gold)+
    rect(10,35,35,45,3,'#da5c3d')+rect(15,40,23,18,2,'#bce5db')+rect(5,29,45,8,2,gold)+
    rect(43,51,38,27,4,'#2e8796')+rect(69,52,5,25,1,cream)+
    circle(83,58,7,gold)+circle(83,58,4,'#fffdda')+
    path('M9 73H86L98 89H10Z','#e16339')+
    [23,54,79].map((x,i)=>circle(x,84,15-i*2,ink)+circle(x,84,11-i*2,'#ffaf5d')+circle(x,84,6-i,'#a65427')).join('')+
    stroke('M23 84H54',cream,5));
}
function station(){
  return svg('0 0 100 110',rect(12,47,76,45,3,'#c87b45')+rect(38,62,24,31,2,ink)+rect(18,61,13,16,2,cream)+rect(69,61,13,16,2,cream)+
    path('M2 54L20 31H80L98 54Z','#e45437')+rect(35,18,30,39,2,'#f1b765')+path('M27 23L50 5L73 23Z','#b54832')+
    circle(50,38,12,ink)+circle(50,38,10,cream)+stroke('M50 31V38L55 42',ink,2.5)+stroke('M7 93H93','#ffce84',5));
}
const question=svg('0 0 24 24',stroke('M6 8C6 -1 21 1 17 10Q16 12 12 14V15',gold,3)+circle(12,20,1.8,gold));
const replay=svg('0 0 24 24',stroke('M4 10A8 8 0 1 1 7 19M4 4V10H10',gold,2.7));
const button=(index,title,art,cls)=>`<button type="button" data-wpz="${index}" aria-label="${title}" class="wpz-key ${cls}">${art}</button>`;

/** Call the returned cleanup function when leaving a scene or closing the dialog. */
export function puzzle({parent,kind,variant=0,actor,tone=()=>{},win=()=>{}}) {
  const spec=puzzlePlan(kind,variant);
  const root=parent.ownerDocument.createElement('section');
  root.className='wpz wpz-'+kind;
  root.innerHTML=`<div class="wpz-strip"><div class="wpz-prompt" role="status"></div>
    ${button('guide',kind==='song'?'Послушать ещё раз':'Подсказка',kind==='song'?replay:question,'wpz-help')}</div>
    <div class="wpz-stage"></div>`;
  parent.append(root);
  const stage=root.querySelector('.wpz-stage'), prompt=root.querySelector('.wpz-prompt');
  const key=k=>root.querySelector('[data-wpz="'+k+'"]');
  const timers=new Set();
  let dead=false,won=false,click,guide;
  function cancel(){
    for(const id of timers)clearTimeout(id);
    timers.clear();
  }
  function later(ms,fn){
    const id=setTimeout(()=>{timers.delete(id);if(!dead&&root.parentNode===parent)fn();},ms);
    timers.add(id);
  }
  function say(words){prompt.innerHTML=words;}
  function hint(index){
    root.querySelectorAll('.wpz-show').forEach(el=>el.classList.remove('wpz-show'));
    if(index!=null)key(index).classList.add('wpz-show');
  }
  function sound(index){
    try {tone(index)?.catch?.(()=>{});}catch{/* The visual sequence also works on mute. */}
  }
  function finish(words){
    if(won||dead)return;
    cancel();won=true;say(words);hint(null);
    root.classList.add('wpz-won');
    root.querySelectorAll('button').forEach(k=>k.disabled=true);
    later(450,win);
  }
  if(kind==='tracks'){
    const {target,lanes,v}=spec;
    const sample=svg('-20 -20 40 40',circle(0,0,20,gold)+g(0,0,print(target,wood),.92),'wpz-sample');
    const bySize=actor==='dawn'&&v===51;
    const question=bySize?'Где самые маленькие следы?':'На какой тропе такие следы?';
    say(sample+question);
    stage.innerHTML=lanes.map((id,i)=>button(i,'Тропа '+(i+1)+', '+
      (bySize?(id===target?'маленькие следы':'крупные следы'):markNames[id]),lane(id,i,v,bySize),'wpz-lane')).join('');
    guide=()=>hint(lanes.indexOf(target));
    click=i=>{
      if(lanes[i]===target){
        key(i).classList.add('wpz-ok');sound(3);finish('Тропа найдена!');
      }else{
        key(i).classList.add('wpz-faded');
        say(sample+(bySize?'Сравни размеры следов.':'Сравни следы с образцом.'));
        if(stage.querySelectorAll('.wpz-faded').length>1)guide();
      }
    };
  } else if(kind==='song'){
    const {notes}=spec;
    let cursor=0;
    stage.innerHTML='<div class="wpz-score">'+notes.map(i=>svg('0 0 64 64',circle(32,32,30,'#091c2b')+g(32,32,path(stamp[i],palette[i]),.83))).join('')+'</div>'+
      '<div class="wpz-chimes">'+many(5,i=>button(i,'Колокольчик, '+shapes[i],bell(i),'wpz-bell'))+'</div>';
    const signs=[...stage.querySelector('.wpz-score').children];
    if(spec.pairs)signs[2].style.marginLeft='4%';
    const reset=()=>root.querySelectorAll('.wpz-ring').forEach(el=>el.classList.remove('wpz-ring'));
    const next=()=>signs[cursor]?.classList.add('wpz-next');
    function play(i,n){
      reset();sound(i);
      key(i).classList.add('wpz-ring');
      if(n!=null)signs[n].classList.add('wpz-ring');
      later(370,reset);
    }
    guide=()=>{
      cancel();hint(null);reset();
      say('Смотри и слушай.');
      const beat=n=>spec.pairs?180+n*455+Math.floor(n/2)*360:180+n*620;
      notes.forEach((i,n)=>later(beat(n),()=>play(i,n)));
      later(beat(notes.length),()=>{say('Повтори мелодию слева направо.');next();});
    };
    click=i=>{
      cancel();reset();hint(null);
      if(i!==notes[cursor]){
        play(i);say('Вот следующий звук.');hint(notes[cursor]);next();return;
      }
      play(i,cursor);signs[cursor].classList.remove('wpz-next');
      signs[cursor++].classList.add('wpz-played');
      if(cursor===notes.length)finish('Мелодия прозвучала!');
      else {say('Теперь следующий звук.');next();}
    };
    guide();
  } else if(kind==='wire'){
    const {route,tiles,solved}=spec;
    const motor=actor==='tom'&&spec.v===40;
    const cable=motor||(actor==='nell'&&spec.v!==62);
    const startRow=Math.floor(route[0]/4),endRow=Math.floor(route[route.length-1]/4);
    say(cable?(motor?'Соедини провода. Запусти мотор!':'Поверни провода. Зажги фонарь!'):'Поверни рельсы. Соедини поезд и вокзал.');
    stage.innerHTML=`<div class="wpz-line"><div style="grid-row:${startRow+1};grid-column:1" class="wpz-stop wpz-engine">${cable?station():locomotive()}</div>
      ${tiles.map((r,i)=>{
        const inner=r==null?'<div class="wpz-rock">'+rail(null)+'</div>':button(i,'Повернуть участок '+(i+1),'','wpz-track');
        return `<div style="grid-row:${Math.floor(i/4)+1};grid-column:${2+i%4}">${inner}</div>`;
      }).join('')}
      <div style="grid-row:${endRow+1};grid-column:6" class="wpz-stop wpz-depot">${cable?signal(motor,false):station()}</div></div>`;
    const draw=()=>{
      const {connected,won:complete}=traceRail(spec);
      for(const i of route){
        const fed=connected.includes(i);
        key(i).innerHTML=rail(tiles[i],fed,cable);
        key(i).classList.toggle('wpz-fed',fed);
      }
      if(complete){
        if(cable)stage.querySelector('.wpz-depot').innerHTML=signal(motor,true);
        finish(cable?(motor?'Мотор заработал!':'Фонарь загорелся!'):'Путь открыт!');
      }
    };
    let helping=false;
    guide=()=>{
      helping=true;
      const next=route.find(i=>tiles[i]!==solved[i]);
      if(next!==undefined){say('Поверни подсвеченный участок.');hint(next);}
    };
    click=i=>{
      tiles[i]=forward(tiles[i],1);sound(tiles[i]%5);draw();
      if(!won&&helping)guide();
    };
    draw();
  } else {
    const {slots,order,v}=spec,isBridge=kind==='bridge';
    let selected=null;
    const dispatch=id=>shipments[actor]?.[v]?.[slots.indexOf(id)]||[id,id];
    const letter=actor==='ray'||(actor==='rose'&&v===22);
    const sockets=slots.map((id,i)=>button('s'+i,isBridge?'Паз, '+shapes[id]:destination(dispatch(id)[0]),
      isBridge?plank(id,false):label(dispatch(id),false),'wpz-slot')).join('');
    const picks=order.map((id,i)=>button('p'+i,isBridge?'Доска, '+shapes[id]:'Посылка, '+objects[dispatch(id)[1]],
      isBridge?plank(id,true):parcel(dispatch(id)[1],letter),'wpz-pick')).join('');
    stage.innerHTML=`<div class="wpz-berth">${isBridge?stream(v):''}
      <div class="wpz-row">${sockets}</div></div><div class="wpz-row wpz-bench">${picks}</div>`;
    const done=new Set();
    const ask=()=>say(isBridge?'Выбери доску и подходящий паз.':letter?'Выбери письмо и найди тень печати.':'Выбери посылку и найди её тень.');
    const piece=k=>Number(k.slice(1));
    const idOf=k=>k[0]==='s'?slots[piece(k)]:order[piece(k)];
    const other=k=>k[0]==='s'?'p'+order.indexOf(idOf(k)):'s'+slots.indexOf(idOf(k));
    guide=()=>hint(selected?other(selected):'p'+order.findIndex(id=>!done.has(id)));
    click=k=>{
      if(!selected||k[0]===selected[0]){
        hint(null);
        if(selected){key(selected).classList.remove('wpz-active');key(selected).setAttribute('aria-pressed','false');}
        if(selected===k){selected=null;ask();return;}
        selected=k;key(k).classList.add('wpz-active');key(k).setAttribute('aria-pressed','true');
        say(isBridge?(k[0]==='s'?'Найди такую доску.':'Куда она подойдёт?'):(k[0]==='s'?'Найди рисунок по тени.':'Куда это отправить?'));
        return;
      }
      if(idOf(k)!==idOf(selected)){
        say(isBridge?'Смотри на форму знака.':'Сравни рисунок и тень.');guide();return;
      }
      hint(null);
      const id=idOf(k),s=key('s'+slots.indexOf(id)),p=key('p'+order.indexOf(id));
      done.add(id);sound(id);
      s.innerHTML=isBridge?plank(id,true):label(dispatch(id),true);
      for(const el of [s,p]){
        el.disabled=true;el.classList.remove('wpz-active');el.classList.add('wpz-ok');el.removeAttribute('aria-pressed');
      }
      selected=null;
      if(done.size===slots.length)finish(isBridge?'Все доски на месте!':'Всё на своих местах!');
      else ask();
    };
    ask();
  }
  function press(e){
    const b=e.target.closest('button[data-wpz]');
    if(dead||won||!b||b.disabled||!root.contains(b))return;
    e.stopPropagation();
    const k=b.dataset.wpz;
    if(k==='guide')guide();
    else click(/^\d+$/.test(k)?Number(k):k);
  }
  root.addEventListener('click',press);
  return ()=>{dead=true;cancel();root.removeEventListener('click',press);root.remove();};
}
