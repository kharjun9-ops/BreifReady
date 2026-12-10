import {useEffect, useRef, useState} from 'react';
import type {MouseEventHandler} from 'react';
import {WarpedGrid} from './LandingEffects';
import './landing.css';

type Enter = MouseEventHandler<HTMLAnchorElement>;

const chapters = [
  {
    title:'Keep the evidence.',
    description:'Paste the client’s request. BriefReady keeps the original wording and sorts requirements into confirmed, unclear, and missing. You can trace a finding back to the phrase that supports it.',
  },
  {
    title:'Ask the right question.',
    description:'Grill Me follows up on what’s unresolved. Answer in text or by voice, and use visual references to agree on what words like “modern” mean for this project.',
  },
  {
    title:'Leave with a handoff.',
    description:'Review acceptance criteria, edit the assumptions behind cost and time ranges, and approve a specific revision. Copy the brief, checklist, or client questions, or download the PDF.',
  },
];

function EnterWorkspace({onEnter,compact=false}:{onEnter:Enter;compact?:boolean}){
  return <a className={'enter-workspace'+(compact?' enter-compact':'')} href="/workspace" onClick={onEnter}>
    Enter workspace <span aria-hidden="true">↗</span>
  </a>;
}

function ProjectPreview(){
  return <div className="hero-preview" role="group" aria-label="Example brief">
    <div className="preview-top">
      <span className="preview-file"><span aria-hidden="true" className="preview-glyph">▤</span>Project brief</span>
      <span className="preview-tag">Draft</span>
    </div>
    <div className="preview-source">
      <span>Example request</span>
      <p>“I need a <mark>modern website</mark> where customers can <mark>book an appointment</mark>.”</p>
    </div>
    <div className="preview-results">
      <div><span className="signal signal-confirmed">Confirmed</span><b>Appointment booking</b></div>
      <div><span className="signal signal-unclear">Unclear</span><b>What “modern” means</b></div>
      <div><span className="signal signal-missing">Missing</span><b>Launch date</b></div>
    </div>
    <div className="preview-question"><span aria-hidden="true">↳</span> Which days and times can clients book?</div>
  </div>;
}

function ChapterPreview({active}:{active:number}){
  return <div className="chapter-preview" aria-hidden="true">
    <div className="chapter-preview-title"><span>{['Evidence','Grill Me','Handoff'][active]}</span>
      <span className="chapter-step">0{active+1} / 03</span></div>
    <div className="chapter-detail" key={active}>
      {active===0?<><span className="chapter-label">Original wording</span>
        <p>“Customers should be able to book online.”</p>
        <div className="chapter-decision"><span className="signal signal-confirmed">Confirmed</span> Online booking</div></>:
      active===1?<><span className="chapter-label">Next question</span>
        <p>When should bookings be available?</p>
        <ul className="chapter-options"><li>Weekdays</li><li>Weekends</li><li>Set specific hours</li></ul></>:
      <><span className="chapter-label">Reviewed brief</span><p>Appointment booking</p>
        <ul className="chapter-checks"><li>Confirmed requirements</li><li>Acceptance criteria</li><li>Cost and duration range</li></ul></>}
    </div>
  </div>;
}

function Workflow(){
  const ref=useRef<HTMLElement>(null);
  const [active,setActive]=useState(0);
  useEffect(()=>{
    const section=ref.current;
    const steps=section?.querySelectorAll<HTMLElement>('[data-chapter]');
    if(!section||!steps?.length)return;
    let frame=0;
    function update(){
      frame=0;
      const readingLine=window.innerHeight*.52;
      let index=0;
      steps!.forEach((step,i)=>{if(step.getBoundingClientRect().top<=readingLine)index=i});
      setActive(index);
      const first=steps![0].getBoundingClientRect();
      const last=steps![steps!.length-1].getBoundingClientRect();
      const fraction=Math.min(1,Math.max(0,(readingLine-first.top)/(last.bottom-first.top)));
      section!.style.setProperty('--chapter-progress',String(fraction));
    }
    function schedule(){if(!frame)frame=requestAnimationFrame(update)}
    window.addEventListener('scroll',schedule,{passive:true});
    window.addEventListener('resize',schedule,{passive:true});
    schedule();
    return ()=>{
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll',schedule);
      window.removeEventListener('resize',schedule);
    };
  },[]);
  return <section className="landing-workflow landing-shell" id="how-it-works" aria-labelledby="workflow-heading" ref={ref}>
    <div className="workflow-heading">
      <p className="landing-kicker">How it works</p>
      <h2 id="workflow-heading">From first message<br/>to <em>reviewed scope.</em></h2>
    </div>
    <div className="workflow-grid">
      <div className="workflow-chapters">
        <span className="chapter-track" aria-hidden="true"/>
        {chapters.map((chapter,i)=><section className="workflow-chapter" data-chapter key={chapter.title}>
          <div className="step-index" aria-hidden="true">0{i+1}</div>
          <div><h3>{chapter.title}</h3><p>{chapter.description}</p></div>
        </section>)}
      </div>
      <div className="workflow-sticky"><ChapterPreview active={active}/></div>
    </div>
  </section>;
}

export function Landing({onEnter}:{onEnter:Enter}){
  return <div className="landing">
    <a className="skip-link" href="#landing-main">Skip to main content</a>
    <main id="landing-main" className="landing-main" tabIndex={-1}>
      <section className="landing-hero" aria-labelledby="landing-title">
        <WarpedGrid/>
        <header className="landing-header landing-shell">
          <a className="landing-brand" href="/"><span aria-hidden="true">B</span>BriefReady</a>
          <nav className="landing-nav" aria-label="Project overview">
            <a href="#how-it-works">How it works</a>
            <EnterWorkspace compact onEnter={onEnter}/>
          </nav>
        </header>
        <div className="landing-stage landing-shell">
          <div className="hero-copy">
            <h1 id="landing-title">From vague ideas<br/>to <em>clear briefs.</em></h1>
            <p>BriefReady helps clients and developers agree on what to build. Paste a project request to find what’s confirmed, what needs a conversation, and what belongs in the handoff.</p>
            <div className="landing-actions"><EnterWorkspace onEnter={onEnter}/><a href="#how-it-works" className="workflow-link">See how it works <span aria-hidden="true">↓</span></a></div>
          </div>
          <ProjectPreview/>
        </div>
        <div className="landing-hero-footer landing-shell">
          <span>Built by Team TechChase</span>
          <a href="#how-it-works" aria-label="Scroll to how it works"><span aria-hidden="true">↓</span></a>
        </div>
      </section>
      <Workflow/>
      <section className="landing-close" aria-labelledby="landing-close-title">
        <div className="landing-close-inner landing-shell">
          <div><h2 id="landing-close-title">Have a request in mind?</h2>
          <p>Open the workspace and start with the client’s words.</p></div>
          <EnterWorkspace onEnter={onEnter}/>
        </div>
      </section>
    </main>
    <footer className="landing-footer landing-shell"><span>BriefReady</span><span>Team TechChase</span></footer>
  </div>;
}

