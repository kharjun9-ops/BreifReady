import type {Draft} from './main';
import type {Slide} from './Slides';

export const symbols={Spark:'✦',Sun:'☀',Heart:'♡',Diamond:'◇',Star:'☆',Orbit:'◎',Leaf:'☘'};
const captions:Record<string,string[]>={
  bakery:['Slow mornings','Petite fleur','Cacao','Flour & Fold','Sugar Pop','Warm swirls','Daily bread','Berry season','Glaze club','Sweet slices'],
  technology:['Think beyond','Neon logic','Clear focus','New forms','In orbit','Human touch','Light speed','Step inside','Core vision','Explore space'],
  jewellery:['Aurelia','Evergreen','Pure pearl','Rose glow','Heirlooms','Fine lines','Ruby bloom','Silver light','Amber sun','Crown jewels']
};
const palettes:Record<string,string[]>={
  bakery:['291710 fff4da ffc768','ffe0e4 7c1738 91274b','23100d fed892 eab15b','f9edda 201509 693708','94deed 76204b 95294d'],
  jewellery:['100f10 fddc91 fbc858','04261d ffedbe 7bf5c9','fff4e3 503622 805321','ffebe1 6c3024 9b482f','101426 f4dca0 f8cf73'],
  technology:['060f25 ffffff 70eaff','180b24 ffa7ea 65f2ff','e2f4ff 122556 165487','08052a ebdcff 81e9ff','050712 ffffff a3c9ff'],
  studio:['f8f4ec 20261d 4e592a','eadaff 38216b 612795','131218 ffe9b5 ffc764','fc4518 200c05 210d03','e5dbff 302149 5223a1']
};
export function preset({collection,names,style}:Draft['directions'],i:number):Omit<Slide,'name'>{
  const luxury=style==='Luxury'||collection==='jewellery';
  const palette=style==='Dark'?'10151c ffffff 94dcfa':luxury&&collection!=='jewellery'?'151116 ffeac1 e8b964':palettes[collection][i%5];
  const [background,ink,accent]=palette.split(' ').map(c=>'#'+c);
  return {theme:names[i],artwork:collection+'-'+i,background,ink,accent,
    font:luxury||collection==='bakery'&&i%5<3?'Georgia':['system-ui','Trebuchet MS','Georgia','Arial','Verdana'][i%5],
    size:16,icons:true,icon:Object.keys(symbols)[i%7]};
}

export function Artwork({slide,preview=false}:{slide:Slide;preview?:boolean}){
  const [key,n]=(slide.artwork||'studio-0').split('-');
  const text=captions[key]?.[+n]??slide.theme.split(' · ').reverse()[0];
  const title=preview&&slide.name!=='Home'?slide.name:text;
  const weight=slide.font==='Georgia'?500:800;
  return <span role="img" aria-label={preview?'Page preview':slide.theme} className={'artwork layout-'+(+n%5)}
    style={{backgroundColor:slide.background,color:slide.ink,fontFamily:slide.font}}>
    <img alt="" src={'/themes/'+key+'-'+n+'.webp'}/>
    <span className="art-title" style={{fontWeight:weight,fontSize:Math.min(slide.size*.5,85/Math.max(title.length,1)+3)+'cqw'}}>
      {slide.icons&&<span style={{color:slide.accent}}>{symbols[slide.icon as keyof typeof symbols]??'✦'}</span>}
      {title}
      <span className="art-rule" style={{background:slide.accent}}/>
    </span>
  </span>
}
