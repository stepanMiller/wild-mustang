// False fronts, boardwalks and painted signs, built in local coordinates.
// Each building faces its street along local +Z.
const heart=0x493b34,pine=0x86674d,plank=0xad8a66,plank2=0xbb9974;
const ivory=0xd6c8ab, glass=0x91adb0, light=0xffda96, brass=0xaf8758, slate=0x747670, red=0x8f594c;
const brick=0x995e47,foundation=0x887969;
const saloon=0x884d42,store=0x647e74,sheriff=0x687b86,post=0xab8256,station=0x8d5849;
const wallPaint=new Set([saloon,store,sheriff,post,station,0x8a6254,0x896e59]);
function joinery(tint,lit){
  if(tint===glass)return 4;
  if(tint===brick||tint===foundation)return 3;
  if(wallPaint.has(tint))return 1;
  if(tint===slate||tint===0x728092)return 2;
  if(lit||tint===brass||tint===light)return 5;
  return [heart,pine,plank,plank2,ivory,0x956043].includes(tint)?0:5;
}
const {PI,cos,sin}=Math;
const both=[-1,1];

export function tower({at,pole,box,hAt,block},x,z,height=5){
  at(x,hAt(x,z),z,.28);
  for(const a of both)for(const b of both){
    pole(heart,[a*1.4,-1,b*1.4],[a*1.04,height,b*1.04],.19,.17);
    pole(plank,[a*1.37,.5,b*1.37],[a*1.05,height-.22,-b*1.05],.09);
    pole(plank,[a*1.37,.5,b*1.37],[-a*1.05,height-.22,b*1.05],.09);
  }
  box(heart,0,height,0,3.8,.36,3.8);
  pole(pine,[0,height,0],[0,height+3.25,0],1.69,1.69,18);
  for(let i=0;i<18;i++){
    const a=2*PI*i/18;
    box(i%3===0?plank2:plank,1.675*sin(a),height+1.63,1.675*cos(a),.54,3.19,.08,[0,a,0]);
  }
  for(const y of [.36,1.67,2.97])pole(slate,[0,height+y-.1,0],[0,height+y+.1,0],1.77,1.77,18);
  pole(slate,[0,height+3.24,0],[0,height+4.58,0],2.12,.11,16);
  pole(brass,[0,height+4.52,0],[0,height+4.9,0],.19,.1,8);
  pole(slate,[0,height+.45,1.6],[0,height+.1,3.25],.14);
  pole(slate,[0,height+.14,3.25],[0,height-.7,3.25],.14);
  block(x,z,1.72,height+4.9);
}

function shop(b,x,z,yaw,title,paint,edge,floors=1){
  const {at,point,box,pole,rock,polygon,label,hAt,block}=b;
  // Lift the sill only enough to keep the veranda out of the uphill bank.
  const street=(u,v)=>hAt(x+u*cos(yaw)+v*sin(yaw),z-u*sin(yaw)+v*cos(yaw));
  const floor=Math.max(street(0,0),street(-3.89,4.7)-.47,street(3.89,4.7)-.47);
  const roof=3.82+(floors-1)*2.65;
  at(x,floor,z,yaw);
  // Contact geometry extends well into the sloping terrain.
  box(foundation,0,-1,0,7.38,3.065,5.52);
  box(paint,0,roof*.5+.27,0,7.2,roof-.45,5.36);
  // Thin weatherboards are carried by the seamless siding map; the sill and
  // drip moulding have a real profile against the sunlight.
  box(pine,0,.57,0,7.37,.16,5.5);
  box(edge,0,roof-.14,0,7.42,.14,5.55);
  for(const side of both){
    for(const z of [-2.68,2.68])box(edge,3.56*side,roof*.5,z,.19,roof,.175);
    for(const z of [-1.1,1.1]){
      box(heart,3.614*side,2,z,.1,1.48,1.17);
      box(glass,3.67*side,2,z,.04,1.21,.94,null,true);
      box(heart,3.71*side,2,z,.04,.07,.97);
      box(heart,3.71*side,2,z,.04,1.25,.07);
    }
    box(slate,side*1.88,roof+.58,-.1,4.14,.23,5.93,[0,0,-side*.295]);
    box(pine,side*1.86,roof+.5,-3,4.22,.22,.15,[0,0,-side*.295]);
  }
  polygon(paint,[[-3.6,roof,-2.69],[0,roof+1.1,-2.69],[3.6,roof,-2.69]]);
  box(heart,0,roof+1.21,-.1,.33,.15,5.87);
  box(brick,2,roof+.83,-1.76,.58,2.48,.61);
  box(brick,2,roof+2.05,-1.76,.75,.24,.76);
  box(heart,0,.28,3.5,7.94,.45,1.98);
  for(let i=0;i<6;i++)box(i%2?plank:plank2,0,.56,2.85+i*.302,7.97,.115,.278);
  const count=Math.max(1,Math.min(5,Math.ceil((floor+.46-street(0,4.66))/.28)));
  for(let i=0;i<count;i++){
    const tread=4.69+i*.36;
    box(i%2?pine:plank,0,.22-.245*i,tread,2.85,.342,.4);
    for(const side of both){
      const post=side*1.14,drop=Math.max(.15,floor+.22-.245*i-street(post,tread)+.25);
      box(heart,post,.22-.245*i-drop*.5,tread,.15,drop,.15);
    }
  }
  // Continuous timber stringers transfer the weight of every tread to the
  // street, including when the last tread lies on a sloping bank.
  for(const side of both){
    const rise=(count-1)*.245+.24,run=(count-1)*.36+.44;
    box(heart,side*1.20,.18-rise*.5,4.48+run*.5,.13,.22,Math.hypot(run,rise),[Math.atan2(rise,run),0,0]);
    for(const dx of [1.48,3.69]){
      const sx=side*dx;
      box(edge,sx,1.98,4.23,.15,2.8,.15);
      for(const h of [.8,2.96])box(heart,sx,h,4.23,.235,.31,.235);
      box(edge,sx+.22*side,2.94,4.22,.115,.8,.11,[0,0,-side*.7]);
      const drop=Math.max(.12,floor+.51-street(sx,4.21)+.23);
      box(heart,sx,.51-drop*.5,4.21,.19,drop,.19);
    }
    for(const y of [.99,1.37])box(pine,side*2.58,y,4.22,2.22,.122,.122);
    const wx=side*2.26;
    for(let i=0;i<floors;i++){
      const wy=2.01+i*2.63;
      box(heart,wx,wy,2.75,1.72,1.77,.18);
      box(glass,wx,wy,2.845,1.3,1.44,.03,null,true);
      for(const m of both)box(edge,wx+m*.73,wy,2.925,.126,1.7,.19);
      for(const h of [wy-.86,wy+.86])box(edge,wx,h,2.915,1.87,.156,.26);
      box(pine,wx,wy,2.895,1.37,.095,.08);box(pine,wx,wy,2.9,.077,1.53,.1);
    }
    // Oil lamps hang from the edge of the boardwalk.
    pole(heart,[side*3.35,2.9,4.49],[side*3.35,3.4,4.49],.032);
    pole(light,[side*3.35,2.66,4.49],[side*3.35,3.02,4.49],.13,.146,6,true);
    pole(heart,[side*3.35,3.02,4.49],[side*3.35,3.18,4.49],.25,.038);
    pole(brass,[side*3.35,2.61,4.49],[side*3.35,2.68,4.49],.17);
  }
  box(heart,0,1.81,2.76,1.89,2.54,.2);
  for(const s of both){
    box(plank,s*.377,1.76,2.9,.71,2.3,.14);
    box(pine,s*.377,1.17,2.983,.49,.75,.05);
    box(glass,s*.377,2.26,2.983,.5,.87,.05,null,true);
    rock(brass,s*.15,1.69,3.08,.09,.09,.11);
  }
  if(floors===2){
    box(heart,0,4.6,2.76,1.89,2.27,.2);
    for(const s of both)box(glass,s*.39,4.59,2.91,.65,1.9,.11,null,true);
    box(pine,0,3.36,3.63,8.04,.23,2.26);
    for(let j=-12;j<=12;j++)box(j%4?ivory:heart,j*.31,3.89,4.5,.09,1.1,.096);
    box(edge,0,4.44,4.5,8.01,.17,.18);
  } else if(title==='ЛАВКА'){
    // A scalloped sun-faded canvas awning over the produce stand.
    for(let i=0;i<17;i++){
      const cloth=i%2?0xb8a688:0x897c66,dx=(i-8)*.466;
      box(cloth,dx,3.47,3.67,.467,.057,2.48,[.20,0,0]);
      polygon(cloth,[[dx-.233,3.24,4.88],[dx+.233,3.24,4.88],[dx+.233,3.01,4.88],
        [dx+.13,2.92,4.88],[dx-.13,2.92,4.88],[dx-.233,3.01,4.88]]);
    }
  } else {
    box(slate,0,3.5,3.62,8.05,.16,2.29,[.22,0,0]);
    for(const side of both)box(pine,side*3.91,3.41,3.62,.14,.20,2.32,[.22,0,0]);
  }
  box(edge,0,3.24,4.68,8.12,.18,.21);
  // Silhouette of a stepped frontier parapet.
  box(paint,0,roof+.68,2.79,7.34,1.96,.3);
  box(edge,0,roof+1.62,2.88,7.81,.175,.48);
  if(title==='САЛУН'){
    box(paint,0,roof+1.67,2.79,5.42,.88,.34);
    box(edge,0,roof+2.13,2.82,5.73,.19,.44);
    for(const sx of [-2.58,2.58])box(edge,sx,roof+1.86,2.91,.22,.45,.36);
    for(let i=-6;i<=6;i++)box(ivory,i*.36,roof+1.98,3.01,.16,.15,.16);
  }else if(title==='ШЕРИФ'||title==='ВОКЗАЛ'){
    polygon(paint,[[-2.86,roof+1.71,2.88],[2.86,roof+1.71,2.88],[0,roof+2.55,2.88]]);
    for(const s of both)box(edge,s*1.48,roof+2.13,2.88,3.17,.13,.30,[0,0,-s*.277]);
  }else if(title==='ПОЧТА'){
    box(paint,0,roof+1.9,2.79,2.44,.75,.37);
    box(edge,0,roof+2.32,2.82,2.72,.16,.44);
  }
  box(edge,0,roof+.97,3.05,6.57,1.36,.23);
  box(heart,0,roof+.97,3.18,6.35,1.12,.09);
  label(title,0,roof+.97,3.24,5.97,1.08);
  if(title==='ШЕРИФ'){
    const h=roof+1.9;
    pole(heart,[0,h,2.74],[0,h,3.02],.55,.55,20);
    for(let j=0;j<10;j++){
      const tip=i=>{
        const r=i%2?.22:.52;return [r*sin(i*PI/5),h+r*cos(i*PI/5),3.06];
      };
      polygon(j%2?ivory:brass,[[0,h,3.35],tip(j),tip(j+1)]);
    }
  }
  if(title==='ПОЧТА'||title==='ВОКЗАЛ'){
    const h=roof+2.43;
    box(heart,0,h-1.02,2.8,1.69,1.46,.55);
    pole(brass,[0,h,2.52],[0,h,3.1],.77,.77,24);
    pole(ivory,[0,h,3.09],[0,h,3.17],.65,.65,24,true);
    for(let i=0;i<12;i++){
      const a=i*PI/6;
      box(heart,.54*sin(a),h+.54*cos(a),3.19,.046,i%3?.08:.14,.048,[0,0,-a]);
    }
    pole(heart,[0,h,3.23],[.33,h+.36,3.23],.035);
    pole(heart,[0,h,3.23],[-.28,h+.16,3.23],.045);
  }
  if(title==='ЛАВКА'){
    for(let j=0;j<3;j++){
      const dx=-2.52+j*.79;
      box(plank,dx,.85,3.61,.74,.5,.68);
      for(let i=0;i<2;i++)box(heart,dx,.91+i*.19,3.96,.74,.027,.027);
      for(let i=0;i<8;i++)rock(j===1?0xb08436:0x996554,dx+(i%4-1.5)*.14,1.13,3.42+Math.floor(i/4)*.23,.10,.095,.10);
    }
  }else if(title==='ПОЧТА'){
    // Parcel shelf and the raised iron letter slot.
    box(pine,-2.44,1.13,3.20,1.8,.11,.57);
    for(let i=0;i<3;i++){
      const u=-3.02+.58*i;
      box(i%2?0xb89d70:0xa18768,u,1.36,3.20,.48,.35,.39);
      box(heart,u,1.36,3.2,.026,.36,.398);
    }
    box(brass,1.05,1.85,2.90,.46,.18,.07);
    box(heart,1.05,1.86,2.95,.36,.045,.025);
  }else if(title==='ШЕРИФ'){
    for(let j=0;j<5;j++)box(slate,2.26+(j-2)*.22,2.0,2.97,.038,1.47,.05);
    box(heart,-2.32,1.35,3.54,1.85,.13,.53);
    for(const s of both)box(plank,-2.32+s*.75,.99,3.54,.13,.72,.34);
  }else if(title==='САЛУН'){
    // Hanging blade sign is readable from either approach along the street.
    box(heart,-3.69,4.93,4.63,.98,.10,.14);
    for(const dx of [-3.98,-3.46])pole(slate,[dx,4.62,4.63],[dx,4.92,4.63],.026);
    box(paint,-3.72,4.33,4.63,1.14,.59,.13);
    for(const y of [4.07,4.59])box(edge,-3.72,y,4.65,1.20,.06,.18);
  }
  // A coopered cask, handcart wheel and timber hitch rail.
  pole(pine,[2.99,street(2.99,4.9)-floor-.2,4.9],[2.99,.96,4.9],.41);
  for(const y of [.08,.72])pole(slate,[2.99,y,4.9],[2.99,y+.12,4.9],.442);
  for(let i=0;i<12;i++){
    const p=n=>[-2.4+.65*cos(n*PI/6),.52+.65*sin(n*PI/6),4.66];
    pole(heart,p(i),p(i+1),.071);
    if(i%2===0)pole(plank,[-2.4,.52,4.66],p(i),.048);
  }
  for(const dx of [-2.15,2.15]){
    for(const dz of [-1.12,2.13]){
      const [bx,,bz]=point(dx,0,dz);
      block(bx,bz,2.22,roof+1.5+floor-hAt(bx,bz));
    }
  }
}

// Timber-framed livery at the end of the main street. Its broad carriage
// doors, high hayloft and gambrel roof mark the edge of town from the plaza.
function livery(b){
  const {at,box,pole,polygon,point,block,hAt}=b;
  const x=23,z=19,y=hAt(x,z),yaw=2.98;
  at(x,y,z,yaw);
  box(foundation,0,-.65,0,9.96,2.56,6.44);
  box(0x8a6254,0,2.12,0,9.76,3.62,6.36);
  const outline=[[-5.11,3.88],[-3.63,5.98],[0,7.15],[3.63,5.98],[5.11,3.88]];
  for(const end of both){
    polygon(0x896e59,outline.map(([u,v])=>[u,v,3.19*end]));
    for(let i=0;i<25;i++)box(plank,(i-12)*.397,2.16,3.21*end,.043,3.56,.055);
    for(const side of both)box(pine,4.83*side,2.1,3.22*end,.2,3.87,.18);
  }
  for(let i=1;i<outline.length;i++){
    const [ax,ay]=outline[i-1],[bx,by]=outline[i],angle=Math.atan2(by-ay,bx-ax);
    const dx=(ax+bx)*.5,dy=(ay+by)*.5,length=Math.hypot(bx-ax,by-ay)+.12;
    box(slate,dx,dy,0,length,.12,7.13,[0,0,angle]);
    for(const end of both)box(ivory,dx,dy-.08,3.57*end,length,.17,.13,[0,0,angle]);
  }
  box(heart,0,1.99,3.23,3.85,3.74,.14);
  for(const side of both){
    const u=side*.9;
    box(plank,u,1.99,3.35,1.72,3.42,.13);
    for(const edge of both)box(pine,u,2+edge*1.50,3.44,1.68,.12,.075);
    box(pine,u,1.97,3.43,.14,3.48,.08,[0,0,-side*.44]);
    box(heart,side*.2,1.92,3.49,.065,.27,.05);
  }
  box(pine,0,3.84,3.39,4.18,.17,.20);
  box(heart,0,5.11,3.22,1.8,1.82,.10);
  for(let i=0;i<5;i++)box(i%2?pine:plank,(i-2)*.315,5.11,3.29,.302,1.68,.10);
  box(pine,0,5.12,3.37,.11,2.09,.07,[0,0,-.72]);
  box(pine,0,6.54,3.84,.22,.26,1.82);
  pole(slate,[0,6.45,4.58],[0,5.68,4.58],.025,.025,5);
  for(const side of both){
    const sx=side*3.36;
    box(heart,sx,2.67,3.27,1.36,1.18,.12);
    box(glass,sx,2.67,3.36,1.17,1,.05);
    box(ivory,sx,2.67,3.41,.062,1.05,.055);
    box(ivory,sx,2.67,3.41,1.21,.062,.055);
    const [bx,,bz]=point(side*2.38,0,0);
    block(bx,bz,2.7,6.9);
  }
  // Corrals open on the street; the gate sits clear of the post-road.
  const corners=[[-4.9,2.3],[-7.2,2.1],[-9.8,2.0],[-10.1,-.5],[-10,-3.2],[-7.5,-3.4],[-5,-3.45]];
  const tops=corners.map(([u,v])=>{
    const [wx,,wz]=point(u,0,v),level=hAt(wx,wz)-y;
    pole(pine,[u,level-.15,v],[u,level+1.6,v],.12,.105);
    block(wx,wz,.14,1.66);
    return [u,level,v];
  });
  for(let i=1;i<tops.length;i++){
    for(const height of [.58,1.19]){
      const [u,v,w]=tops[i-1],[a,c,d]=tops[i];
      pole(plank,[u,v+height,w],[a,c+height,d],.082,.075,6);
    }
  }
}

export function town(b) {
  const {box,pole,polygon,hAt,at,flush}=b;
  b.prepareJoinery(joinery);
  shop(b,10,-31,PI*.5,'САЛУН',saloon,ivory,2);
  shop(b,34,-31,-PI*.5,'ЛАВКА',store,ivory);
  shop(b,10,-13,PI*.5+.19,'ШЕРИФ',sheriff,ivory);
  shop(b,34,-13,-PI*.5-.19,'ПОЧТА',post,ivory);
  tower(b,10,-4,5.86);
  livery(b);
  at();
  // Telegraph wire along the street, with glass insulators and the catenary
  // subdivided only enough to retain its sag in silhouette.
  for(const side of both){
    const x=22+side*7.72, spans=[-39,-21,-2];
    for(const z of spans){
      at(x,hAt(x,z),z);
      pole(pine,[0,-.38,0],[0,7.58,0],.13,.088,8);
      box(heart,0,7.23,0,1.47,.12,.14);
      for(const hand of both)pole(0x668477,[hand*.59,7.25,0],[hand*.59,7.53,0],.082,.073);
    }
    at();
    for(let j=1;j<spans.length;j++){
      const a=spans[j-1],d=spans[j];
      for(const hand of both){
        const knot=u=>[x+hand*.59,hAt(x,a)*(1-u)+hAt(x,d)*u+7.50-.87*4*u*(1-u),a+(d-a)*u];
        for(let k=0;k<7;k++)pole(0x514e48,knot(k/7),knot((k+1)/7),.017,.017,4,false,true);
      }
    }
  }
  for(const sign of both){
    const x=22+sign*6.1;
    for(const z of [-36,-7]){
      at(x,hAt(x,z),z);
      box(heart,0,1.64,0,.19,4.1,.19);
      pole(brass,[0,3.5,0],[0,3.64,0],.29);
      pole(light,[0,3.61,0],[0,4.11,0],.2,.265,6,true);
      pole(heart,[0,4.11,0],[0,4.4,0],.38,.055);
    }
  }
  flush('Town');
}

export function fort(b){
  b.prepareJoinery(joinery);
  const {at,hAt,box,pole,polygon,block,label,flush}=b;
  for(const sx of both)for(const sz of both){
    const x=58+sx*12,z=12+sz*12;
    at(x,hAt(x,z),z);
    for(const i of both){
      for(const j of both){
        box(pine,i*1.48,2.91,j*1.48,.39,7.81,.39);
        pole(plank,[i*1.49,.15,j*1.49],[i*1.49,4.71,-j*1.49],.127);
      }
      box(slate,i*.99,7.17,0,2.37,.21,4.49,[0,0,-i*.46]);
    }
    box(heart,0,4.08,0,3.87,.33,3.87);
    for(let i=0;i<3;i++)box(i===2?plank2:plank,0,4.4+i*.29,0,3.74,.24,3.74);
    polygon(pine,[[-1.73,6.8,1.68],[1.73,6.8,1.68],[0,7.6,1.68]]);
    polygon(pine,[[-1.73,6.8,-1.68],[1.73,6.8,-1.68],[0,7.6,-1.68]]);
    pole(heart,[0,7.61,0],[0,10.57,0],.064);
    polygon(red,[[0,10.47,0],[1.7,10.24,.11],[2.78,10.55,-.27],[2.84,9.46,-.27],[1.7,9.09,.11],[0,9.43,0]]);
    block(x,z,2.1,7.5);
    for(let j=0;j<14;j++){
      for(const h of [true,false]){
        const n=4.4+j*.43;
        const wx=58+sx*(h?n:12),wz=12+sz*(h?12:n);
        const y=hAt(wx,wz),height=3.32+.22*Math.sin(j*4.76);
        at(wx,y,wz);
        pole(j%2?pine:plank,[0,-.6,0],[0,height,0],.268,.24,6,false,true);
        pole(plank2,[0,height,0],[0,height+.42,0],.24,0,6);
        if(j%3===1)block(wx,wz,.71,3.78);
      }
    }
  }
  // The four broad gates stay open. Only the south entrance carries a nameplate.
  at(58,hAt(58,0),0,PI);
  for(const sx of both)box(heart,4.18*sx,1.78,0,.48,7.67,.56);
  box(plank2,0,5.38,0,9.33,1.53,.47);
  box(heart,0,5.38,.26,9,1.24,.14);
  label('ФОРТ',0,5.38,.35,7.26,1.25);
  flush('Fort');
}

export function depot(b){
  b.prepareJoinery(joinery);
  shop(b,22,36,PI*.5,'ВОКЗАЛ',station,ivory);
  tower(b,50,55,4.98);
}
