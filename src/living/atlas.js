import {locations,names} from './book.js';

// In the opening shot Wind looks up the map. The western bank and the
// mountains lie to his right. Include the whole playable square, ±105 m.
const X=x=>300-2.69*x, Y=z=>180-1.55*z;
const position=(x,z)=>'left:'+(X(x)/6).toFixed(4)+'%;top:'+(Y(z)/3.6).toFixed(4)+'%';
const route=points=>points.map(([x,z],i)=>(i?'L':'M')+X(x).toFixed(1)+' '+Y(z).toFixed(1)).join('');
const roads=[
  [[22,-40],[22,-22],[22,-5],[23,4],[34,12],[58,12],[76,12]],
  [[4,-22],[22,-22],[41,-22],[55,-20],[58,-14],[58,12],[58,31],[54,44],[34,45]],
  [[34,12],[35,21],[34,45],[32,52],[22,60],[-13,60],[-22,55],[-39,49]],
  [[4,-22],[2,-16],[1,-6],[-10,-6],[-28,-6],[-39,4],[-48,12],[-45,23],[-39,34],[-39,49]],
  [[-28,-6],[-33,-15],[-47,-21],[-57,-28],[-57,-62],[-62,-72]],
  [[-48,12],[-55,3],[-56,-13],[-57,-28]],
].map(route).join('');
const river=route(Array.from({length:81},(_,i)=>{
  const z=120-i*3;
  return [-18+Math.sin(z*.035)*16+Math.cos(z*.012)*8+Math.sin(z*.082+1.1)*4.5,z];
}));
const icons={
  town:'M3 10L12 3L21 10M5 9V20H19V9M10 20V14H14V20M9 10H15M12 7V12',
  fort:'M3 5V20H9V16A3 3 0 0 1 15 16V20H21V5H17V9H14V5H10V9H7V5ZM6 13H7M17 13H18',
  station:'M6 3H18V17H6ZM6 11H18M12 4V10M8 14H9M15 14H16M8 17L4 21M16 17L20 21M7 20H17',
  meadow:'M5 21Q9 19 10 13L5 15L3 12L8 5L7 2L12 4L16 2L15 5Q21 8 21 20Q16 17 16 14M10 8H10.5M15 6Q17 11 16 14',
  spring:'M12 2Q3 12 7 16Q12 20 17 16Q21 12 12 2ZM9 12Q9 14 11 15M3 19Q12 23 21 19',
  ridge:'M2 19L6 7H11L14 19ZM10 7L12 3H17L19 12L22 19H14M6 11H10M14 8H17',
  river:'M2 10Q12 1 22 10M4 9V16M20 9V16M4 14Q12 5 20 14M2 19Q4 17 7 19T12 19T17 19T22 19',
};
const labelSide={fort:'left',station:'up',spring:'up',meadow:'right',river:'ford',town:'down',ridge:'down'};
const groves=[[19,144],[95,226],[64,87],[254,49],[361,68],[467,44],[522,88],[539,195],[362,275],[163,284],[386,305],[73,250]];
const peaks=[[18,305,1.2],[74,302,1.47],[131,309,.92],[464,333,.99],[516,323,1.32],[564,307,1.1],
  [113,42,.9],[171,37,.64],[388,42,.77],[511,73,.85],[550,70,1.16]];
const landscape='<svg class="atlas-land" aria-hidden="true" viewBox="0 0 600 360" preserveAspectRatio="none">'+
  '<defs>'+
    '<g id="at-mesa" stroke="#99552d" stroke-linejoin="round"><path d="M-28 0L-17-9L-11-28L8-28L12-13L27 0" fill="#db9151"/><path d="M-9-25L-15-5L-4-8L-3-14L3-14L6-25Z" fill="#f5c77d" stroke="none"/><path d="M-11-21H8M-16-6L-7-6M6-12L11-10M-32 3H21" fill="none"/></g>'+
    '<g id="at-pine" fill="#80935c" stroke="#536039" stroke-linejoin="round"><path d="M0-18L-6-7L-3-8L-8-1L8-1L3-8L6-7ZM0-2V3"/><path d="M0-16L4-8L2-9L6-2H0Z" stroke="none" fill="#586f45"/></g>'+
    '<g id="at-wave" fill="none" stroke="#8e7544" stroke-linecap="round"><path d="M0 0Q6-6 12 0M9 1Q17-5 25 1M4 5H20"/></g>'+
  '</defs>'+
  '<path fill="#9ca861" opacity=".47" d="M308 0Q344 73 391 72T493 33L600 19V208Q513 167 462 210T353 202Q365 127 301 100Z"/>'+
  '<path fill="#a2a05b" opacity=".31" d="M0 68Q147 43 123 150T0 245Z"/>'+
  '<path fill="#d47746" opacity=".31" d="M269 360Q333 278 394 239T600 181V360Z"/>'+
  '<path fill="none" stroke="#aa773a" opacity=".55" d="M346 324Q379 223 506 234T600 198M370 334Q419 255 520 266T600 231M399 354Q441 272 539 281T600 250M0 228Q134 190 94 67M0 212Q108 181 82 83"/>'+
  peaks.map(([x,y,k])=>'<use href="#at-mesa" transform="translate('+x+' '+y+') scale('+k+')"/>').join('')+
  groves.map(([x,y])=>'<g transform="translate('+x+' '+y+')"><use href="#at-pine"/><use href="#at-pine" transform="translate(13 5) scale(.72)"/><use href="#at-pine" transform="translate(22 -5) scale(.55)"/></g>').join('')+
  [[29,185],[117,112],[80,70],[232,157],[201,326],[344,137],[443,206],[468,183],[561,117],[71,197],[263,89]].map(([x,y])=>'<use href="#at-wave" x="'+x+'" y="'+y+'"/>').join('')+
  '<g fill="none" stroke-linecap="round" stroke-linejoin="round">'+
    '<path d="'+river+'" stroke="#eae6b0" stroke-width="18"/><path d="'+river+'" stroke="#497974" stroke-width="13"/>'+
    '<path d="'+river+'" stroke="#70b5af" stroke-width="10"/><path d="'+river+'" stroke="#d0eee0" stroke-width="1.3" stroke-dasharray="23 4 6 6"/>'+
    '<path d="M181 24V147" stroke="#62412b" stroke-width="10" stroke-dasharray="1.6 4"/><path d="M178 25V148M184 25V148" stroke="#674230" stroke-width="1.6"/>'+
    '<path d="'+roads+'" stroke="#ffe0a2" stroke-width="7"/><path d="'+roads+'" stroke="#ac6236" stroke-width="2.3" stroke-dasharray="4.5 5"/>'+
  '</g>'+
  '<g transform="translate(50 52)" stroke="#855633" fill="none"><circle r="21"/><circle r="25" stroke-dasharray="1 4"/>'+
    '<path d="M-17-17L0-6L17-17L6 0L17 17L0 6L-17 17L-6 0Z" fill="#d99457"/>'+
    '<path d="M0-32L5-5L32 0L5 5L0 32L-5 5L-32 0L-5-5Z" fill="#fff0b7"/>'+
    '<path d="M0-32L5-5L0 0L32 0L5 5L0 0V32L-5 5L0 0H-32L-5-5L0 0Z" fill="#964726"/><circle r="4" fill="#fcce65"/></g>'+
  '<rect x="7" y="7" width="586" height="346" rx="9" fill="none" stroke="#976337" stroke-width="1.5"/>'+
  '<rect x="11" y="11" width="578" height="338" rx="6" fill="none" stroke="#976337" stroke-dasharray="2 4"/>'+
'</svg>';

export function mapView(s,p,goal){
  const pins=Object.entries(locations).map(([key,[x,z]])=>{
    const active=goal===key,visited=!!s.visited?.[key];
    const label=names[key]+(active?', цель задания':'')+(visited?', уже посещено':'');
    return '<button class="pin" type="button" data-lw="go-'+key+'" style="'+position(x,z)+'" data-side="'+labelSide[key]+'" aria-label="'+label+'"'+(active?' aria-current="location"':'')+'>'+
      '<span class="atlas-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[key]+'"/></svg></span>'+
      '<span class="atlas-place">'+(visited?'<b>✓</b> ':'')+names[key]+'</span></button>';
  }).join('');
  const heading=Number.isFinite(p.heading)?-p.heading:0;
  return '<div class="atlas">'+landscape+pins+
    '<span class="atlas-wind" role="img" aria-label="Ветер" title="Ветер" style="'+position(p.x,p.z)+';transform:rotate('+heading+'rad)"></span></div>';
}
