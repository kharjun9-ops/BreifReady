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
  bakery:'CRUMB',technology:'AXIOM',jewellery:'AURELIA',restaurant:'TERRA',health:'Everwell',education:'Arbor',property:'HABITAT'
};
const headlines:Record<string,string[]>={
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
  '182444 f5f7ff c1dafa c0e7ff','421c2a fff5e7 f2c4a2 ffe8cc','e8e4ff 232044 52427a 463471','123d39 f3fff5 b9edd6 baf1d5'
];
const paletteOrder:Record<string,number[]>={
  bakery:[7,4,2,0,8],technology:[6,8,3,9,2],jewellery:[2,9,0,7,6],health:[5,3,9,0,6],
  education:[6,5,3,8,9],property:[0,9,2,3,5],restaurant:[7,2,9,5,0],
  Luxury:[2,7,9,0,6],Dark:[6,2,9,7,6],Minimal:[0,3,5,8,0],Playful:[4,8,1,5,4]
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
  const order=paletteOrder[style]??paletteOrder[collection];
  const palette=order?order[(i+variation+(i>=5?2:0))%5]:(i+variation*3)%10;
  const [background,ink,accent,button]=schemes[palette].split(' ').map(c=>'#'+c);
  const formal=style==='Luxury'||collection==='jewellery'||collection==='bakery'&&j<3;
  return {variation,theme:names[i],artwork:collection+'-'+i,background,ink,accent,button,
    font:formal?'Georgia':['system-ui','Arial','Georgia','serif','Verdana'][j],
    size:16,weight:formal?400:[500,900,400,500,800][j],icons:true,icon:Object.keys(symbols)[i%7],
    composition:['Split','Reverse','Full','Editorial','Play','Editorial','Split','Reverse','Play','Full'][(i+variation*3)%10],
    shape:['Square','Square','Square','Outline','Pill'][j],navigation:['Centered','Compact','Classic','Classic','Centered'][j],
    photo:collection==='fashion'?i%5*4+(variation+(i>=5?1:0))%4:i,upload:''};
}
export function Artwork({slide:s,context:c,preview=false}:{slide:Slide;context:Context;preview?:boolean}){
  const [key,id]=(s.artwork||'studio-0').split('-');
  const n=Number(id),j=n%5, clothing=key==='fashion', count=clothing?20:10;
  const photo=s.photo??n;
  const src=(i:number)=>'/themes/'+key+'-'+(i%count)+'.webp';
  const brand=clothing?['NŌMA','BLOCK/09','VALE FORM','ÉDIT 04','Peach Club'][j]:brands[key]??c.topic;
  const home=s.name==='Home', contact=/contact/i.test(s.name), about=/about/i.test(s.name);
  const title=home?(headlines[key]?.[n]??c.topic):s.name;
  const items=c.groups[j%c.groups.length];
  const descriptions:Record<string,string>={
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
  const nav=<span>{s.navigation==='Compact'?'Menu':clothing?'New in　 Women　 Men':c.pages.slice(1,4).join('　')}</span>;
  const logo=<strong>{glyph} {brand}</strong>;
  const hero=s.upload?'/api/visuals/uploads/'+s.upload:src(photo);
  const shelf=contrast(s.background,'#ffffff')>4.5?'#faf6ee':s.background;
  const product=(i:number)=>src(clothing?j*4+(i+1):n+i+1);
  return <span role="img" aria-label={preview?'Page preview':s.theme} className={'artwork '+(s.composition??'Split')}
    style={{backgroundColor:s.background,color:s.ink,fontFamily:s.font}}>
    <span className="site-nav">{s.navigation==='Centered'?<>{nav}{logo}</>:<>{logo}{nav}</>}
      <span>{s.icons?glyph+'　':''} {contact?'Help':clothing?'Bag (0)':c.pages.at(-1)}</span></span>
    <span className="site-hero">
      <span className="site-copy">
        <span className="site-kicker" style={{color:s.accent}}>{home?c.shelf:s.name}</span>
        <span className="site-heading" style={{fontWeight:s.weight??600,fontSize:s.size*.46+'cqw'}}>{title}</span>
        <span className="site-desc">{copy}</span>
        <span className="site-action" style={{borderColor:button,borderRadius:s.shape==='Pill'?'50px':0,
          background:s.shape==='Outline'?'transparent':button,
          color:s.shape==='Outline'?s.ink:contrast(button,'#ffffff')>=4.5?'#ffffff':'#000000'}}>{action} {s.icons?'→':''}</span>
      </span>
      <img alt="" src={hero}/>
      {s.composition==='Editorial'&&<img alt="" src={product(1)}/>}
    </span>
    <span className="site-shelf" style={{background:shelf,color:shelf===s.background?s.ink:'#231f1a'}}>
      <span className="site-label">{contact?'Get in touch':about?'Our story':home?c.shelf:s.name}<span>{contact?'Email us':'View all'} {s.icons?'→':''}</span></span>
      <span className="site-items">{(contact?['Email','Phone','Visit us']:items).map((v,i)=>
        <span key={i}>{!contact&&<img alt="" src={product(i)}/>}{v}</span>)}</span>
    </span>
  </span>
}
