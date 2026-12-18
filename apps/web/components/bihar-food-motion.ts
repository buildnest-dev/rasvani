export type Point = readonly [x: number, y: number];
type Shape = {
  origin: Point;
  bounds: Point;
  edge: readonly Point[];
};
type Target = readonly [x: number, y: number, width: number, roll: number, pitch: number, yaw: number, bend: number];
export type Serving = Shape & { target: Target; delay: number };
type Shot = { seconds: number; pieces: Serving[]; pan: number; seed: number; macro: boolean };

function oval(x: number, y: number, rx: number, ry: number): Shape {
  const edge: Point[] = Array.from({ length: 48 }, (_, i) => {
    const a = i * Math.PI / 24;
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry];
  });
  return { origin: [x,y], bounds: [rx * 2, ry * 2], edge };
}

// Clockwise outlines on the centre-cropped photograph, in image percentages.
function cut(x: number, y: number, ...xy: number[]): Shape {
  const edge: Point[] = [];
  for (let i = 0; i < xy.length; i += 2) edge.push([xy[i], xy[i+1]]);
  const span = (v: number[]) => Math.max(...v) - Math.min(...v);
  return { origin: [x,y], bounds: [span(edge.map(p => p[0])),span(edge.map(p => p[1]))], edge };
}

function fly(shape: Shape, target: Target, delay = 0): Serving {
  return { ...shape, target, delay };
}

function shot(seconds: number, pan: number, ...pieces: Serving[]): Shot {
  return { seconds, pieces, pan, seed: Math.round(100 * seconds + pan * 19), macro: pieces.length === 0 };
}

// Small foods launch in a staggered fan. Each piece uses a different part of
// the photo, including individual flakes, browned kernels and pistachio slivers.
function scatter(seconds: number, pan: number, width: number, ...pieces: Shape[]) {
  const layout: Point[] = [[50,34],[23,49],[77,51],[67,21],[35,19],[15,29],[88,31],[54,64],[33,67],[72,69]];
  return shot(seconds, pan, ...pieces.map((piece, i) => {
    const [x,y] = layout[i];
    const turn = (i + (pan > 0 ? 1 : 0)) % 2 ? -1 : 1;
    const phase = i * 4.73 + seconds * 61;
    const w = width * [1,.71,.81,.53,.56,.43,.41,.6,.39,.36][i];
    return fly(piece, [
      x + 3 * Math.cos(phase), y + 4 * Math.sin(phase), w,
      turn * (24 + 34 * Math.cos(phase)), 29 * Math.sin(phase), turn * (18 + i),
      turn * (4 + i % 3 * 2),
    ], .065 * (i % 3) + .032 * i);
  }));
}

const leaf = cut(43,34,36,30,38,27,39,25,42,24,45,23.8,47,25,48.5,28,49.9,33,50,37,49,40,46,43,43,44,40,41.5,37,37,36,34);
const fluted = cut(23,74,15,74,16.4,69,19,65,20.3,62,22,61,24,62,27,63,31,65,34,68,35.5,71,35,77,34.5,81,32,85,29,86,26,86,21,84,18,81,16,78);
const blossom = cut(59.6,25.6,49.6,26,50,21,52,17,55,14.5,58,13.5,60,12.7,63,14,66,16,68.4,19,69.7,23.7,69,29,67.5,33.2,65,35.7,62,37.4,57,37.2,54,35,51.5,31);
const puff = cut(80,84,71.6,83,72.3,81.4,75,81,79,81.3,82,81.9,84,83.4,85,85.5,84.3,87.4,82,88,77,87,74,86);
const flake = cut(35,45,29.5,47,31.3,44,31.9,42.4,34,42,36,41,38,41.4,37.9,43.2,37,46,35.5,47.5,32,48);

export const biharFoodShots: Readonly<Record<string, Shot>> = {
  'dry:anarsa': shot(4.27,-3,
    fly(cut(39,71,26.5,79,27,74,30,69,33,65,38,60,42,56,47,54,53,54,57,56,58,60,56,63,53,65,49,70,46,77,41,84,37,91,35,93,31,91,28,87),[31,36,43,-14,18,-22,-4]),
    fly(cut(60,80,46,93,50,83,53,74,57,67,60,61,64,61,69,64,72,69,73,75,71,82,67,89,61,94,53,96,47,95),[70,49,39,14,-12,20,7],.16)),
  'dry:batisa': shot(4.11,4,
    fly(cut(50,67,38.1,53,51,44,57,42.6,65,42.2,75.3,60,75,83,50.3,95.3,49.9,73.8),[49,43,42,7,10,-15,5]),
    fly(oval(64.1,35.5,6.3,4.7),[81,26,15,-33,34,17,5],.26),
    fly(cut(33,48,27.5,46,30,45.6,35,46,39.4,45.3,38,48,35,50.5,30,51,27.5,49),[22,44,17,36,22,-32,-6],.36)),
  'dry:belgrami': shot(4.32,-5,
    fly(cut(48,74,22,85,25,78,33,64,40,52,48,49,57,49,62,50,65,53,67.5,61,67,73,64,87,60,95,43,95,29,93,23,90),[50,40,56,-14,16,17,-4])),
  'dry:besan-sev': scatter(3.92,-3,30,
    cut(68,51,59,43,60,42,64,46,68,52,73,57,80,60,84,60,83,62,76,62,71,59,66,54,61,47),
    cut(40,30,32,33,34,30,38,29,44,28,50,28,50,30,44,31,38,32,33,35),
    cut(56,48,49,53,53,49,57,44,59,41,61,42,61,44,58,47,54,51,50,54),
    cut(56,78,49,74,50,72.8,53,75,58,78,63,79,63,82,58,81,53,78),
    cut(70,19,61,21,62,19,68,17,75,16,78,16,78,18,74,19,67,20,62,22),
    cut(76,44,68,48,72,45,77,42,84,38,84,40,78,45,72,49),
    cut(69,65,64,64,66,63,74,63,79,64,79,66,65,66)),
  'dry:chana-bhunja': scatter(3.84,4,24,
    oval(68.5,30,7.5,9.5),oval(31.6,56,6,7.5),oval(82.3,68.6,6.9,8.6),
    oval(70.2,13.1,5.7,6.5),oval(68,57,7.2,9.4),oval(25.7,19.5,5.6,6.7),oval(49.5,75,6.1,7.6)),
  'dry:chura-bhunja': scatter(4.05,-6,20,
    oval(33,25.8,4.1,5.1),oval(66.9,20.5,4.3,4),oval(58.4,62.2,3.1,4.6),
    cut(45,46,39,44,44,42,47,44,50,49,46,49,42,47),
    oval(21.2,53.7,4.3,3.3),oval(86,50.8,2.5,3.1),oval(47,40,4.1,2.2)),
  'dry:dry-chura-mixture': scatter(4.18,4,22,
    cut(83,26,76,23,81,22,85,22,87,24,90,30,87,30,81,28,79,26),flake,
    cut(73,35,70.3,31,71.8,30.7,72.5,32,73,34,75.5,37,75,39,73,38,71,35),
    oval(57.6,19.2,2,2.3),oval(39.6,54,4.3,2.2),oval(67.4,14.5,1.7,2.1),oval(51,61,3.2,5)),
  'dry:dry-thekua': shot(4.39,-5,
    fly(blossom,[60,36,41,-17,18,21,5]),
    fly(leaf,[22,52,23,24,-16,-21,-3],.24)),
  'dry:gur-chikki': shot(4.23,4,
    fly(cut(50,43,20.4,44,24,36,31,31,41,26,58,17,66,25,78,39,80,43,78,53,67,60,57,66,45,70,41,71,37,64,34,64,26,58,20.4,50),[49,42,67,12,-19,12,-5])),
  'dry:katarni-chura': scatter(4.21,-2,25,
    cut(75,39,68,41,71,36,75,32,81,30,83,33,81,39,78,44,74,47,71,46),
    oval(60.5,53.7,4.6,7.2),oval(84,59,7.9,3.3),oval(32,68,8.2,3.6),oval(50,77,3.7,7.5),oval(16,53,6.8,3.3),oval(44,43,4.2,6.8)),
  'dry:khaja': shot(4.34,5,
    fly(cut(76,47,60.2,48,65,38,69,34,75,33,82,33,91,36,92,41,88,49,83,55,77,59,68,59,62,55),[60,39,48,17,16,-19,5]),
    fly(oval(40,22.2,9.4,16.1),[23,39,21,-34,-8,22,-4],.19)),
  'dry:khurma': shot(4.09,-4,
    fly(cut(29,69,16.8,69,19,62,24,53,28,49,33,49,40,56,39,69,35,81,30,88,24,88,20,84),[32,44,36,-20,12,-18,-6]),
    fly(cut(56,67,42,79,46,62,50,53,55,49,60,50,65,56,67,65,65,79,61,87,51,84),[68,37,34,21,-18,15,4],.13)),
  'dry:makai-ke-lawa': scatter(3.78,3,23,
    cut(45,30,40.4,29,41.6,25,43.7,23.1,44.6,21.5,46.3,22.6,47,25,48.2,27,48,32,47,35,44.3,36,43.2,34.2,42.2,34.5,41.7,31),
    oval(29.4,37,3.4,4.1),oval(66,59,3.8,4.3),oval(56.3,31,4,4.5),oval(43,49,3.5,4.3),oval(70,23,3.2,3.9),oval(79.3,34,2.7,4.3)),
  'dry:makhana-ladoo': shot(4.07,6,
    fly(cut(43,65,33,65,36,54,40,48,44,46,48,47,50,53,49,61,50,71,49,78,46,79,39,76),[34,42,31,-18,12,-21,-6]),
    fly(cut(61,69,52,72,55,56,58,53,63,53,69,57,71,63,71,73,68,80,62,85,55,85,52,82),[66,34,33,14,21,20,5],.11),
    fly(oval(22.1,70.2,4.8,5.1),[15,21,11,29,21,13,-5],.4)),
  'dry:maner-laddu': shot(4.29,-3,
    fly(cut(45,75,27.3,78,28,71,32,64,36,58,41,55,45,54,48,55,54,58,58,63,62,71,63,79,61,87,57,91,52,93,45,94,38,93,33,91,29,87),[50,40,48,13,19,-22,6])),
  'dry:masala-makhana': scatter(3.97,-4,29,
    oval(49,52,10,12.9),oval(29,46,10.4,13.1),oval(69.9,14.3,9.5,11.5),oval(38,19,10.4,11.5),oval(83,31.7,8.8,12)),
  'dry:murmura': scatter(4.08,5,29,
    cut(49,67,42,68,43,65,47,64,51,64,56,65,58,68,57,70,50,70,45,70),puff,
    cut(87,91,79.5,92,81,89,87,87,92,87,94,88,94,90,91,91,85,93,80,94),
    oval(65.5,44.6,4.4,2.8),oval(29,62,4.2,2.5),oval(49.7,10.1,4.5,2.3),oval(56,67,3.6,2)),
  'dry:murmura-ladoo': shot(4.12,3,
    fly(oval(64,69,24.4,30.8),[49,41,51,18,-21,16,-7])),
  'dry:nimki': shot(3.98,-4,
    fly(cut(54,48,37,54,43,47,52,39,55,38,69,41,67,45,55,58,51,59,41,55),[51,35,47,-18,25,24,4]),
    fly(cut(40,70,24,55,40,58,46,60,54,81,50,81,36,76,33,74),[25,56,29,22,-16,-11,-6],.08),
    fly(cut(54,32,40,35,48,25,52,23,66,25,66,28,56,37,42,38),[77,53,29,24,-28,-24,8],.24)),
  'dry:papdi': shot(4.24,4,
    fly(cut(48,20,31,19,37,10,44,4,61,6,64,9,64,19,58,29,53,37,49,37,31,30),[49,37,50,-12,18,26,-5])),
  'dry:roasted-maize': scatter(3.88,-3,22,
    oval(49.6,45.8,4.2,4.5),oval(38.1,40.6,4.1,4.8),oval(45.7,73.6,4.1,5.3),oval(34.7,76.2,3.5,3.4),oval(68,63,4.1,4.1),oval(54,24.3,3.7,3.6),oval(72.8,23.2,4.3,4.1)),
  'dry:roasted-makhana': scatter(3.99,6,29,
    oval(48,40.3,8.6,11.4),oval(60.4,53.9,8.5,9),oval(89.4,83.3,8.2,11.4),oval(30.6,48.5,7.8,9.1),oval(79.5,42.8,6.5,9.7)),
  'dry:sattu-ladoo': shot(4.17,-4,
    fly(cut(50.7,70,29.7,71,31,61,35,53,42,47,50,44,57,45,64,49,69,56,72,65,73,74,71,84,68,91,63,97,54,99,43,98,36,93,31,84),[49,40,51,-14,16,24,-6])),
  'dry:sattu-mathri': shot(4.22,5,
    fly(cut(75,37,47,25,48,18,51,13,58,8,66,5,74,5,84,9,91,15,96,23,98,36,99,52,98,71,95,79,84,76,74,70,65,63,57,54,51,43),[51,41,50,15,18,22,6])),

  'dry:silao-khaja': shot(4.51,3,
    fly(cut(49,41,28.6,35.6,30,33,33,31,37,30,43,30,48,31.5,54,34.2,61,37.9,65.4,41,68.5,46.8,68.3,50.5,64,53.6,58,54.3,53,53.4,46,51.3,40,48.3,34,43.2,30.7,40),[49,25,55,14,-18,-11,-4]),
    fly(cut(32,57,21.5,39,24,36.9,28,37,29.5,41,35,47,41.8,55,48.4,66,49,72,47.2,75,43,77.2,39,75,34,69,29,59,23,46),[26,53,24,26,16,17,-4],.21),
    fly(cut(74,38,62.5,26,64,24.5,69,26.6,75,31,82.5,39,86,46,86,50.6,83.2,51,78,48,72,41,66,33),[67,57,34,27,13,-15,4],.36)),
  'dry:thekua': shot(4.44,5,
    fly(fluted,[41,36,39,-13,-15,21,-5]),
    fly(blossom,[76,52,27,-26,20,-21,3],.21)),
  'dry:til-ladoo': shot(4.15,-5,
    fly(oval(49.6,30,11.4,16),[48,35,37,-26,-19,-23,4]),
    fly(oval(76,33,11.4,15),[77,53,24,18,18,21,7],.23)),
  'dry:til-gur-ladoo': shot(4.25,4,
    fly(oval(65,46,16.4,19.4),[54,39,48,22,18,-19,6])),
  'dry:tilkut': shot(4.38,-3,
    fly(cut(43,38,14.1,33,18,26,22,14,31,6,40,1,47,1,56,5,65,13,71,25,73.4,36,71,49,67,58,59,69,46,77,37,76,28,72,19,62,15.4,50),[49,40,54,-18,26,16,-5])),
  'siwan:balushahi': shot(4.13,4,
    fly(cut(61,35,42,40,43,30,49,20,56,15,64,13,72,17,78,25,80,33,78,43,72,53,67,57,57,58,47,51),[46,38,48,24,-17,21,-6])),
  'siwan:doodh-laddoo': shot(4.19,-3,
    fly(cut(61,39,41,43,42,33,45,27,51,22,57,16,64,17,70,22,77,29,81,37,81,45,78,51,73,58,66,62,58,59,54,57,45,54),[53,39,49,-16,21,-17,6])),
  'siwan:jhal-muri': scatter(3.95,5,21,
    cut(49,27,42,27,45,24,44,21,48,23,52,21,55,24,54,27,56,30,52,31,52,34,49,33,47,34,46,30),
    oval(54,51.2,3.2,3.5),oval(44,74.5,3.1,4),oval(53,84,3,3.1),oval(38.4,32.6,1.6,4.4),oval(22,31.5,2.3,2.5),oval(46,52,3.3,1.8)),
  'siwan:kala-jamun': shot(4.33,-5),
  'siwan:mawa-barfi': shot(4.37,4,
    fly(cut(64,49,36.5,42,47,36,60,28,64,26,67,29,81,37,93,42,92.2,60,73,66,70,67,55,58,45,51,36.8,49),[49,38,63,13,-17,15,-8])),
  'siwan:peda': shot(4.24,-6,
    fly(cut(55.8,55.8,32.5,57,33.6,49,38,41,44,35,54,33,63,34,70,39,75,47,77.2,56,76,67,70,75,60,81,48,80,39,73,34,66),[48,38,52,-12,19,-17,5])),
  'siwan:sattu': shot(4.41,4,
    fly(cut(51,83,40.6,82,42,78,45,74,50,71.8,55,71.6,60,74,61,80,59,89,55,95,50,96,44,93,41,88),[47,37,32,-25,23,18,-5]),
    fly(cut(66,18,62,17,64,15.6,68,16,71.4,20,70,22,66,21,63,20),[71,30,19,23,-23,13,7],.22),
    fly(oval(32.6,86.8,2.3,2.7),[28,51,9,36,-16,20,-4],.3),
    fly(oval(17.1,81,2.1,2.3),[73,57,8,-32,19,-23,5],.39)),
  'research:kheer-makhana': shot(4.32,-5,
    fly(oval(55.3,38,8.2,8.9),[52,35,27,-18,-17,24,4]),
    fly(oval(70.3,31.9,6.6,6.5),[77,46,18,27,21,-19,6],.18),
    fly(oval(32.4,42,6,5.1),[25,47,17,-27,18,26,-6],.29),
    fly(cut(57,13,51,16,53,13,60,11,64,10,63,12,57,16,52,17),[33,22,16,36,-15,22,-3],.45)),
  'research:khoye-ki-lai': shot(4.16,3,
    fly(cut(48,40,31,37,33,31,38,26,42,21,47,19,54,22,58,25,62,31,65,41,63,48,59,53,53,58,46,58,38,56,33,49),[49,39,49,22,16,-14,-6])),
  'homepage:perukia': shot(4.35,-4,
    fly(cut(55,41,26.6,58,28,48,34,36,43,27,49,22,56,20,65,23,70,28,77,37,82,50,80,52,73,51,66,54,55,56,48,59,33,60),[51,39,61,-19,20,-22,5])),
  'homepage:gujiya': shot(4.46,6,
    fly(cut(30,52,1,42,4,24,13,18,25,13,33,11,42,18,54,24,58,34,58,46,52,57,44,66,36,76,27,87,17,97,13,98,6,90,2,77),[28,43,40,-12,8,-14,-4]),
    fly(cut(75,36,45,19,56,10,68,4,76,1,86,2,94,7,98,15,99,37,98,62,88,63,78,59,66,54,60,49,58,37,55,29),[71,36,40,17,-18,16,5],.14)),
};

export function smoothstep(t: number) {
  const x = Math.min(1, Math.max(0,t));
  return x * x * (3 - 2 * x);
}

export const cameraDistance = 205;
export type Pose = {
  x: number; y: number; depth: number;
  roll: number; tilt: number; yaw: number;
  opacity: number; rise: number;
};

export function camera(shot: Shot, t: number) {
  const p = Math.max(0, Math.min(t,1));
  const rise = smoothstep(p / .365) * smoothstep((1 - p) / .355);
  const arc = Math.sin(Math.PI * p);
  const drift = Math.sin(2 * Math.PI * p);
  const focus = .73 * rise + .27 * arc * arc;
  return {
    focus, drift, pan: shot.pan * focus * (.46 + .43 * drift),
    zoom: 1 + focus * (.11 + .024 * drift),
    drop: focus * (43 - 2 * drift),
  };
}

// Position is expressed in camera space, not as a CSS transform. Re-project
// each centre along its viewing ray so increasing depth keeps its aim point.
export function foodPose(piece: Serving, t: number, shot: Shot, index: number): Pose {
  const view = camera(shot,t);
  const d = piece.delay / shot.seconds;
  const p = Math.max(0,Math.min(1,(t-d)/(1-d*1.45)));
  const [ox,oy] = piece.origin;
  const [tx,ty,width,roll,tilt,yaw,bend] = piece.target;
  const ascent = smoothstep(p / .347);
  const landing = smoothstep((1-p) / .315);
  const travel = ascent * landing;
  const arc = Math.sin(p * Math.PI);
  const rise = travel * .6 + arc * arc * .4;
  const turn = Math.sin((p * 2 + .025 * index) * Math.PI);
  const swing = .88 * turn + .12 * Math.sin(4 * Math.PI * p);
  const baseX = 50 + view.pan + (ox - 50) * view.zoom;
  const anchor = 1 - .88 * smoothstep(p/.23) * smoothstep((1-p)/.21);
  const margin = Math.max(0,100-oy-piece.bounds[1]/2);
  const baseY = oy + Math.min(view.drop * anchor + (oy-50)*(view.zoom-1),margin * .65);
  const x = baseX + (tx - baseX) * rise + swing * bend * travel;
  const y = baseY + (ty - baseY) * rise - 2.2 * travel * turn;
  const magnification = width / piece.bounds[0];
  const scale = view.zoom + (magnification - view.zoom) * rise;
  const direction = bend > 0 ? 1 : -1;
  return {
    x: (x-50) / scale, y: (50-y) * .75 / scale,
    depth: cameraDistance * (1 - 1 / scale),
    roll: rise * (roll + 13 * swing * direction),
    tilt: rise * (tilt * .65 + 18 * turn),
    yaw: rise * (yaw * .60 - 23 * swing * direction),
    opacity: smoothstep((p + .01) / .10) * smoothstep((1.01-p) / .10), rise,
  };
}


export function closeupPose(shot: Shot, t: number): Pose {
  const view = camera(shot,t);
  const k = view.focus, sign = Math.sign(shot.pan);
  return {
    x: k * (-shot.pan * .53 + 2 * view.drift), y: 1.5 * k, depth: k * 54,
    tilt: (5 + 7*view.drift)*k, roll: -sign * (5+1.5*view.drift)*k,
    yaw: sign * k * (3 + 14 * view.drift), opacity:1, rise:k,
  };
}

