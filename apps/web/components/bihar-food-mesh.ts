import { cameraDistance, type Serving, type Point } from '@/components/bihar-food-motion';

export const floatsPerVertex = 9;

function surface(id: string, width: number) {
  if (/khaja|papdi|gujiya|perukia/.test(id)) return { dome:.18, back:.19, sheen:.044, layered:true };
  if (/thekua|anarsa|mathri|tilkut/.test(id)) return { dome:.152, back:.155, sheen:.032, layered:false };
  if (/batisa|barfi|chikki|khurma|belgrami/.test(id) && width>20) {
    return { dome:.085, back:.18, sheen:id.includes('belgrami') ? .071 : .025, layered:false };
  }
  if (/chura|nimki|jhal-muri/.test(id)) return { dome:.085, back:.06, sheen:.026, layered:false };
  if (/peda|balushahi|khoye/.test(id)) return { dome:.24, back:.21, sheen:.038, layered:false };
  return { dome:.39, back:.34, sheen:.039, layered:false };
}

function subdivide(points: readonly Point[]) {
  const edge: Point[] = [];
  points.forEach((point,i) => {
    const next = points[(i + 1) % points.length];
    edge.push(
      [point[0]*.87 + next[0]*.13, point[1]*.87 + next[1]*.13],
      [point[0]*.13 + next[0]*.87, point[1]*.13 + next[1]*.87],
    );
  });
  return edge;
}

function finish(vertices: number[], indices: number[], sheen: number, layered: boolean) {
  const triangles = new Float32Array(indices.length * floatsPerVertex);
  let dest = 0;
  indices.forEach((index) => {
    const start = index * floatsPerVertex;
    for (let j = 0; j < floatsPerVertex; j++) triangles[dest++] = vertices[start+j];
  });
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices), triangles, sheen, layered };
}

// A close-up cut at the photo boundary cannot be lifted without inventing
// its missing edges. Move around its curved surface within the original crop.
export function closeupMesh(id: string) {
  const vertices: number[] = [], indices: number[] = [];
  const n = 40;
  for (let j=0; j<=n; j++) {
    for (let i=0; i<=n; i++) {
      const x = i/n - .5, y = .5 - j/n;
      const radial = Math.hypot(x,y*.75);
      let z = 0;
      if (id.includes('jamun')) z = 29 * Math.sqrt(Math.max(.005,1 - 4 * radial * radial));
      else {
        const seam = id.includes('gujiya') ? .083 + y*.38 : -.025 - y*.22;
        z = 12 * Math.sqrt(Math.max(.01,1- 8 * (Math.abs(x-seam)-.26)**2 - 1.8*y*y));
      }
      const k = 1 - z/cameraDistance;
      vertices.push(x * 100 * k,y * 75 * k,z,i/n,j/n,x*1.3,y*.95,.9,0);
      const v = j*(n+1)+i;
      if (i<n && j<n) indices.push(v,v+1,v+n+1,v+n+1,v+1,v+n+2);
    }
  }
  return finish(vertices,indices,id.includes('jamun') ? .14 : .026,false);
}

export function makeFoodMesh(id: string, piece: Serving) {
  if (id === "dry:besan-sev") return sevMesh(piece);
  const [cx,cy] = piece.origin;
  const [w,h] = piece.bounds;
  const size = Math.min(w,h*.75);
  const material = surface(id,w);
  const contour = piece.edge.length > 38 ? piece.edge : subdivide(subdivide(piece.edge));
  const vertices: number[] = [], indices: number[] = [];
  const face = material.dome * size;
  const back = material.back * size;
  const rounded = material.dome >= .22;
  const rings = [
    // Relative radius, depth, side texture weight.
    [.0001,face,0],[.25,face*.971,0],[.48,face*(rounded ? .886:.93),0],
    [.67,face*(rounded ? .746:.85),0],[.81,face*(rounded ? .58:.72),0],
    [.905,face*(rounded ? .43:.59),0],[.966,face*(rounded ? .26:.34),.04],
    [.99,face*.14,.15],[1,0,.31],[.988,-back*.27,.6],
    [.932,-back*.56,.87],[.804,-back*.8,1],[.57,-back*.95,1],[.001,-back,1],
  ];
  const n = contour.length;
  for (let r = 0; r < rings.length; r++) {
    const [radius,z,side] = rings[r];
    const a = rings[Math.max(0,r-1)], b = rings[Math.min(rings.length-1,r+1)];
    for (let i = 0; i < n; i++) {
      const dx = contour[i][0] - cx;
      const dy = (cy - contour[i][1]) * .75;
      const length = Math.max(.01,Math.hypot(dx,dy));
      const angle = Math.atan2(a[1]-b[1],length*(b[0]-a[0]));
      const noise = Math.sin(3.72*i + .8) * Math.cos(i * 1.48);
      const relief = radius > .7 ? .013 * noise * radius : 0;
      const zLocal = z + relief * size;
      const k = 1 - zLocal / cameraDistance;
      // Camera projection of the crust matches the original silhouette at rest.
      const u = Math.min(.983, radius) * (1-.135*side);
      vertices.push(
        (dx*(radius+relief) + cx-50) * k - (cx-50),
        (dy*(radius+relief) + (50-cy)*.75) * k - (50-cy)*.75,
        zLocal, (cx+dx*u)/100, (cy-dy*u/.75)/100,
        dx/length*Math.sin(angle),dy/length*Math.sin(angle),Math.cos(angle),side,
      );
      const v = r*n+i, next = r*n+(i+1)%n;
      if (r+1<rings.length) indices.push(v,v+n,next,next,v+n,next+n);
    }
  }
  return finish(vertices,indices,material.sheen,material.layered);
}

// A sev strand is a curved tube with a narrow, irregular cross section. Trace
// the centreline, then sweep circular rings along it. Texture samples stay
// within the strand even when its narrow ends rotate towards the viewer.
function sevMesh(piece: Serving) {
  const paths: Record<number,Point[]> = {
    68:[[59,42],[61,46],[64,51],[67,55],[71,59],[76,61],[80,61.8],[84,61]],
    40:[[33,35],[36,32],[39,30],[43,29],[46,28.5],[49,29]],
    56:piece.origin[1] < 60 ? [[49,53],[52,50],[55,47],[58,43.7],[60,42]] : [[49,72],[52,75],[55,77],[58,79],[62,80]],
    70:[[61,22],[63,19],[67,17.7],[71,16.8],[75,16.6],[78,17]],
    76:[[68,48],[73,46],[77,43],[81,40],[85,38]],
    69:[[64,64],[68,64],[71,64],[75,64.5],[78,65]],
  };
  const [cx,cy] = piece.origin;
  const points = paths[cx];
  const vertices: number[] = [], indices: number[] = [];
  const n = 12;
  const m = 26;
  for (let i=0; i<=m; i++) {
    const t = i/m * (points.length-1);
    const k = Math.min(Math.floor(t),points.length-2);
    const a = points[k], b = points[k+1];
    const x = a[0] + (b[0]-a[0])*(t-k);
    const y = a[1] + (b[1]-a[1])*(t-k);
    const phi = Math.atan2((b[1]-a[1])*.75,b[0]-a[0]);
    const radius = (1.15 + .075*Math.sin(4*i+cy)) * (i === 0 || i === m ? .28 : 1);
    for(let j=0;j<n;j++) {
      const angle = j*2*Math.PI/n;
      const nx = -Math.sin(phi)*Math.cos(angle);
      const ny = Math.cos(phi)*Math.cos(angle);
      const nz = Math.sin(angle);
      const z = nz*radius + .7*Math.sin(i*.18);
      // Use the continuous golden crust across the unbroken centre strand.
      const u = .644 + (.124*i/m);
      const v = .644 + .006*Math.cos(angle) + .003*i/m;
      vertices.push(x-cx+radius*nx,(cy-y)*.75-radius*ny,z,u,v,nx,-ny,nz,.35);
      const start = i*n+j, next = i*n+(j+1)%n;
      if(i<m) indices.push(start,next,start+n,next,next+n,start+n);
    }
  }
  return finish(vertices,indices,.032,false);
}
