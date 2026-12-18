import { closeupMesh, floatsPerVertex, makeFoodMesh } from '@/components/bihar-food-mesh';
import { cameraDistance, type Pose as FoodPose, type Serving } from '@/components/bihar-food-motion';

const vertexSource = `
attribute vec3 position;
attribute vec2 uv;
attribute vec3 normal;
attribute float side;
uniform mat3 rotation;
uniform vec3 location;
varying vec2 photoUV;
varying vec3 faceNormal;
varying vec3 originalNormal;
varying vec3 localPoint;
varying float edge;
void main() {
  vec3 point = rotation * position + location;
  float w = 1.0 - point.z / ${cameraDistance.toFixed(1)};
  gl_Position = vec4(point.x / 50.0, point.y / 37.5, -point.z * w / 235.0, w);
  photoUV = uv;
  faceNormal = rotation * normal;
  originalNormal = normal;
  localPoint = position;
  edge = side;
}
`;

const fragmentSource = `
precision highp float;
uniform sampler2D photo;
uniform float sheen;
uniform float laminated;
uniform float reveal;
varying vec2 photoUV;
varying vec3 faceNormal;
varying vec3 originalNormal;
varying vec3 localPoint;
varying float edge;
void main() {
  vec3 color = texture2D(photo, photoUV).rgb;
  vec3 n = normalize(faceNormal);
  vec3 sun = normalize(vec3(-0.44, 0.56, 0.71));
  float key = max(0.0, dot(sun, n));
  float bakedKey = max(0.0, dot(sun, normalize(originalNormal)));
  float exposure = (0.62 + 0.42 * key) / (0.62 + 0.42 * bakedKey);
  float rim = max(0.0, dot(n, normalize(vec3(0.67, 0.40, 0.29))));
  float grit = fract(sin(dot(floor(localPoint * 17.0), vec3(16.83, 93.41, 51.71))) * 3516.41);
  float layers = sin(localPoint.z * 9.0 + sin(localPoint.x * 0.41) * 1.8);
  float crust = 0.61 + 0.33 * key + 0.08 * grit + laminated * 0.073 * layers;
  float gleam = max(0.0, dot(n, normalize(vec3(0.84,.51,.12))));
  float glint = pow(max(0.0, dot(n, normalize(sun + vec3(0.0, 0.0, 1.0)))), 29.0);
  vec3 lit = color * mix(exposure, crust, edge) + vec3(1.0, .82, .58) * (sheen * glint + rim * edge * .049 + .085 * pow(gleam, 8.0));
  gl_FragColor = vec4(lit * reveal, reveal);
}
`;



function buildProgram(gl: WebGLRenderingContext) {
  const vertex = gl.createShader(gl.VERTEX_SHADER);
  const fragment = gl.createShader(gl.FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;

  gl.shaderSource(vertex, vertexSource);
  gl.shaderSource(fragment, fragmentSource);
  gl.compileShader(vertex);
  gl.compileShader(fragment);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  gl.deleteProgram(program);
  return null;
}

function rotationAt({ roll, tilt, yaw }: FoodPose) {
  const radians = Math.PI / 180;
  const a = Math.cos(tilt * radians);
  const b = Math.sin(tilt * radians);
  const c = Math.cos(yaw * radians);
  const d = Math.sin(yaw * radians);
  const e = Math.cos(roll * radians);
  const f = Math.sin(roll * radians);
  // Column-major Rz · Ry · Rx, shared by the shape and its lighting normals.
  return [
    e * c, f * c, -d,
    e * d * b - f * a, f * d * b + e * a, c * b,
    e * d * a + f * b, f * d * a - e * b, c * a,
  ];
}

export function createFoodRenderer() {
  const view = document.createElement('canvas');
  const rasterWidth = 768;
  const rasterHeight = 576;
  view.width = rasterWidth;
  view.height = rasterHeight;
  const context = view.getContext('webgl', { alpha: true, antialias: true, depth: true });
  if (!context) return null;
  const gl = context;
  const program = buildProgram(gl);
  if (!program) return null;

  const position = gl.getAttribLocation(program, 'position');
  const uv = gl.getAttribLocation(program, 'uv');
  const normal = gl.getAttribLocation(program, 'normal');
  const side = gl.getAttribLocation(program, 'side');
  const rotation = gl.getUniformLocation(program, 'rotation');
  const location = gl.getUniformLocation(program, 'location');
  const sheen = gl.getUniformLocation(program, 'sheen');
  const laminated = gl.getUniformLocation(program, 'laminated');
  const reveal = gl.getUniformLocation(program, 'reveal');

  gl.useProgram(program);
  gl.clearColor(0, 0, 0, 0);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.frontFace(gl.CW);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(gl.getUniformLocation(program, 'photo'), 0);
  [position, uv, normal, side].forEach((attribute) => gl.enableVertexAttribArray(attribute));

  function load(id: string, source: ImageData, pieces: readonly Serving[]) {
    const texture = gl.createTexture();
    if (!texture) return null;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const pixels = new Uint8Array(source.data.buffer, source.data.byteOffset, source.data.byteLength);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, source.width, source.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

    const meshes = (pieces.length ? pieces : [null]).flatMap((piece) => {
      const mesh = piece ? makeFoodMesh(id, piece) : closeupMesh(id);
      const buffer = gl.createBuffer();
      if (!buffer) return [];
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.triangles, gl.STATIC_DRAW);
      return [{
        buffer, count: mesh.triangles.length / floatsPerVertex,
        sheen: mesh.sheen, layered: mesh.layered,
      }];
    });

    function draw(output: CanvasRenderingContext2D, poses: FoodPose[]) {
      if (gl.isContextLost()) return false;
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      meshes.forEach((mesh, index) => {
        const pose = poses[index];
        if (pose.opacity <= .001) return;
        gl.uniform1f(reveal, pose.opacity);
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
        const stride = floatsPerVertex * Float32Array.BYTES_PER_ELEMENT;
        gl.vertexAttribPointer(position, 3, gl.FLOAT, false, stride, 0);
        gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, stride, 3 * Float32Array.BYTES_PER_ELEMENT);
        gl.vertexAttribPointer(normal, 3, gl.FLOAT, false, stride, 5 * Float32Array.BYTES_PER_ELEMENT);
        gl.vertexAttribPointer(side, 1, gl.FLOAT, false, stride, 8 * Float32Array.BYTES_PER_ELEMENT);
        const matrix = rotationAt(pose);
        const {x,y} = pose;
        gl.uniformMatrix3fv(rotation, false, matrix);
        gl.uniform3f(location, x, y, pose.depth);
        gl.uniform1f(sheen, mesh.sheen);
        gl.uniform1f(laminated, Number(mesh.layered));
        gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
      });
      output.drawImage(view, 0, 0, output.canvas.width, output.canvas.height);
      return true;
    }

    function dispose() {
      gl.deleteTexture(texture);
      meshes.forEach(({ buffer }) => gl.deleteBuffer(buffer));
    }
    return { draw, dispose };
  }

  return { type: 'webgl', load, dispose: () => gl.deleteProgram(program) };
}

type Triangles = ReturnType<typeof makeFoodMesh>;
const screenStride = 6;

// A small triangle rasterizer keeps the same mesh, perspective and texture on
// browsers that cannot create a WebGL context. Both paths use a depth buffer.
function projectMesh(mesh: Triangles, pose: FoodPose, projected: Float32Array, width: number, height: number) {
  const matrix = rotationAt(pose);
  const {x:x0,y:y0} = pose;
  const texture = mesh.vertices;
  for (let vertex = 0, out = 0; vertex < texture.length; vertex += floatsPerVertex, out += screenStride) {
    const x = texture[vertex];
    const y = texture[vertex + 1];
    const z = texture[vertex + 2];
    const rx = matrix[0] * x + matrix[3] * y + matrix[6] * z + x0;
    const ry = matrix[1] * x + matrix[4] * y + matrix[7] * z + y0;
    const rz = matrix[2] * x + matrix[5] * y + matrix[8] * z + pose.depth;
    const w = cameraDistance / (cameraDistance - rz);

    const nx = texture[vertex + 5];
    const ny = texture[vertex + 6];
    const nz = texture[vertex + 7];
    const lit = Math.max(0, -.44 * (matrix[0] * nx + matrix[3] * ny + matrix[6] * nz)
      + .55 * (matrix[1] * nx + matrix[4] * ny + matrix[7] * nz)
      + .71 * (matrix[2] * nx + matrix[5] * ny + matrix[8] * nz));
    const sourceLight = Math.max(0, -.44 * nx + .55 * ny + .71 * nz);
    const edge = texture[vertex + 8];
    const shell = .69 + .31 * lit + (mesh.layered ? .073 * Math.sin(z * 9 + x * .7) : 0);
    const lighting = ((.62 + .42 * lit) / (.62 + .42 * sourceLight)) * (1 - edge) + shell * edge;

    projected[out] = (rx * w / 100 + .5) * width;
    projected[out + 1] = (.5 - ry * w / 75) * height;
    projected[out + 2] = w;
    projected[out + 3] = texture[vertex + 3] * w;
    projected[out + 4] = texture[vertex + 4] * w;
    const rim = Math.max(0, .84 * (matrix[0]*nx + matrix[3]*ny + matrix[6]*nz)
      + .51 * (matrix[1]*nx + matrix[4]*ny + matrix[7]*nz) + .12 * (matrix[2]*nx + matrix[5]*ny + matrix[8]*nz));
    const half = Math.max(0, -.24 * (matrix[0]*nx + matrix[3]*ny + matrix[6]*nz)
      + .30 * (matrix[1]*nx + matrix[4]*ny + matrix[7]*nz) + .92 * (matrix[2]*nx + matrix[5]*ny + matrix[8]*nz));
    projected[out + 5] = (lighting + .135 * rim**8 + mesh.sheen * half**26) * w;
  }
}

function rasterFood(
  mesh: Triangles, projected: Float32Array, texture: ImageData, frame: ImageData, depths: Float32Array, opacity: number,
) {
  const { width, height, data } = frame;
  const { width: textureWidth, height: textureHeight } = texture;
  for (let triangle = 0; triangle < mesh.indices.length; triangle += 3) {
    const a = mesh.indices[triangle] * screenStride;
    const b = mesh.indices[triangle + 1] * screenStride;
    const c = mesh.indices[triangle + 2] * screenStride;
    const ax = projected[a];
    const ay = projected[a + 1];
    const bx = projected[b];
    const by = projected[b + 1];
    const cx = projected[c];
    const cy = projected[c + 1];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (area <= .001) continue;

    const xMin = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const yMin = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const xMax = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx)));
    const yMax = Math.min(height - 1, Math.ceil(Math.max(ay, by, cy)));
    const da = (by - cy) / area;
    const db = (cy - ay) / area;

    for (let y = yMin; y <= yMax; y++) {
      let wa = ((cx - bx) * (y + .5 - by) - (cy - by) * (xMin + .5 - bx)) / area;
      let wb = ((ax - cx) * (y + .5 - cy) - (ay - cy) * (xMin + .5 - cx)) / area;
      let pixel = y * width + xMin;
      for (let x = xMin; x <= xMax; x++, wa += da, wb += db, pixel++) {
        const wc = 1 - wa - wb;
        if (wa < 0 || wb < 0 || wc < 0) continue;
        const depth = wa * projected[a + 2] + wb * projected[b + 2] + wc * projected[c + 2];
        if (depth <= depths[pixel]) continue;
        depths[pixel] = depth;

        const u = (wa * projected[a + 3] + wb * projected[b + 3] + wc * projected[c + 3]) / depth;
        const v = (wa * projected[a + 4] + wb * projected[b + 4] + wc * projected[c + 4]) / depth;
        const texX = Math.min(textureWidth - 1, Math.max(0, u * textureWidth - .5));
        const texY = Math.min(textureHeight - 1, Math.max(0, v * textureHeight - .5));
        const sx = texX | 0;
        const sy = texY | 0;
        const topLeft = (sy * textureWidth + sx) * 4;
        const right = sx === textureWidth - 1 ? 0 : 4;
        const below = sy === textureHeight - 1 ? 0 : textureWidth * 4;
        const h = texX - sx;
        const vWeight = texY - sy;
        const top = 1 - vWeight;
        const shade = (wa * projected[a + 5] + wb * projected[b + 5] + wc * projected[c + 5]) / depth;
        const dst = pixel * 4;
        for (let channel = 0; channel < 3; channel++) {
          const at = topLeft + channel;
          data[dst + channel] = shade * (
            top * (texture.data[at] * (1 - h) + texture.data[at + right] * h)
            + vWeight * (texture.data[at + below] * (1 - h) + texture.data[at + below + right] * h)
          );
        }
        data[dst + 3] = opacity * 255;
      }
    }
  }
}

export function createSoftwareFoodRenderer() {
  const view = document.createElement('canvas');
  view.width = 512;
  view.height = 384;
  const surface = view.getContext('2d');
  if (!surface) return null;

  const frame = surface.createImageData(view.width, view.height);
  const depths = new Float32Array(view.width * view.height);

  return {
    type: 'software',
    load(id: string, texture: ImageData, pieces: readonly Serving[]) {
      const models = (pieces.length ? pieces : [null]).map((piece) => {
        const mesh = piece ? makeFoodMesh(id, piece) : closeupMesh(id);
        return { mesh, projected: new Float32Array(mesh.vertices.length / floatsPerVertex * screenStride) };
      });
      return {
        draw(output: CanvasRenderingContext2D, poses: FoodPose[]) {
          frame.data.fill(0);
          depths.fill(0);
          models.forEach(({ mesh, projected }, index) => {
            const pose = poses[index];
            if (pose.opacity <= .001) return;
            projectMesh(mesh, pose, projected, view.width, view.height);
            rasterFood(mesh, projected, texture, frame, depths, pose.opacity);
          });
          surface.putImageData(frame, 0, 0);
          output.drawImage(view, 0, 0, output.canvas.width, output.canvas.height);
          return true;
        },
        dispose() { /* Models and texture are reclaimed when the shot ends. */ },
      };
    },
    dispose() { /* The detached canvas is owned by this gallery instance. */ },
  };
}
