import { day } from "./day";
import type { Rect } from "./layout";
import type { Sheets } from "./sheets";

export type Paint = {
  rects: Rect[];
  offset: [number, number];
  size: [number, number];
  ratio: number;
  /** Light of every slot, 0 quiet to 1 busy. */
  light: Float32Array;
  /** Colour of every slot's group, three numbers a slot. */
  tint: Float32Array;
  /** How far every slot has appeared, 0 to 1. */
  shown: Float32Array;
  from: number;
  to: number;
  mix: number;
  focus: number;
};

export interface Painter {
  draw(p: Paint): void;
  dispose(): void;
}

const VERTEX = `#version 300 es
in vec2 corner;
in vec4 rect;
in vec4 look; // slot, light, shown, focus
in vec4 tint;
uniform vec2 size;
uniform float grow;
out vec2 at;
flat out vec2 cut;
flat out vec3 hue;
flat out vec4 v;
void main() {
  at = corner;
  v = look;
  float shape = rect.z / rect.w * 144. / 176.;
  cut = vec2(min(1., shape), min(1., 1. / shape));
  hue = tint.rgb;
  vec2 middle = rect.xy + rect.zw * .5;
  float s = grow > 0. ? grow : mix(.82, .965, look.y) * mix(.7, 1., look.z);
  vec2 p = middle + corner * rect.zw * .5 * s;
  gl_Position = vec4(p / size * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at;
flat in vec2 cut;
flat in vec3 hue;
flat in vec4 v;
uniform sampler2D now, next;
uniform float turn, grow;
uniform vec2 sheet;
out vec4 color;
vec3 pick(vec2 q, float lod) {
  vec2 cell = vec2(mod(v.x, sheet.x), floor(v.x / sheet.x));
  vec2 uv = (cell + clamp(q * cut * .5 + .5, .012, .988)) / sheet;
  return lod < 0. ? mix(texture(now, uv).rgb, texture(next, uv).rgb, turn)
                  : mix(textureLod(now, uv, lod).rgb, textureLod(next, uv, lod).rgb, turn);
}
void main() {
  if (grow > 0.) {
    // Light a busy road throws on the wall around it, in the colour of its own picture.
    float d = length(at);
    float fall = pow(max(0., 1. - d), 2.4);
    vec3 c = pick(vec2(0.), 5.);
    c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 2.2);
    color = vec4((max(c, 0.) * .62 + hue * (.12 + .5 * dot(c, vec3(.33)))) * fall * v.y * v.y * v.z * .36, 0.);
    return;
  }
  vec3 c = pick(at, -1.);
  float grey = dot(c, vec3(.3, .59, .11));
  c = mix(vec3(grey) * vec3(.86, .93, 1.08), c, mix(.12, 1.18, v.y));
  c *= mix(.24, 1.16, v.y);
  c = mix(c, c * c * (3. - 2. * c), .35 * v.y);
  color = vec4(c * v.z + v.w * .06, v.z);
}`;

export function makePainter(canvas: HTMLCanvasElement, sheets: Sheets): Painter {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true });
  return gl ? withGl(gl, canvas, sheets) : withCanvas(canvas, sheets);
}

function withGl(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement, sheets: Sheets): Painter {
  const compile = (kind: number, text: string) => {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  gl.useProgram(program);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const u = { size: at("size"), grow: at("grow"), turn: at("turn"), now: at("now"), next: at("next"), sheet: at("sheet") };

  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "corner");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  const tiles = gl.createBuffer();
  const data = new Float32Array(day.cameras.length * 12);
  gl.bindBuffer(gl.ARRAY_BUFFER, tiles);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  ["rect", "look", "tint"].forEach((name, i) => {
    const where = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(where);
    gl.vertexAttribPointer(where, 4, gl.FLOAT, false, 48, i * 16);
    gl.vertexAttribDivisor(where, 1);
  });

  const textures = new Map<number, WebGLTexture>();
  const texture = (step: number) => {
    const known = textures.get(step);
    if (known) return known;
    const image = sheets.get(step);
    if (!image) return null;
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    textures.set(step, made);
    if (textures.size > 5) {
      const far = [...textures.keys()].sort((a, b) => Math.abs(b - step) - Math.abs(a - step))[0];
      gl.deleteTexture(textures.get(far)!);
      textures.delete(far);
    }
    return made;
  };

  return {
    draw(p) {
      const from = texture(p.from);
      if (!from) return;
      const to = texture(p.to);
      const w = Math.round(p.size[0] * p.ratio);
      const h = Math.round(p.size[1] * p.ratio);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      p.rects.forEach((r, i) => {
        data.set([p.offset[0] + r.x, p.offset[1] + r.y, r.w, r.h, r.slot, p.light[r.slot], p.shown[r.slot], p.focus === r.slot ? 1 : 0,
          p.tint[r.slot * 3], p.tint[r.slot * 3 + 1], p.tint[r.slot * 3 + 2], 0], i * 12);
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, tiles);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, from);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, to ?? from);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(u.now, 0);
      gl.uniform1i(u.next, 1);
      gl.uniform1f(u.turn, to ? p.mix : 0);
      gl.uniform2f(u.size, p.size[0], p.size[1]);
      gl.uniform2f(u.sheet, day.sheet[0], day.sheet[1]);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform1f(u.grow, 5.5);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, p.rects.length);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(u.grow, 0);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, p.rects.length);
    },
    dispose() {
      textures.forEach((t) => gl.deleteTexture(t));
      gl.deleteBuffer(corners);
      gl.deleteBuffer(tiles);
      gl.deleteProgram(program);
    },
  };
}

/** Without WebGL the wall still works: busy roads bright, quiet roads dark, no glow. */
function withCanvas(canvas: HTMLCanvasElement, sheets: Sheets): Painter {
  const c = canvas.getContext("2d")!;
  return {
    draw(p) {
      const sheet = sheets.get(p.mix > 0.5 ? p.to : p.from) ?? sheets.get(p.from);
      if (!sheet) return;
      canvas.width = Math.round(p.size[0] * p.ratio);
      canvas.height = Math.round(p.size[1] * p.ratio);
      c.scale(p.ratio, p.ratio);
      const w = sheet.width / day.sheet[0];
      const h = sheet.height / day.sheet[1];
      for (const r of p.rects) {
        c.globalAlpha = p.shown[r.slot] * (0.25 + 0.75 * p.light[r.slot]);
        c.drawImage(sheet, (r.slot % day.sheet[0]) * w, Math.floor(r.slot / day.sheet[0]) * h, w, h,
          p.offset[0] + r.x + 1, p.offset[1] + r.y + 1, r.w - 2, r.h - 2);
      }
    },
    dispose() {},
  };
}
