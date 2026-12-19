/// <reference types="vite/client" />
import {PDFDocument} from 'pdf-lib';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {Artwork} from './slideArt';
import type {Draft} from './main';
import type {Slide} from './Slides';
import styles from './slides.css?inline';

// Use the editor's desktop layout even when the PDF is downloaded on a phone.
const width=710;
const scale=2;

function canvas(width:number,height:number){
  const surface=document.createElement('canvas');
  surface.width=width;
  surface.height=height;
  const context=surface.getContext('2d');
  if(!context)throw Error('Drawing unavailable');
  return context;
}

async function renderPage(host:HTMLElement){
  const studio=host.querySelector<HTMLElement>('.studio')!;
  const images=Array.from(studio.querySelectorAll('img'));
  await Promise.all(images.map(image=>image.decode()));
  const height=Math.ceil(studio.getBoundingClientRect().height);
  if(!height||height>4000)throw Error('Unexpected design dimensions');

  // SVG images cannot load subresources. Copy only the decoded pixels of
  // this page's local artwork or session-protected uploads into the clone.
  const copy=studio.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('img').forEach((image,index)=>{
    const original=images[index];
    const ctx=canvas(original.naturalWidth,original.naturalHeight);
    ctx.drawImage(original,0,0);
    image.src=ctx.canvas.toDataURL();
    ctx.canvas.width=0;
  });
  const css=document.createElement('style');
  css.textContent='*{box-sizing:border-box}'+styles;
  copy.prepend(css);
  const html=new XMLSerializer().serializeToString(copy);
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width*scale+'" height="'+height*scale+
    '" viewBox="0 0 '+width+' '+height+'"><foreignObject width="100%" height="100%">'+html+'</foreignObject></svg>';
  const image=new Image();
  image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  await image.decode();
  const ctx=canvas(width*scale,height*scale);
  ctx.fillStyle='white';
  ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);
  ctx.drawImage(image,0,0);
  const data=await new Promise<Blob>((resolve,reject)=>ctx.canvas.toBlob(
    blob=>blob?resolve(blob):reject(Error('Could not encode design')),'image/jpeg',.95));
  ctx.canvas.width=0;
  return data.arrayBuffer();
}

export async function addDesigns(base:Blob,context:Draft['directions'],slides:Slide[],progress:(index:number)=>void){
  const pdf=await PDFDocument.load(await base.arrayBuffer(),{updateMetadata:false});
  const first=pdf.getPageCount()-slides.length;
  if(first<2)throw Error('The PDF is missing its design pages. Reload and try again.');
  const host=document.createElement('div');
  host.style.cssText='position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;width:'+width+'px';
  host.setAttribute('aria-hidden','true');
  document.body.append(host);
  const root=createRoot(host);
  try{
    // Process sequentially so only one high-resolution preview is live at a time.
    for(const [index,slide] of slides.entries()){
      progress(index+1);
      flushSync(()=>root.render(<div className="studio"><Artwork context={context} slide={slide} preview/></div>));
      const image=await pdf.embedJpg(await renderPage(host));
      const page=pdf.getPage(first+index);
      const {width:w,height:h}=page.getSize();
      // Keep ReportLab's page title, attribution, running header and footer.
      const size=image.scaleToFit(w-108,h-214);
      page.drawImage(image,{x:(w-size.width)/2,y:h-148-size.height,...size});
      await image.embed();
    }
    const bytes=await pdf.save();
    return new Blob([new Uint8Array(bytes)],{type:'application/pdf'});
  }catch{
    throw Error('Could not render the saved designs. Check your connection and retry, or turn off the appendix for a summary.');
  }finally{
    root.unmount();
    host.remove();
  }
}
