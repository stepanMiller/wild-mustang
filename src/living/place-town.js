// False fronts, boardwalks and painted signs, built in local coordinates.
// Each building faces its street along local +Z.
const heart=0x4f3034,pine=0x996046, plank=0xbe7851, plank2=0xd28b55;
const ivory=0xffe6ab, light=0xffcf75, brass=0xf8ac42, slate=0x374659, red=0xc94231;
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
  box(heart,0,-1,0,7.38,3.065,5.52);
  box(paint,0,roof*.5+.27,0,7.2,roof-.45,5.36);
  for(let i=0;i<Math.floor((roof-.38)/.32);i++){
    const y=.62+i*.32;
    box(heart,0,y,0,7.25,.026,5.39);
    if(i%4===0)box(edge,0,y+.04,2.703,7.18,.027,.03);
  }
  for(const side of both){
    for(const z of [-2.68,2.68])box(edge,3.56*side,roof*.5,z,.19,roof,.175);
    for(const z of [-1.1,1.1]){
      box(heart,3.614*side,2,z,.1,1.48,1.17);
      box(light,3.67*side,2,z,.04,1.21,.94,null,true);
      box(heart,3.71*side,2,z,.04,.07,.97);
      box(heart,3.71*side,2,z,.04,1.25,.07);
    }
    box(slate,side*1.88,roof+.58,-.1,4.14,.23,5.93,[0,0,-side*.295]);
    box(pine,side*1.86,roof+.5,-3,4.22,.22,.15,[0,0,-side*.295]);
  }
  polygon(paint,[[-3.6,roof,-2.69],[0,roof+1.1,-2.69],[3.6,roof,-2.69]]);
  box(heart,0,roof+1.21,-.1,.33,.15,5.87);
  box(pine,2,roof+.83,-1.76,.58,2.48,.61);
  box(heart,2,roof+2.05,-1.76,.75,.24,.76);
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
  for(const side of both){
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
      box(light,wx,wy,2.845,1.3,1.44,.03,null,true);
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
    box(light,s*.377,2.26,2.983,.5,.87,.05,null,true);
    rock(brass,s*.15,1.69,3.08,.09,.09,.11);
  }
  if(floors===2){
    box(heart,0,4.6,2.76,1.89,2.27,.2);
    for(const s of both)box(light,s*.39,4.59,2.91,.65,1.9,.11,null,true);
    box(pine,0,3.36,3.63,8.04,.23,2.26);
    for(let j=-12;j<=12;j++)box(j%4?ivory:heart,j*.31,3.89,4.5,.09,1.1,.096);
    box(edge,0,4.44,4.5,8.01,.17,.18);
  } else {
    box(slate,0,3.5,3.62,8.05,.19,2.29,[.22,0,0]);
    for(let i=0;i<17;i++)box(i%2===1?edge:paint,(i-8)*.454,3.53,3.62,.452,.18,2.32,[.22,0,0]);
  }
  box(edge,0,3.24,4.68,8.12,.18,.21);
  // Silhouette of a stepped frontier parapet.
  box(paint,0,roof+.68,2.79,7.34,1.96,.3);
  box(paint,0,roof+1.58,2.79,5.43,1.03,.3);
  box(edge,0,roof+1.62,2.88,7.81,.175,.48);
  box(edge,0,roof+2.1,2.82,5.69,.188,.44);
  box(heart,0,roof+1.92,2.86,5.38,.17,.33);
  box(edge,0,roof+.97,3.05,6.57,1.36,.23);
  box(heart,0,roof+.97,3.18,6.35,1.12,.09);
  label(title,0,roof+.97,3.24,5.97,1.08);
  if(title==='ШЕРИФ'){
    const h=roof+2.81;
    pole(heart,[0,h,2.74],[0,h,3.02],1.05,1.05,24);
    for(let j=0;j<10;j++){
      const tip=i=>{
        const r=i%2?.4:.99;return [r*sin(i*PI/5),h+r*cos(i*PI/5),3.06];
      };
      polygon(j%2?ivory:brass,[[0,h,3.35],tip(j),tip(j+1)]);
    }
  }
  if(title==='ПОЧТА'||title==='ВОКЗАЛ'){
    const h=roof+3.01;
    box(heart,0,h-1.02,2.8,1.69,1.46,.55);
    pole(brass,[0,h,2.52],[0,h,3.1],1.22,1.22,24);
    pole(ivory,[0,h,3.09],[0,h,3.17],1.05,1.05,24,true);
    for(let i=0;i<12;i++){
      const a=i*PI/6;
      box(heart,.87*sin(a),h+.87*cos(a),3.19,.071,i%3?.14:.235,.048,[0,0,-a]);
    }
    pole(heart,[0,h,3.23],[.5,h+.54,3.23],.06);
    pole(heart,[0,h,3.23],[-.43,h+.24,3.23],.085);
  }
  // Small cask and wagon wheel beside the steps.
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

export function town(b) {
  const {box,pole,polygon,hAt,at,flush}=b;
  shop(b,10,-31,PI*.5,'САЛУН',0xb94437,ivory,2);
  shop(b,34,-31,-PI*.5,'ЛАВКА',0x34828a,ivory);
  shop(b,10,-13,PI*.5+.19,'ШЕРИФ',0x366887,brass);
  shop(b,34,-13,-PI*.5-.19,'ПОЧТА',0xcf683e,ivory);
  tower(b,10,-4,5.86);
  at();
  for(const row of [-27,-10.35]){
    const top=hAt(22,row)+6.62;
    for(const x of [15.35,28.65]){
      pole(heart,[x,hAt(x,row)-.3,row],[x,top+.26,row],.097,.073,6);
      pole(brass,[x,top+.21,row],[x,top+.53,row],.17,.024);
    }
    const pos=u=>[15.35+13.3*u,top-4.5*u*(1-u),row];
    for(let j=0;j<18;j++){
      const a=pos(j/18),z=pos((j+1)/18);
      pole(heart,a,z,.028,.028,4);
      const m=pos((j+.5)/18);
      if(j<6||j>11)polygon([red,ivory,0x25aeaf,brass][j%4],[a,z,[m[0]+.11,m[1]-.84,m[2]+.18]]);
      else pole(light,[m[0],m[1]-.02,m[2]],[m[0],m[1]-.24,m[2]],.067,.133,7,true);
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
        pole(j%2?pine:plank,[0,-.6,0],[0,height,0],.268,.24,6);
        pole(plank2,[0,height,0],[0,height+.42,0],.235,.024,6);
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
  shop(b,22,36,PI*.5,'ВОКЗАЛ',0xa3392e,ivory);
  tower(b,50,55,4.98);
}
