import atlas from './hero-textures.json';

const sourceRects:Record<number,number[]>=atlas;

// The coordinates are in the original, lossless sheets. The circle for each
// serving is sampled directly, without reducing it to an intermediate tile.
export type Territory = {
  name: string;
  lines: string[];
  size: number;
  width: number;
  origin: number[];
  label: number[];
  icon: number[];
  end?: number[];
  foods: [number,string][];
};

export const places = [
  [144,259,177],[354,244,187],[564,259,177],
  [110,515,144],[275,500,148],[437,500,148],[601,515,144],
  [144,765,177],[354,751,187],[564,765,177],
];

// Only the expanded view uses a wider layout. Both views share the original
// motion curve, stagger, lighting model, resting float and plate orientation.
export type FoodView = 'banner' | 'portrait' | 'wide';
export const settings = {
  banner: {width:2000,height:1125,slots:places},
  portrait: {width:710,height:844,slots:places.map(([x,y,d])=>[x,y-100,d])},
  wide: {width:1500,height:690,slots:places.map((_,i)=>[150+300*(i%5),i<5?171:494,236])},
};
export function mapPoint(x:number,y:number) {
  return [1165+(x-1165)*1.06,500+(y-500)*1.06];
}

// Give high-density displays their native detail. Bound the backing store on
// very large screens. The viewBox coordinate system never changes.
export function setResolution(canvas: HTMLCanvasElement, w:number, h:number) {
  const cssWidth=canvas.getBoundingClientRect().width || w;
  const pixels=Math.min(3840,Math.max(w,Math.round(cssWidth*Math.max(2,window.devicePixelRatio||1))));
  const k=pixels/w;
  if(canvas.width!==pixels)canvas.width=pixels;
  if(canvas.height!==Math.round(h*k))canvas.height=Math.round(h*k);
  const ctx=canvas.getContext('2d');
  if(ctx){
    ctx.setTransform(k,0,0,k,0,0);
    ctx.imageSmoothingEnabled=true;
    ctx.imageSmoothingQuality='high';
  }
  return k;
}

const sheets = new Map<number,Promise<HTMLImageElement>>();

export function texture(id: number) {
  const [sheet] = sourceRects[id];
  let request = sheets.get(sheet);
  if (!request) {
    const image = new Image();
    image.src = '/images/india-hero/service-' + sheet + '.webp';
    request = image.decode().then(() => image).catch((err: unknown) => {
      sheets.delete(sheet);
      throw err;
    });
    sheets.set(sheet,request);
  }
  return request;
}

function surface(width: number, height=width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d',{willReadFrequently:true});
  if (!ctx) throw new Error('No canvas');
  return ctx;
}

export function dishUV(id: number) {
  const [,x,y,w,h]=sourceRects[id];
  return {x,y,w,h};
}

// A gentle local contrast pass at native resolution offsets texture filtering.
// Luma is shared across RGB so fine flour and sugar keep their natural whites.
function surfaceColours(source:HTMLImageElement,id:number) {
  const {x,y,w,h}=dishUV(id);
  const ctx=surface(w,h);
  ctx.drawImage(source,x,y,w,h,0,0,w,h);
  const pixels=ctx.getImageData(0,0,w,h).data;
  const luma=new Float32Array(w*h);
  for(let i=0;i<luma.length;i++){
    const p=i*4;
    luma[i]=pixels[p]*.24+pixels[p+1]*.67+pixels[p+2]*.09;
  }
  for(let j=2;j<h-2;j++){
    for(let i=j*w+2;i<(j+1)*w-2;i++){
      const m=luma[i];
      const adjacent=(luma[i-1]+luma[i+1]+luma[i-w]+luma[i+w])*.25;
      const outer=(luma[i-2]+luma[i+2]+luma[i-2*w]+luma[i+2*w])*.25;
      const detail=Math.max(-17,Math.min(17,.43*(m-adjacent)+.19*(m-outer)));
      const gain=detail + 3*Math.sin(Math.PI*m/255);
      for(let c=0;c<3;c++){
        const p=i*4+c;
        pixels[p]=m+(pixels[p]-m)*1.025+gain;
      }
    }
  }
  return pixels;
}

// Calculate an oblique view of the serving in object coordinates. The top of
// the food is a convex cap bounded by the circular lip. Inverting its projected
// quadratic keeps all texture samples in the dish, including at the rear edge.
class Serving {
  private colors: Uint8ClampedArray;
  private rise: number;
  private width: number;
  private height: number;
  private radius: number;
  private views = new Map<number, HTMLCanvasElement>();

  constructor(source: HTMLImageElement,id:number,diameter=240) {
    const {w,h}=dishUV(id);
    this.width=w;
    this.height=h;
    this.radius=Math.round(Math.min(Math.max(120,diameter*.53),Math.max(w,h)*.55));
    this.colors=surfaceColours(source,id);
    this.rise = [1,5,8,17,26,27,32,33,37,39,46,47,48,51,52,53,58,59,64,72,76,85,91,103,114,126,143].includes(id) ? .15 : .275;
  }

  top(pitch: number) {
    const key = Math.round(pitch/2)*2;
    const cached = this.views.get(key);
    if (cached) return cached;
    const theta = key*Math.PI/180;
    const c = Math.cos(theta), a = this.rise*Math.sin(theta);
    const radius = this.radius;
    const w=this.width,h=this.height, stride=w*4;
    const midX=(w-1)*.5, midY=(h-1)*.5;
    const scaleX=midX*.978, scaleY=midY*.978;
    const face = surface(2*radius);
    const frame = face.createImageData(2*radius,2*radius);
    const px = frame.data, source = this.colors;
    for (let j=0;j<radius*2;j++) {
      const y = (j+.5-radius)/radius;
      const extent = Math.sqrt(Math.max(0,1-(y*y)/(c*c)));
      const start = Math.floor(radius*(1-extent));
      for(let i=start; i<radius*2-start; i++) {
        const x = (i+.5-radius)/radius;
        const h = y+a*(1-x*x);
        const v = 2*h/(c+Math.sqrt(Math.max(0,c*c+4*a*h)));
        const r2 = x*x+v*v;
        if (r2>1) continue;
        const uTex = x*scaleX+midX, vTex = v*scaleY+midY;
        const tx=uTex|0,ty=vTex|0, dx=uTex-tx,dy=vTex-ty;
        const at=(ty*w+tx)*4, dest=(j*radius*2+i)*4;
        const light = 1 - .17*a*v - .13*a*x + .045*a;
        for(let k=0;k<3;k++){
          const s=at+k;
          px[dest+k]=light*((source[s]*(1-dx)+source[s+4]*dx)*(1-dy)
            +(source[s+stride]*(1-dx)+source[s+stride+4]*dx)*dy);
        }
        px[dest+3]=Math.min(255,(1-r2)*14000);
      }
    }
    face.putImageData(frame,0,0);
    if (this.views.size>=6) this.views.delete(this.views.keys().next().value as number);
    this.views.set(key,face.canvas);
    return face.canvas;
  }
}

const ease = (t:number) => { const p=Math.min(1,Math.max(0,t)); return p*p*(3-2*p); };
const order = [0,3,5,1,4,7,9,2,6,8];

// The centre follows a rising arc. A separate motion towards the camera
// changes perspective, while the sloped brass sides stay below the food.
export function trajectory(index:number, origin:number[], ms:number, slots=places) {
  const [endX,endY,diameter]=slots[index];
  const delay=order[index]*67;
  const p=Math.min(1,Math.max(0,(ms-delay)/1360));
  const k=1-Math.pow(1-p,3);
  const bend=Math.sin(Math.PI*p);
  const dir=index%2===0 ? -1 : 1;
  const phase=index*2.39+ms*.0015;
  const idle=ease((p-.64)/.36);
  const startY=origin[1];
  const peak=Math.max(100,Math.min(startY-186,endY*.27)+index%3*21);
  const arc=4*k*(1-k);
  const lift=Math.max(90,(startY+endY)/2-peak);
  const z=360*k+165*bend*bend+idle*9*Math.sin(phase);
  const distance=960/(1320-z);
  const size=diameter*(.16+.84*ease(p/.77))*distance;
  const clearance=size*.56+37;
  const y=Math.max(clearance,startY+(endY-startY)*k-lift*arc) - 5*idle*Math.sin(phase);
  const x=origin[0]+(endX-origin[0])*ease(p/.94) + dir*51*bend*bend+idle*3*Math.cos(phase);
  return {
    x,y,size,z,opacity:ease(p/.18),
    roll:dir*(.55*(1-ease(p))+.08*bend)+.054*Math.sin(phase)*idle,
    pitch: Math.round(15+(index%3)*3+36*(1-ease(p)) + 4*idle*Math.cos(phase)),
  };
}

function draw(ctx: CanvasRenderingContext2D, plate: Serving, pose: ReturnType<typeof trajectory>) {
  const {x,y,roll,pitch,size,opacity}=pose;
  if(opacity<=0) return;
  const r=size/2;
  const tilt = Math.round(pitch/2)*Math.PI/90;
  const ry=r*Math.cos(tilt);
  const drop=r*.21*Math.sin(tilt);
  ctx.save();
  ctx.globalAlpha=opacity;
  ctx.translate(x,y);
  ctx.rotate(roll);
  ctx.save();
  ctx.translate(r*.04,ry+drop+7);
  ctx.scale(r,.135*r);
  const shade=ctx.createRadialGradient(0,0,0,0,0,1);
  shade.addColorStop(0,'rgba(17,2,3,.68)');
  shade.addColorStop(1,'rgba(17,2,3,0)');
  ctx.fillStyle=shade;
  ctx.fillRect(-1,-1,2,2);
  ctx.restore();

  const brass=ctx.createLinearGradient(-r,0,r,0);
  brass.addColorStop(0,'#5e2c12'); brass.addColorStop(.17,'#b87b33');
  brass.addColorStop(.32,'#ffe3a0'); brass.addColorStop(.44,'#a76427');
  brass.addColorStop(.74,'#603414'); brass.addColorStop(.92,'#cd8a35'); brass.addColorStop(1,'#552807');
  ctx.fillStyle=brass;
  ctx.beginPath();
  ctx.ellipse(0,drop,r*.975,ry*.99,0,0,Math.PI*2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0,0,r,ry,0,0,Math.PI*2);
  ctx.fillStyle='#603218';ctx.fill();
  ctx.drawImage(plate.top(pitch),-r,-r,2*r,2*r);
  ctx.lineWidth=Math.max(1.25,r*.035);
  ctx.strokeStyle=brass;ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0,0,r*.99,ry*.99,0,Math.PI*1.09,Math.PI*1.75);
  ctx.lineWidth=1.35;ctx.strokeStyle='#ffedb7';ctx.stroke();
  ctx.restore();
}

export function serveRegion(canvas:HTMLCanvasElement, region:Territory, view:FoodView, onReady:()=>void) {
  const ctx=canvas.getContext('2d');
  if(!ctx) return;
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  let stopped=false,frame=0;
  const {width,height,slots}=settings[view];
  const density=setResolution(canvas,width,height);
  const [ox,oy]=region.origin;
  const origin=view==='banner'?mapPoint(ox,oy):[width*.5,height-65];
  let redrawStill: (()=>void)|undefined;
  const resize=new ResizeObserver(()=>{
    if(stopped)return;
    setResolution(canvas,width,height);
    if(motion.matches)redrawStill?.();
  });
  resize.observe(canvas);
  Promise.all(region.foods.map(async ([id],i)=>{
    const image=await texture(id);
    if(stopped)throw new Error("Region changed");
    return new Serving(image,id,slots[i][2]*density);
  })).then(plates=>{
    if(stopped) return;
    onReady();
    const start=performance.now();
    let previous=-100;
    function tick(now:number) {
      if(stopped||!ctx) return;
      const elapsed=motion.matches?2180:now-start;
      if(now-previous>=(elapsed<2040 ? 15 : 32)){
        previous=now;
        ctx.clearRect(0,0,canvas.width,canvas.height);
        const flight=plates.map((plate,i)=>({plate,pose:trajectory(i,origin,elapsed,slots)}));
        flight.sort((a,b)=>a.pose.z-b.pose.z);
        flight.forEach(({plate,pose})=>draw(ctx,plate,pose));
      }
      if(!motion.matches)frame=requestAnimationFrame(tick);
    }
    redrawStill=()=>{previous=-100;tick(start);};
    tick(start);
  }).catch(()=>{ if(!stopped)canvas.hidden=true; });
  return ()=>{ stopped=true;resize.disconnect();cancelAnimationFrame(frame); };
}
