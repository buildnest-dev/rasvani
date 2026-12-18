'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import regions from './hero-regions.json';
import boundaries from './hero-shapes.json';
import { dishUV, mapPoint, setResolution, settings, serveRegion, texture, type FoodView, type Territory } from './hero-food-flight';
import './hero-india.css';

// State polygons and the exterior union are from the same LGD / Bharatlas
// 2024 boundary snapshot as the existing India explorer. The SVG and artwork
// share one 2000 by 1125 coordinate system, including when letterboxed.
const catalogue: Record<string,Territory> = regions as unknown as Record<string,Territory>;
const paths: Record<string,string> = boundaries.states;
// Fixed locale so the state/UT order is identical between the server's render and the browser's — without
// it, localeCompare() quietly sorts differently depending on each environment's default locale, which was
// causing a hydration mismatch in production (React then throws away this whole subtree's event handlers,
// which silently stopped the bottom food-plate animation from ever running).
const ids=Object.keys(catalogue).sort((a,b)=>catalogue[a].name.localeCompare(catalogue[b].name,'en'));
const backdropPlates=[[1,158,837,202],[2,354,808,186],[3,551,836,200]];
// Label offsets keep the enlarged outline clear of the left-hand plates
// and the right-hand lettering printed on the original banner.
const offsets:Record<string,number>={'1':9,'6':15,'24':17,'38':14,'13':-16};
const mapPlates=ids.filter(id=>catalogue[id].icon[0]).map(id=>{
  const {icon:[diameter,x,y], foods}=catalogue[id];
  return [foods[0][0],...mapPoint(x+(id==='24'?offsets[id]:0),y),diameter*1.06];
});

function PlatePhotographs({show}:{show:boolean}) {
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=ref.current;
    const ctx=canvas?.getContext('2d');
    if(!ctx||!canvas||!show)return;
    let active=true;
    setResolution(canvas,2000,1125);
    ctx.clearRect(0,0,2000,1125);
    for(const [food,x,y,size] of [...backdropPlates,...mapPlates]) {
      texture(food).then(img=>{
        if(!active)return;
        const cell=dishUV(food);
        ctx.save();ctx.translate(x,y);
        ctx.shadowColor='#230709b0';ctx.shadowBlur=size*.105;ctx.shadowOffsetY=size*.064;
        ctx.beginPath();ctx.arc(0,0,size*.5,0,Math.PI*2);
        ctx.fillStyle='#5c2714';ctx.fill();
        ctx.shadowColor='transparent';
        ctx.save();ctx.clip();
        ctx.drawImage(img,cell.x,cell.y,cell.w,cell.h,-size*.5,-size*.5,size,size);
        ctx.restore();
        const rim=ctx.createLinearGradient(-size*.34,-size*.43,size*.34,size*.43);
        rim.addColorStop(0,'#e3ac63');rim.addColorStop(.26,'#fde5a0');rim.addColorStop(.52,'#99602f');
        rim.addColorStop(.81,'#e4ad5c');rim.addColorStop(1,'#925023');
        ctx.lineWidth=size*.034;ctx.strokeStyle=rim;ctx.stroke();
        ctx.restore();
      }).catch(()=>{ /* The original banner remains beneath this layer. */ });
    }
    return ()=>{active=false;};
  },[show]);
  return <canvas width="2000" height="1125" className="ri-photos" ref={ref} aria-hidden="true"/>;
}

function RegionFlight({code,view='banner'}:{code:string;view?:FoodView}){
  const compact=view!=='banner';
  const wide=view==='wide';
  const {width:frameWidth,height:frameHeight,slots}=settings[view];
  const canvas=useRef<HTMLCanvasElement>(null);
  const territory=catalogue[code];
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    if(canvas.current) return serveRegion(canvas.current,territory,view,()=>setReady(true));
  },[territory,view]);

  const title=territory.name;
  return <div className={'ri-flight'+(ready?' is-ready':'')+(compact?' compact '+view:'')} aria-live="polite" role="group" aria-label={title}>
    <svg viewBox={`0 0 ${frameWidth} ${frameHeight}`} className="ri-words" aria-hidden="true">
      {!compact&&<>
      <path d="M64 51H647M64 944H647" stroke="#e5b677" opacity=".42" strokeWidth="1.5"/>
      <path d="M345 51l10 -6 10 6 -10 6zM345 944l10 -6 10 6 -10 6z" fill="#efc581"/>
      <text x="355" y="124" fill="#ffe6b4" fontFamily="var(--serif)" fontSize={title.length>30?27:title.length>21?36:51} textAnchor="middle">{title}</text>
      </>}
      {territory.foods.map(([id,name],i)=>{
        const [x,y,diameter]=slots[i];
        const width=wide?274:i>=3&&i<=6?154:196;
        const words=name.split(' ');
        const label=name.length*(wide?15:13.7)>width
          ? (words.length>2?[words.slice(0,-1).join(' '),words.at(-1)!]:words)
          : [name];
        return <text className="ri-caption" key={id} x={x} y={y+diameter*.5+43} fontSize={Math.min(wide?27:24,width/(Math.max(...label.map(v=>v.length))*.59))} textAnchor="middle" style={{animationDelay:(.93+i*.068)+'s'}}>
          {label.map((word,j)=><tspan key={j} x={x} dy={j===0?0:25}>{word}</tspan>)}
        </text>;
      })}
    </svg>
    <canvas ref={canvas} width={frameWidth} height={frameHeight} aria-hidden="true"/>
    <span className="sr-only">{territory.foods.map(([,name])=>name).join(', ')}</span>
  </div>;
}

function outlines(active:boolean) {
  return <g className={active?'ri-coast tracing':'ri-coast'} fill="none" strokeLinejoin="round" strokeLinecap="round">
    {boundaries.outline.map((path,i)=><path key={i} d={path} pathLength={1000} className={i===0?'ri-mainland':'ri-island'}/>)}
    <path d={boundaries.outline[0]} pathLength={1000} className="ri-spark"/>
  </g>;
}

export function HeroIndia({on,openMap,hold}:{on:boolean;openMap:()=>void;hold:(flag:boolean)=>void}) {
  const [code,setCode]=useState('');
  const [expanded,setExpanded]=useState('');
  const dialogOpen=Boolean(expanded);
  const dialog=useRef<HTMLDialogElement>(null);
  const [wide,setWide]=useState(false);
  useEffect(()=>{
    const media=window.matchMedia('(min-width: 760px) and (min-aspect-ratio: 6/5), (max-height: 520px) and (min-aspect-ratio: 6/5)');
    const sync=()=>setWide(media.matches);
    sync();
    media.addEventListener('change',sync);
    return ()=>media.removeEventListener('change',sync);
  },[]);
  const clearTimer=useRef<number>(0);
  const chooseTimer=useRef<number>(0);
  const focusIndex=useRef(ids.indexOf('10'));
  const stop=()=>{
    window.clearTimeout(clearTimer.current);
    window.clearTimeout(chooseTimer.current);
  };
  const reset=()=>{
    stop();
    clearTimer.current=window.setTimeout(()=>setCode(''),155);
  };
  function browse(id:string) {
    stop();
    if(!on||expanded)return;
    if(id!==code)chooseTimer.current=window.setTimeout(()=>setCode(id),65);
  }
  useEffect(()=>{
    if(!on){setCode('');setExpanded('');hold(false);}
    return stop;
  },[on,hold]);
  useEffect(()=>{
    if(!dialogOpen)return;
    const modal=dialog.current;
    modal?.showModal();
    return ()=>modal?.close();
  },[dialogOpen]);
  function close(){
    stop();setExpanded('');setCode('');hold(false);
  }
  function activate(id:string) {
    if(!on)return;
    stop();
    focusIndex.current=ids.indexOf(id);
    setCode('');
    setExpanded(id);
    hold(true);
  }
  return <div className="ri-frame">
    <span className="ri-backdrop" aria-hidden="true"/>
    <svg className="ri-map" viewBox="0 0 2000 1125" role="group" aria-label="Explore traditional foods by state"
      tabIndex={on?0:-1}
      onFocus={e=>{if(e.target.matches(':focus-visible'))browse(ids[focusIndex.current]);}}
      onBlur={reset}
      onKeyDown={e=>{
        if(!on)return;
        if(e.key==='Escape'){stop();setCode('');return;}
        if(e.key==='Enter'||e.key===' '){e.preventDefault();if(e.shiftKey)openMap();else activate(code||ids[focusIndex.current]);return;}
        const direction=['ArrowRight','ArrowDown'].includes(e.key)?1:['ArrowLeft','ArrowUp'].includes(e.key)?-1:0;
        if(direction){
          e.preventDefault();
          focusIndex.current=(focusIndex.current+direction+ids.length)%ids.length;
          browse(ids[focusIndex.current]);
        }
      }}>
      <g transform="translate(1165 500) scale(1.06) translate(-1165 -500)">
      <g className="ri-areas">
        {ids.map(id=><path key={id} d={paths[id]} data-region={catalogue[id].name}
          className={code===id?'ri-picked':''} fill={['#873622','#8d3922','#78291e','#7f2c20','#943e26'][Number(id)%5]}
          onPointerEnter={e=>{if(e.pointerType!=='touch')browse(id);}}
          onPointerLeave={reset}
          onClick={()=>activate(id)}
        />)}
      </g>
      {outlines(on)}
      <g className="ri-connectors" aria-hidden="true">
        {ids.map(id=>{
          const {end,origin:[x,y]}=catalogue[id];
          return end?<g key={id}><polyline points={[x,y,...end].join(' ')} stroke="#e8b773" strokeWidth="1.75" fill="none"/><circle cx={x} cy={y} r={id==='31'?5:3.6} fill="#ffe398"/></g>:null;
        })}
      </g>
      <g className="ri-labels">
        {ids.map(id=>{
          const {name,label:[cx,y],icon:[size,ix,py],width,lines,size:font}=catalogue[id];
          const x=cx+(id==='24'?0:offsets[id]||0);
          const px=ix+(id==='24'?offsets[id]:0);
          const h=lines.length*font+10;
          return <g key={id} className={code===id?'ri-selected':''} aria-label={name} data-region-label={name}
            onPointerEnter={e=>{if(e.pointerType!=='touch')browse(id);}}
            onPointerLeave={reset}
            onClick={()=>activate(id)}>
            <rect x={x-width/2-4} y={y-h/2} width={width+8} height={h} rx="7" fill="transparent"/>
            {!!size&&<circle cx={px} cy={py} r={size*.53} fill="transparent"/>}
            <text textAnchor="middle" fontSize={font} fill="#fff2d9">
              {lines.map((s,i)=><tspan key={s} x={x} y={y+(i-(lines.length-1)*.5)*font+font*.355}>{s}</tspan>)}
            </text>
          </g>;
        })}
      </g>
      </g>
    </svg>
    <PlatePhotographs show={on}/>
    <div className="ri-guide" aria-hidden="true">
      <span>Hover for a taste. Click a state for a closer look.</span>
      <span>Tap a state to explore ten local favourites.</span>
    </div>
    <button type="button" tabIndex={on?0:-1} className="ri-choose" onClick={()=>activate('10')}>Explore foods by state</button>
    {on&&code&&<RegionFlight code={code} key={code}/>}
    {expanded&&<dialog ref={dialog} className={'ri-touch'+(wide?' ri-wide':'')}
      onCancel={close} onClick={event=>{if(event.target===event.currentTarget){
        const rect=event.currentTarget.getBoundingClientRect();
        const {clientX:x,clientY:y}=event;
        if(x<rect.left||x>rect.right||y<rect.top||y>rect.bottom)close();
      }}} aria-label="Regional foods">
      <div className="ri-touch-top">
        <label className="ri-region-picker">
          <span aria-hidden="true">{catalogue[expanded].name}</span>
          <select aria-label="Choose state or union territory" value={expanded} onChange={e=>setExpanded(e.target.value)}>
            {ids.map(id=><option key={id} value={id}>{catalogue[id].name}</option>)}
          </select>
        </label>
        <button type="button" aria-label="Close regional foods" onClick={close}>×</button>
      </div>
      <RegionFlight code={expanded} key={expanded+wide} view={wide?'wide':'portrait'}/>
      <Link href="/india-map" onClick={close}>Open the India map →</Link>
    </dialog>}
  </div>;
}
