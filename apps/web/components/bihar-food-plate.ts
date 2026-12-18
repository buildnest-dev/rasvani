import { camera, smoothstep, type biharFoodShots, type Pose } from '@/components/bihar-food-motion';

export const foodTextureWidth = 320;
export const foodTextureHeight = 240;

// These textures are the centred 4:3 crops of the existing gallery images.
// Decode their pixels directly, so the renderer uses the same colour values
// on every browser and never reads a partially loaded image element.
async function loadBakedTexture(id: string) {
  const filename = id.replace(':', '-');
  const response = await fetch(`/food-motion-textures/${filename}.rgb.gz`);
  if (!response.ok || !response.body || typeof DecompressionStream === 'undefined') return null;

  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  const rgb = new Uint8Array(await new Response(stream).arrayBuffer());
  if (rgb.length !== foodTextureWidth * foodTextureHeight * 3) return null;
  const rgba = new Uint8ClampedArray(foodTextureWidth * foodTextureHeight * 4);
  for (let from = 0, to = 0; from < rgb.length; from += 3, to += 4) {
    rgba[to] = rgb[from];
    rgba[to + 1] = rgb[from + 1];
    rgba[to + 2] = rgb[from + 2];
    rgba[to + 3] = 255;
  }
  return new ImageData(rgba, foodTextureWidth, foodTextureHeight);
}


export async function loadFoodTexture(id: string, photo?: string) {
  if (photo) {
    try {
      const image = new Image();
      image.src = photo;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 1152;
      canvas.height = 864;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (context && image.naturalWidth && image.naturalHeight) {
        const scale = Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
        const width = canvas.width / scale;
        const height = canvas.height / scale;
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, (image.naturalWidth - width) / 2, (image.naturalHeight - height) / 2,
          width, height, 0, 0, canvas.width, canvas.height);
        return context.getImageData(0, 0, canvas.width, canvas.height);
      }
    } catch {
      // Keep the precomputed copy for photos that cannot be read as pixels.
    }
  }
  return loadBakedTexture(id);
}

type CameraView = ReturnType<typeof camera>;
type Shot = (typeof biharFoodShots)[string];

function layer(width: number, height: number) {
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  const ctx = el.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  return ctx;
}

// Light and out-of-focus colour come from the very same serving. The original
// table retreats as the camera comes down to plate level. No tabletop swap.
export function prepareTable(photo: ImageData, shot: Shot) {
  const original = layer(photo.width,photo.height);
  original.putImageData(photo,0,0);
  const table = layer(88,66);
  table.imageSmoothingQuality = 'high';
  table.drawImage(original.canvas,0,0,88,66);
  const distant = layer(9,7);
  distant.imageSmoothingQuality = 'high';
  distant.drawImage(table.canvas,0,0,9,7);

  const air = layer(512,384);
  air.drawImage(distant.canvas,-35,-33,584,448);
  const side = shot.pan > 0 ? 1 : -1;
  const falloff = air.createRadialGradient(256+side*120,96,15,256,66,390);
  falloff.addColorStop(0,'rgba(51,23,10,.51)');
  falloff.addColorStop(.62,'rgba(32,14,9,.84)');
  falloff.addColorStop(1,'rgba(20,9,5,.94)');
  air.fillStyle = falloff;
  air.fillRect(0,0,512,384);
  // Backlight from the far side. A few soft highlights remain out of focus.
  for (let i=0; i<16; i++) {
    const a = shot.seed + i*13.75;
    const x = 256 + (i%2 ? -1 : 1)*(186+Math.sin(a*1.6)*62);
    const y = 106 + 111*Math.sin(a*.74);
    const radius = 12 + 12*Math.cos(a) + 5;
    const light = air.createRadialGradient(x,y,0,x,y,radius);
    light.addColorStop(0,'rgba(255,209,141,.12)');
    light.addColorStop(.61,'rgba(255,184,102,.08)');
    light.addColorStop(1,'rgba(255,194,129,0)');
    air.fillStyle = light;
    air.fillRect(x-radius,y-radius,radius*2,radius*2);
  }
  const horizon = air.createLinearGradient(0,0,0,384);
  horizon.addColorStop(0,'#000');
  horizon.addColorStop(.54,'#000');
  horizon.addColorStop(.69,'rgba(0,0,0,.82)');
  horizon.addColorStop(.84,'rgba(0,0,0,.16)');
  horizon.addColorStop(1,'rgba(0,0,0,.04)');
  air.globalCompositeOperation = 'destination-in';
  air.fillStyle = horizon;
  air.fillRect(0,0,512,384);

  return function drawTable(ctx: CanvasRenderingContext2D, view: CameraView, poses: Pose[]) {
    const { width:w, height:h } = ctx.canvas;
    if (shot.macro) {
      ctx.drawImage(original.canvas,0,0,w,h);
      return;
    }
    const {focus, zoom, drop, pan, drift} = view;
    const dx = w*((1-zoom)/2 + pan/100);
    const dy = h*((1-zoom)/2 + drop/100);
    // An enlarged, softly lit continuation of the distant edge fills the
    // uncovered part of the frame, smoothly blended at the horizon.
    ctx.drawImage(distant.canvas,0,0,w,h);
    if (dy > 0) {
      ctx.save();
      ctx.translate(0,dy+.5);
      ctx.scale(1,-1);
      ctx.drawImage(original.canvas,dx,0,w*zoom,h*zoom);
      ctx.restore();
    }
    ctx.drawImage(original.canvas,dx,dy,w*zoom,h*zoom);
    ctx.globalAlpha = .77 * focus;
    ctx.drawImage(table.canvas,dx,dy,w*zoom,h*zoom);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(41,16,4,' + focus*.2 + ')';
    ctx.fillRect(0,0,w,h);

    const offset = (1-focus)*h*.71;
    ctx.globalAlpha = smoothstep(focus/.27);
    ctx.drawImage(air.canvas,-w*(.05+drift*.027),-offset,w*1.10,h);
    ctx.globalAlpha = 1;
    poses.forEach((pose,i) => {
      if (pose.rise < .001) return;
      const radius = w * shot.pieces[i].target[2]/100;
      const cx = w * (.5 + pose.x / (100 * (1-pose.depth/205)));
      ctx.save();
      ctx.translate(cx + radius * .12,h * (.78 + .12*pose.rise));
      ctx.scale(radius*.81+w*.05, radius*.2+h*.048);
      const shade = ctx.createRadialGradient(0,0,0,0,0,1);
      shade.addColorStop(0,'rgba(28,11,5,' + .35*pose.rise + ')');
      shade.addColorStop(1,'rgba(35,12,5,0)');
      ctx.fillStyle = shade;
      ctx.fillRect(-1,-1,2,2);
      ctx.restore();
    });
  };
}

// Loose crust, sesame, flaked pastry and tiny crumbs. Their size, colour and
// starting height depend on the dish. Keep independent flight times and spin.
export function crumbsFor(id: string, shot: Shot, photo: ImageData) {
  let state = shot.seed * 631;
  function random() {
    state = Math.imul(state,1664525) + 1013904223 | 0;
    return (state >>> 0) / 4294967296;
  }
  const sesame = /til|anarsa/.test(id);
  const slivers = /khaja|chura|papdi|gujiya|mathri/.test(id);
  const garnish = /barfi|peda|batisa|kheer|doodh|maner|jamun|belgrami/.test(id);
  const bits = Array.from({length:shot.macro ? 46 : sesame ? 53 : slivers ? 39 : 27},(_,i) => {
    const point = shot.macro ? [50,50] : shot.pieces[i%shot.pieces.length].origin;
    const x = Math.floor((point[0]-4+8*random())*photo.width/100);
    const y = Math.floor((point[1]-4+8*random())*photo.height/100);
    const at = (y * photo.width + x) * 4;
    const green = garnish && i%6===0;
    const tone = green ? [168,166,70] : sesame ? [248,205,140] : i%4 === 1 ? [235,165,77] :
      [photo.data[at], photo.data[at+1], photo.data[at+2]];
    const bright = .85 + random()*.55;
    const rgb = (a: number) => 'rgb(' + tone.map(v => Math.min(255,Math.round(v*bright*a))).join(',') + ')';
    const big = green || (slivers && i%4===1);
    return {
      light:rgb(1.24), shade:rgb(.63), body:rgb(.97),
      start:.04 + random()*.31, flight:.397 + .21*random(),
      from: .37+random()*.26, reach:(i%2 ? 1 : -1)*(.14 + .37*random()),
      top:.022 + random()*.52, z:random()*.9-.28,
      length:(.0024 + random()**2*.0062)*(big ? 2.25 : sesame ? 1.38 : 1.35),
      ratio:green || sesame ? .45 : .36 + .54*random(),
      spin:(random()*.8+.25) * (i%3 ? 1 : -1)*Math.PI*2, phase:random()*6.28,
    };
  });
  return (ctx: CanvasRenderingContext2D, t: number, front: boolean) => {
    const w = ctx.canvas.width, h = ctx.canvas.height;
    for (const bit of bits) {
      if ((bit.z > .18) !== front) continue;
      const p = (t - bit.start) / bit.flight;
      if (p < 0 || p > 1) continue;
      const height = 4*p*(1-p);
      const z = 1/(1 - bit.z * .76 * height);
      const x = .5+(bit.from-.5 + bit.reach*(.12 + p*.82 + .22*height))*z;
      const y = .89 - (.89-bit.top)*height;
      const angle = bit.phase+bit.spin*p;
      const r = bit.length * z * w;
      const side = Math.cos(angle*1.6);
      ctx.save();
      ctx.globalAlpha = smoothstep(p*7)*smoothstep((1-p)*6)*(front ? .98 : .8);
      ctx.translate(x*w,y*h);
      ctx.rotate(angle);
      ctx.scale(r, r*bit.ratio*(.28+.72*Math.abs(side)));
      ctx.fillStyle = side > 0 ? bit.body : bit.shade;
      ctx.beginPath();
      if (sesame) ctx.ellipse(0,0,1,1,0,0,Math.PI*2);
      else {
        ctx.moveTo(-1,-.3); ctx.lineTo(.26,-.96);
        ctx.lineTo(1,-.6); ctx.lineTo(.67,.58); ctx.lineTo(-.45,.84);
      }
      ctx.closePath();
      ctx.fill();
      if (r>2) {
        ctx.fillStyle = bit.light;
        ctx.beginPath();
        ctx.moveTo(-.82,-.29); ctx.lineTo(.24,-.9); ctx.lineTo(.57,-.72); ctx.lineTo(-.53,0);
        ctx.fill();
      }
      ctx.restore();
    }
  };
}
