import {useEffect, useRef} from 'react';

function fit(canvas:HTMLCanvasElement, context:CanvasRenderingContext2D){
  const {width,height}=canvas.getBoundingClientRect();
  const ratio=Math.min(window.devicePixelRatio||1,1.6);
  canvas.width=Math.max(1,Math.round(width*ratio));
  canvas.height=Math.max(1,Math.round(height*ratio));
  context.setTransform(ratio,0,0,ratio,0,0);
  return {width,height};
}

export function WarpedGrid(){
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=ref.current;
    const surface=canvas?.parentElement;
    const context=canvas?.getContext('2d');
    if(!canvas||!surface||!context)return;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const cursor=matchMedia('(hover: hover) and (pointer: fine)');
    let {width,height}=fit(canvas,context);
    let targetX=width*.75, targetY=height*.48, x=targetX,y=targetY;
    let strength=0, targetStrength=0, scroll=0,frame=0;

    function schedule(){if(!frame)frame=requestAnimationFrame(draw)}
    function draw(){
      frame=0;
      if(!width||!height)return;
      x+=(targetX-x)*.16;
      y+=(targetY-y)*.16;
      strength+=(targetStrength-strength)*.12;
      const step=Math.max(32,Math.min(62,width/21));
      const radius=Math.min(340,Math.max(140,width*.26));
      const radiusSquared=radius*radius;
      const drift=reduced.matches?0:scroll*34;
      const bend=(px:number,py:number)=>{
        const dx=px-x,dy=py-y;
        const amount=Math.exp(-(dx*dx+dy*dy)/radiusSquared)*strength;
        return [px+dx*amount*.72,py+dy*amount*.72] as const;
      };
      context!.clearRect(0,0,width,height);
      const light=context!.createLinearGradient(0,height*.9,width,height*.18);
      light.addColorStop(0,'rgba(123,188,142,.02)');
      light.addColorStop(.49,'rgba(125,205,158,.13)');
      light.addColorStop(1,'rgba(161,233,179,.40)');
      context!.strokeStyle=light;
      context!.lineWidth=1;
      context!.beginPath();
      for(let gx=-step;gx<=width+step;gx+=step){
        for(let sy=-step;sy<=height+step;sy+=12){
          const px=gx+(sy/height-.5)*(gx-width*.55)*.17+drift*.46;
          const point=bend(px,sy);
          if(sy===-step)context!.moveTo(...point);else context!.lineTo(...point);
        }
      }
      for(let gy=-step;gy<=height+step;gy+=step){
        for(let sx=-step;sx<=width+step;sx+=14){
          const py=gy+((sx-width*.5)/width)*(gy-height*.5)*.14+drift;
          const point=bend(sx,py);
          if(sx===-step)context!.moveTo(...point);else context!.lineTo(...point);
        }
      }
      context!.stroke();
      if(strength>.02){
        const glow=context!.createRadialGradient(x,y,5,x,y,radius*.74);
        glow.addColorStop(0,'rgba(137,237,157,'+(.14*strength)+')');
        glow.addColorStop(1,'rgba(137,237,157,0)');
        context!.fillStyle=glow;
        context!.fillRect(0,0,width,height);
      }
      if(Math.abs(targetStrength-strength)>.004||
        (targetStrength>0.01&&(Math.abs(targetX-x)>.15||Math.abs(targetY-y)>.15)))schedule();
    }
    function move(event:PointerEvent){
      if(reduced.matches||!cursor.matches||event.pointerType!=='mouse')return;
      const rect=surface!.getBoundingClientRect();
      targetX=event.clientX-rect.left;
      targetY=event.clientY-rect.top;
      targetStrength=1;
      schedule();
    }
    function leave(){targetStrength=0;schedule()}
    function onScroll(){
      scroll=Math.min(1,Math.max(0,-surface!.getBoundingClientRect().top/height));
      schedule();
    }
    const observer=new ResizeObserver(()=>{
      ({width,height}=fit(canvas!,context!));
      onScroll();
    });
    observer.observe(surface);
    surface.addEventListener('pointermove',move,{passive:true});
    surface.addEventListener('pointerleave',leave);
    reduced.addEventListener('change',leave);
    window.addEventListener('scroll',onScroll,{passive:true});
    schedule();
    return ()=>{
      cancelAnimationFrame(frame);
      observer.disconnect();
      surface.removeEventListener('pointermove',move);
      surface.removeEventListener('pointerleave',leave);
      reduced.removeEventListener('change',leave);
      window.removeEventListener('scroll',onScroll);
    };
  },[]);
  return <canvas ref={ref} className="warped-grid" aria-hidden="true"/>;
}

function stagger(column:number,row:number){
  return ((column*73+row*127+column*row*17)%101)/101;
}

export function PixelRift({swap,finish}:{swap:()=>void;finish:()=>void}){
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=ref.current;
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    const context=canvas?.getContext('2d');
    if(!canvas||!context||motion.matches){swap();finish();return}
    let frame=0,swapped=false,started=0;
    let dimensions=fit(canvas,context);
    const observer=new ResizeObserver(()=>{dimensions=fit(canvas,context)});
    observer.observe(canvas);
    function finishNow(){
      if(!swapped){swapped=true;swap()}
      finish();
    }
    function update(timestamp:number){
      if(!started)started=timestamp;
      const t=Math.min(1,(timestamp-started)/1050);
      if(motion.matches||t>=1){finishNow();return}
      if(t>=.48&&!swapped){swapped=true;swap()}
      const {width,height}=dimensions;
      const size=Math.max(15,Math.min(27,width/50));
      const opening=t<.48;
      const reach=opening?t/.48*1.22:(t-.54)/.46*1.25;
      context!.clearRect(0,0,width,height);
      for(let row=0;row*size<height;row++){
        const seam=.5+.10*Math.sin(row*.27)+.07*(row*size/height-.5);
        for(let col=0;col*size<width;col++){
          const seed=stagger(col,row);
          const distance=Math.abs(col*size/width-seam)*1.46+seed*.23;
          const gap=reach-distance;
          const covered=opening?gap>0:gap<=0;
          if(!covered)continue;
          const rim=Math.abs(gap)<.105&&Math.abs(gap)>.012;
          const core=Math.abs(gap)<.026||distance<.08;
          context!.fillStyle=rim?(seed>.67?'#adf1a8':'#365c4b'):
            core&&t>.07&&t<.92?'#1c3a30':seed>.81?'#101f1a':'#0b1612';
          context!.fillRect(Math.floor(col*size),Math.floor(row*size),Math.ceil(size)+1,Math.ceil(size)+1);
        }
      }
      frame=requestAnimationFrame(update);
    }
    frame=requestAnimationFrame(update);
    return ()=>{cancelAnimationFrame(frame);observer.disconnect()};
  },[swap,finish]);
  return <canvas className="pixel-rift" ref={ref} aria-hidden="true"/>;
}

