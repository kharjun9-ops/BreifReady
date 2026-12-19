import type {Draft} from './main';
import type {Slide} from './Slides';

export const symbols={Spark:'✦',Sun:'☀',Heart:'♡',Diamond:'◇',Star:'☆',Orbit:'◎',Leaf:'☘'};
const captions:Record<string,string[]>={
  bakery:['Slow mornings','Petite fleur','Cacao','Flour & Fold','Sugar Pop','Warm swirls','Daily bread','Berry season','Glaze club','Sweet slices'],
  technology:['Think beyond','Neon logic','Clear focus','New forms','In orbit','Human touch','Light speed','Step inside','Core vision','Explore space'],
  jewellery:['Aurelia','Evergreen','Pure pearl','Rose glow','Heirlooms','Fine lines','Ruby bloom','Silver light','Amber sun','Crown jewels']
};
type Context=Draft['directions'];
const fashion=['Made to last','Own the block','Quiet Confidence','In good form','Sunshine club','Natural layers','Street echoes','After hours','Soft structure','On holiday'];
const brands:Record<string,string>={
  hotel:'CASA LUNA',portfolio:'FORM STUDIO',bakery:'CRUMB',technology:'AXIOM',jewellery:'AURELIA',restaurant:'TERRA',health:'Everwell',education:'Arbor',property:'HABITAT'
};
const headlines:Record<string,string[]>={
  hotel:['A quiet escape','Wake up here','The good life','Stay a little longer','Your retreat','Unwind','The guest house','Room to breathe','At leisure','A slower stay'],
  portfolio:['Selected works','Recent projects','In the studio','New perspectives','The archive','In focus','Field notes','Process','Editions','Open studio'],
  fashion,restaurant:['At our table','Behind the pass','An evening out','Fresh & local','From the oven','Ocean to plate','Al fresco','Taco nights','Sweet finish','Coastal dining'],
  health:['Care close to home','Meet your doctor','Time to talk','A calmer visit','Move well','Healthy smiles','Preventive care','Family first','Here for you','Better outcomes'],
  education:['Find your path','Study together','Learn by doing','Learn anywhere','Campus life','Build your future','Live classes','Creative practice','Next steps','Explore robotics'],
  property:['Room to grow','Open spaces','City living','Inside & out','By the coast','The loft edit','Forest retreats','A new address','Design details','Poolside homes'],
  ...captions
};
// Background, foreground, accent and action. Each row is a complete combination.
const schemes=[
  'f6f2e9 252d24 586249 354339','ff623b 1c110f 36150f 191716','191510 f7efe1 e6bd73 f5ebd9',
  'f6f9fc 162137 374d72 203754','fff0ae 641143 97204e ac1450','e8efe2 173e35 376044 265446',
  '182444 f5f7ff c1dafa c0e7ff','421c2a fff5e7 f2c4a2 ffe8cc','e8e4ff 232044 52427a 463471','123d39 f3fff5 b9edd6 baf1d5',
  'fff4df 68192a 792036 68192a','8c381f fff5df fde3b4 fff5df','fafafa 11219a 15269e 15269e',
  '352338 fff1fa fcb9eb ffeaff','fffdfa 363335 5c5146 463731','e3f6f4 153238 126061 093b42'
];
const paletteOrder:Record<string,number[]>={
  bakery:[7,4,2,0,8],technology:[6,8,3,9,2],jewellery:[2,9,0,7,6],health:[5,3,9,0,6],
  education:[6,5,3,8,9],property:[0,9,2,3,5],restaurant:[7,2,9,5,0],
  Classy:[2,5,10,11,12],Rustic:[7,5,0,2,9],Vintage:[7,0,2,4,5],Retro:[4,1,7,8,0],
  Corporate:[3,6,9,0,5],Professional:[6,3,5,9,0],Bold:[1,6,4,8,7],Modern:[3,9,2,8,5],
  Colourful:[1,4,8,5,7],Colorful:[1,4,8,5,7],Luxury:[2,7,9,0,6],Dark:[6,2,9,7,13],Minimal:[0,3,5,14,15],Playful:[4,8,1,5,7]
};
export function contrast(a:string,b:string){
  function light(hex:string){
    return [0.2126,0.7152,0.0722].reduce((sum,w,i)=>{
      const n=parseInt(hex.slice(i*2+1,i*2+3),16)/255;
      return sum+w*(n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
    },.05);
  }
  return Math.max(light(a),light(b))/Math.min(light(a),light(b));
}
export function preset({collection,names,style}:Context,i:number,variation=0):Omit<Slide,'name'>{
  const j=(i+variation)%5;
  const layouts=['Full','Split','Masthead','Play','Gallery','Editorial','Banner','Journal','Reverse','Poster'];
  const formal=['Luxury','Classy','Vintage'].includes(style);
  const layout=layouts[(i+variation*3)%10];
  const order=paletteOrder[style]??paletteOrder[collection];
  const palette=order?order[(i+variation+(i>=5?2:0))%5]:(i+variation*3)%10;
  const [background,ink,accent,button]=schemes[palette].split(' ').map(c=>'#'+c);

  return {variation,theme:names[i],artwork:collection+'-'+i,background,ink,accent,button,
    font:(formal?['Georgia','system-ui','serif','Trebuchet MS','Verdana']:['system-ui','Arial','Georgia','serif','Verdana'])[j],
    size:16,weight:formal?[400,600,800,500,700][j]:[500,900,400,500,800][j],icons:true,icon:Object.keys(symbols)[i%7],
    composition:layout,
    shape:['Outline','Square','Square','Outline','Pill'][j],
    navigation:['Centered','Compact','Classic','Rail','Pills'][(j+Math.floor(variation/5))%5],
    photo:collection==='fashion'?i%5*4+(variation+(i>=5?1:0))%4:(i+variation)%10,upload:''};
}
export function Artwork({slide:s,context:c,preview=false}:{slide:Slide;context:Context;preview?:boolean}){
  const [key,id]=(s.artwork||'studio-0').split('-');
  const n=Number(id),j=n%5, clothing=key==='fashion', count=clothing?20:10;
  const photo=s.photo??n;
  const src=(i:number)=>'/themes/'+key+'-'+(i%count)+'.webp';
  const brand=key==='restaurant'?['OR','VERDE','BISTRO MARCEL','FIRE & FLOUR','TABLE 05','OAK','TERRACE','LUNA','EMBER','MARE'][n]:clothing?['NŌMA','BLOCK/09','VALE FORM','ÉDIT 04','Peach Club'][j]:brands[key]??c.topic;
  const home=s.name==='Home', contact=/contact/i.test(s.name), about=/about/i.test(s.name);
  const title=home?(headlines[key]?.[n]??c.topic):s.name;
  const items=c.groups[j%c.groups.length];
  const descriptions:Record<string,string>={
    hotel:'Explore rooms, local experiences and guest amenities.',portfolio:'A selection of independent and commissioned work.',
    bakery:'Small batches, made fresh every morning.',restaurant:'Local ingredients, seasonal plates.',
    health:'Meet your care team and plan a visit.',education:'Find the right course for your next step.',
    technology:'Discover tools that simplify your team’s work.',property:'Browse available homes and arrange a viewing.',
    jewellery:'Explore the details of our latest collection.'
  };
  const lead=clothing?['Natural fabrics. Everyday essentials.','Limited runs. Built for the city.','Tailoring for the changing season.','Precise cuts, effortless layers.','Bright looks for longer days.'][j]:
    descriptions[key]??('Explore '+c.topic+' and find the right fit.');
  const copy=contact?'Questions? Our team can help.':about?'Meet the people behind '+brand+'.':home?lead:items.join(' · ');
  const action=contact?'Send a message':about?'Meet the team':s.name==='Product Details'?'Add to bag':c.action;
  const button=s.button||s.accent;
  const glyph=s.icons?(symbols[s.icon as keyof typeof symbols]??'✦'):'';
  const links=key==='restaurant'?[['Menu','Wine','Visit'],['Dishes','Reservations','Contact'],['Lunch','Dinner','Find us'],['Menu','Wine','Our story'],['Menu','About','Book']][j]:clothing?['New in','Women','Men']:c.pages.slice(1,4);
  const nav=<span className="site-links">{s.navigation==='Compact'?'☰ Menu':links.map(link=><span key={link}>{link}</span>)}</span>;
  const logo=<strong>{glyph} {brand}</strong>;
  const hero=s.upload?'/api/visuals/uploads/'+s.upload:src(photo);
  const shelf=contrast(s.background,'#ffffff')>4.5?'#faf6ee':s.background;
  const product=(i:number)=>src(clothing?j*4+(i+1):(photo+i+1)%count);
  const mast=s.composition==='Masthead', gallery=s.composition==='Gallery';
  const navigation=<span className={'site-nav nav-'+s.navigation}>
    {s.navigation==='Centered'?<><span>{links[0]}</span>{logo}<span>{links[1]}</span></>:<>{logo}{nav}<span>{contact?'Help':clothing?'Bag (0)':c.pages.at(-1)}</span></>}</span>;
  return <span role="img" aria-label={preview?'Page preview':s.theme} className={'artwork '+(s.composition??'Split')}
    style={{backgroundColor:s.background,color:s.ink,fontFamily:s.font}}>
    {navigation}
    <span className="site-hero">
      {mast&&<span className="menu-list">{items.map(v=><span key={v}>{v}</span>)}</span>}
      {gallery&&<span className="triptych">{[hero,product(1),product(2)].map((url,i)=><img key={i} alt="" src={url}/>)}</span>}
      <span className="site-copy">
        <span className="site-kicker" style={{color:s.accent}}>{home?c.shelf:s.name}</span>
        <span className="site-heading" style={{fontWeight:s.weight??600,fontSize:s.size*.46+'cqw'}}>{title}</span>
        <span className="site-desc">{copy}</span>
        <span className="site-action" style={{borderColor:button,borderRadius:s.shape==='Pill'?'50px':0,
          background:s.shape==='Outline'?'transparent':button,
          color:s.shape==='Outline'?s.ink:contrast(button,'#ffffff')>=4.5?'#ffffff':'#000000'}}>{action} {s.icons?'→':''}</span>
      </span>
      {!gallery&&<img alt="" src={hero}/>}
      {s.composition==='Editorial'&&<img alt="" src={product(1)}/>}
    </span>
    {!mast&&!gallery&&<span className="site-shelf" style={{background:shelf,color:shelf===s.background?s.ink:'#231f1a'}}>
      <span className="site-label">{contact?'Get in touch':about?'Our story':home?c.shelf:s.name}<span>{contact?'Email us':'View all'} {s.icons?'→':''}</span></span>
      <span className="site-items">{(contact?['Email','Phone','Visit us']:items).map((v,i)=>
        <span key={i}>{!contact&&<img alt="" src={product(i)}/>}{v}</span>)}</span>
    </span>}
  </span>
}
