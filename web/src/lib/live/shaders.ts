/** Everything on the map is drawn with these. Colours are linear light until the last step, `finish`. */
const AIR = /* glsl */ `
uniform vec3 uSun, uSunColour, uSkyTop, uSkyLow, uAmbient, uLand, uEye;
uniform float uNight, uHaze, uShade;
uniform mat4 uShadowMatrix;
uniform highp sampler2DShadow uShadowMap;
uniform vec4 uFocus; // x, z, reach, strength
uniform vec3 uPointer; // x, z, strength

vec3 sky(vec3 way) {
  float up = max(way.y, 0.0);
  vec3 c = mix(uSkyLow, uSkyTop, 1.0 - pow(1.0 - min(up * 1.5, 1.0), 2.2));
  float near = max(dot(way, uSun), 0.0);
  return c + uSunColour * (pow(near, 6.0) * 0.10 + pow(near, 60.0) * 0.22 + smoothstep(0.9994, 0.9998, near) * 3.0);
}
vec3 haze(vec3 c, vec3 at) {
  vec3 way = at - uEye;
  float far = length(way);
  float amount = 0.94 * (1.0 - exp(-pow(far * uHaze * 0.86, 2.8)));
  vec3 flatWay = normalize(vec3(way.x, max(way.y, 0.0) + 0.02 * far, way.z));
  return mix(c, sky(flatWay), clamp(amount, 0.0, 1.0));
}
float lit(vec3 at, float slope) {
  if (uShade < 0.01) return 1.0;
  vec3 p = (uShadowMatrix * vec4(at, 1.0)).xyz * 0.5 + 0.5;
  if (p.x < 0.002 || p.x > 0.998 || p.y < 0.002 || p.y > 0.998) return 1.0;
  float size = float(textureSize(uShadowMap, 0).x);
  // Sixteen neighbours in four looks: each look falls between two pairs, as far as each pair counts, for a soft edge without steps.
  vec2 spot = p.xy * size - 0.5, part = fract(spot), whole = floor(spot) + 0.5;
  vec2 w0 = 2.0 - part, w1 = 1.0 + part;
  vec2 a = (whole - 1.0 + 1.0 / w0) / size, b = (whole + 1.0 + part / w1) / size;
  float depth = p.z - 0.0005 - slope * 0.0014;
  float open = w0.x * w0.y * texture(uShadowMap, vec3(a, depth)) + w1.x * w0.y * texture(uShadowMap, vec3(b.x, a.y, depth))
    + w0.x * w1.y * texture(uShadowMap, vec3(a.x, b.y, depth)) + w1.x * w1.y * texture(uShadowMap, vec3(b, depth));
  float edge = smoothstep(0.5, 0.42, max(abs(p.x - 0.5), abs(p.y - 0.5)));
  return mix(1.0, open / 9.0, uShade * edge);
}
vec3 focus(vec3 c, vec3 at) {
  float out_ = smoothstep(uFocus.z, uFocus.z * 2.6, distance(at.xz, uFocus.xy)) * uFocus.w;
  return mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))) * 0.5, out_ * 0.6);
}
float touch(vec3 at, float reach) {
  float d = distance(at.xz, uPointer.xy) / reach;
  return exp(-d * d) * uPointer.z;
}
vec4 finish(vec3 c) {
  c *= 0.78;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  return vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}`;

/** Buildings stand up from the middle outwards when the page opens. */
const RISE = /* glsl */ `
uniform float uRise;
float rise(vec2 at) {
  float t = clamp(uRise * 2.0 - length(at) / 12000.0, 0.0, 1.0);
  return 1.0 - pow(1.0 - t, 3.0);
}`;

const out_ = "out highp vec4 pc_colour;\n";

export const wallVertex = (shadow: boolean) => /* glsl */ `
in vec4 edge; in vec2 tall;
uniform float uUnit; uniform vec3 uEye;
${shadow ? "uniform mat4 uCast;" : "out vec3 vAt; out vec2 vWall; flat out vec3 vNormal; flat out vec2 vTall;"}
${RISE}
void main() {
  vec4 e = edge * uUnit;
  vec2 a = vec2(e.x, -e.y), b = vec2(e.z, -e.w);
  float height = tall.x * 2.0;
  vec2 along = b - a;
  float len = max(length(along), 0.01);
  vec3 normal = vec3(-along.y, 0.0, along.x) / len;
  vec3 at = vec3(mix(a, b, position.x), position.y * height * rise(a)).xzy;
  ${shadow ? "gl_Position = uCast * vec4(at, 1.0);" : `
  vAt = at; vNormal = normal; vTall = vec2(height, tall.y);
  vWall = vec2(position.x * len, position.y * height);
  // A wall that faces away is folded to nothing before it costs any pixels.
  gl_Position = dot(normal.xz, uEye.xz - a) < 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(at, 1.0);`}
}`;

export const roofVertex = (shadow: boolean) => /* glsl */ `
in vec2 corner; in vec2 tall;
uniform float uUnit;
${shadow ? "uniform mat4 uCast;" : "out vec3 vAt; flat out vec2 vTall;"}
${RISE}
void main() {
  vec2 p = corner * uUnit;
  vec3 at = vec3(p.x, tall.x * 2.0 * rise(p), -p.y);
  ${shadow ? "gl_Position = uCast * vec4(at, 1.0);" : "vAt = at; vTall = tall; gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);"}
}`;

export const shadowFragment = `${out_}void main() { pc_colour = vec4(1.0); }`;

const TONE = /* glsl */ `
vec3 tone(float seed, float height) {
  float s = seed / 255.0;
  // Stone and concrete, from slate to sand, with a few dark towers.
  vec3 c = mix(vec3(0.27, 0.28, 0.30), vec3(0.47, 0.44, 0.39), s * s);
  c = mix(c, vec3(0.13, 0.17, 0.21), smoothstep(90.0, 240.0, height) * step(0.45, fract(seed * 0.173)));
  return c;
}`;

export const wallFragment = /* glsl */ `
${out_}
in vec3 vAt; in vec2 vWall; flat in vec3 vNormal; flat in vec2 vTall;
${AIR}
${TONE}
vec3 rooms(vec2 cell, float seed, float share) {
  float home = hash(floor(cell) + seed * 7.0);
  vec3 lamp = mix(vec3(1.0, 0.58, 0.22), vec3(0.80, 0.90, 1.0), step(0.8, fract(home * 17.0 + seed * 0.013)));
  return lamp * step(home, share) * (0.5 + fract(home * 91.0));
}
void main() {
  vec3 c = tone(vTall.y, vTall.x) * mix(vec3(0.86, 0.90, 0.96), vec3(1.08, 1.02, 0.94), fract(vTall.y * 0.617));
  float face = max(dot(vNormal, uSun), 0.0);
  float shadow = face > 0.0 ? lit(vAt + vNormal * 2.0, 1.0 - face) : 0.0;
  float foot = mix(0.42, 1.0, smoothstep(0.0, 46.0, vAt.y)); // light has trouble reaching the street
  vec3 light = uSunColour * face * shadow + uAmbient * foot * (0.82 + 0.18 * vNormal.x);
  // Floors and windows, melting into their average where they get too small to draw.
  float kind = fract(vTall.y * 0.311);
  vec2 cell = vec2(vWall.x / (kind < 0.34 ? 9.0 : 3.4), vWall.y / 5.2);
  float fine = 1.0 - smoothstep(0.25, 0.7, max(fwidth(cell.x), fwidth(cell.y)));
  vec2 room = fract(cell);
  // Three kinds of front: long bands of glass, single windows, and upright fins.
  float side = kind < 0.34 ? 0.03 : kind < 0.72 ? 0.2 : 0.14;
  float foot_ = kind < 0.72 ? 0.3 : 0.08;
  float pane = smoothstep(side, side + 0.05, room.x) * smoothstep(1.0 - side, 0.95 - side, room.x) * smoothstep(foot_, foot_ + 0.06, room.y) * smoothstep(0.92, 0.86, room.y);
  // Up close the windows stay a texture of the wall, not a drawing on it.
  float glass = mix(0.45, mix(0.45, pane, 0.55), fine);
  vec3 way = normalize(vAt - uEye);
  vec3 back = reflect(way, vNormal);
  back.y = abs(back.y) + 0.08;
  float shine = 0.10 + 0.75 * pow(1.0 - max(dot(-way, vNormal), 0.0), 3.0);
  c = c * light;
  c = mix(c, c * 0.35 + sky(normalize(back)) * shine * foot, glass * 0.8);
  c *= 0.9 + 0.1 * smoothstep(0.0, 6.0, vTall.x - vAt.y) + 0.35 * smoothstep(2.4, 0.6, vTall.x - vAt.y) * fine; // a lit parapet
  // Lit rooms. From far away one spot stands for several rooms, so the city keeps sparkling instead of turning grey.
  float level = max(0.0, log2(max(max(fwidth(cell.x), fwidth(cell.y)) * 1.7, 1.0)));
  float share = 0.21 * uNight * (0.35 + 1.3 * fract(vTall.y * 0.37)) * mix(1.0, 0.32, clamp(level * 0.4, 0.0, 1.0));
  vec3 lamps = mix(rooms(cell / exp2(floor(level)), vTall.y, share), rooms(cell / exp2(floor(level) + 1.0), vTall.y, share), fract(level));
  c += lamps * mix(0.72, pane, fine) * 1.35;
  c += vec3(1.0, 0.62, 0.30) * uNight * 0.16 * exp(-vAt.y / 14.0); // street light on the lowest floors
  c += (c + 0.02) * touch(vAt, 260.0) * 0.55;
  pc_colour = finish(haze(focus(c, vAt), vAt));
}`;

export const roofFragment = /* glsl */ `
${out_}
in vec3 vAt; flat in vec2 vTall;
${AIR}
${TONE}
void main() {
  float grain = noise(vAt.xz / 9.0) * 0.6 + noise(vAt.xz / 2.6) * 0.4;
  vec3 c = tone(vTall.y, vTall.x * 2.0) * mix(0.42, 0.72, grain) * mix(1.0, 0.8, smoothstep(0.35, 0.75, uSun.y)) * mix(0.9, 1.1, fract(vTall.y * 0.443));
  c *= uSunColour * max(uSun.y, 0.0) * lit(vAt + vec3(0.0, 1.5, 0.0), 1.0 - uSun.y) + uAmbient * 1.08;
  c += (c + 0.02) * touch(vAt, 260.0) * 0.55;
  pc_colour = finish(haze(focus(c, vAt), vAt));
}`;

export const flatVertex = /* glsl */ `
in vec2 corner; uniform float uUnit; out vec3 vAt;
void main() {
  vAt = vec3(corner.x, 0.0, -corner.y) * uUnit;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
}`;

export const landFragment = (green: boolean) => /* glsl */ `
${out_}
in vec3 vAt;
${AIR}
void main() {
  vec3 c = ${green ? "mix(vec3(0.045, 0.085, 0.045), vec3(0.10, 0.155, 0.075), noise(vAt.xz / 34.0) * 0.6 + noise(vAt.xz / 9.0) * 0.4)" : "uLand * (0.82 + 0.3 * noise(vAt.xz / 22.0))"};
  c *= uSunColour * max(uSun.y, 0.0) * lit(vAt, 1.0 - uSun.y) + uAmbient;
  c += vec3(1.0, 0.62, 0.32) * uNight * ${green ? "0.004" : "0.018"};
  c += (c + 0.02) * touch(vAt, 420.0) * 0.5;
  pc_colour = finish(haze(focus(c, vAt), vAt));
}`;

export const waterFragment = /* glsl */ `
${out_}
in vec3 vAt;
uniform float uClock;
${AIR}
void main() {
  vec3 way = normalize(vAt - uEye);
  float far = length(vAt - uEye);
  vec2 p = vAt.xz / 26.0;
  vec2 slope = vec2(
    noise(p + uClock * 0.35) - noise(p + 7.3 - uClock * 0.28),
    noise(p.yx + 3.1 + uClock * 0.31) - noise(p.yx - uClock * 0.33));
  vec3 normal = normalize(vec3(slope.x * 0.16, 1.0, slope.y * 0.16));
  vec3 back = reflect(way, normal);
  back.y = abs(back.y);
  float edge = 0.04 + 0.96 * pow(1.0 - max(dot(-way, normal), 0.0), 4.0);
  vec3 deep = mix(vec3(0.035, 0.085, 0.10), vec3(0.010, 0.018, 0.034), uNight) * (uAmbient + uSunColour * 0.35 * max(uSun.y, 0.0));
  vec3 c = mix(deep, sky(back), clamp(edge * 0.85 + 0.1, 0.0, 1.0));
  c += uSunColour * pow(max(dot(back, uSun), 0.0), 220.0) * 2.4 * smoothstep(24000.0, 5000.0, far);
  c *= mix(0.72, 1.0, lit(vAt, 0.0));
  pc_colour = finish(haze(focus(c, vAt), vAt));
}`;

export const roadVertex = (cameras: number) => /* glsl */ `
in vec4 spot; in vec3 turn; in vec4 near;
uniform vec3 uEye; uniform float uPixel, uWide, uReach; uniform vec4 uPlace[${cameras}];
out vec3 vAt; out vec4 vRoad; out vec4 vTint;
void main() {
  float far = distance(uEye, vec3(spot.x, 0.0, spot.y));
  float half_ = max(turn.z, far * uPixel * (0.35 + turn.z * 0.075)) * uWide;
  vec2 at = spot.xy + turn.xy * spot.w * half_;
  vAt = vec3(at.x, 0.0, at.y);
  vRoad = vec4(spot.z, spot.w, turn.z, far);
  // uPlace: colour of a camera, and how much it has to say.
  vec4 a = uPlace[int(near.x)], b = uPlace[int(near.z)];
  float wa = near.y * near.y * a.w, wb = near.w * near.w * b.w;
  vec3 colour = (a.rgb * wa + b.rgb * wb) / max(wa + wb, 0.0001);
  vTint = vec4(colour, clamp(max(near.y * a.w, near.w * b.w), 0.0, 1.0));
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
}`;

export const roadFragment = (glow: boolean) => /* glsl */ `
${out_}
in vec3 vAt; in vec4 vRoad; in vec4 vTint;
uniform float uClock, uFlow;
${AIR}
float cars(float along, float side, float gap) {
  float s = along / gap * sign(side) - uClock * 26.0 / gap;
  float id = floor(s), f = fract(s);
  float there = step(hash(vec2(id, sign(side) * 3.0 + floor(vRoad.z))), uFlow);
  return there * smoothstep(0.25, 0.85, f) * smoothstep(1.0, 0.93, f);
}
void main() {
  float side = vRoad.y;
  float level = log2(max(vRoad.w / 900.0, 1.0));
  float gap = 46.0 * exp2(floor(level));
  float dots = mix(cars(vRoad.x, side, gap), cars(vRoad.x, side, gap * 2.0), fract(level));
  float lane = 1.0 - smoothstep(0.25, 0.75, abs(abs(side) - 0.5) * 2.0);
  float evening = max(uNight, 0.0);
  ${glow ? `
  float soft = pow(1.0 - abs(side), 2.2);
  vec3 c = mix(vec3(1.0, 0.55, 0.22) * 0.10, vTint.rgb * 0.62, vTint.a) * soft * mix(vTint.a * 0.62, 1.0, evening) * mix(0.12, 1.0, smoothstep(700.0, 3200.0, vRoad.w));
  c *= exp(-pow(vRoad.w * uHaze, 2.6)) * mix(1.0, 1.5, smoothstep(0.35, 0.75, uSun.y));
  pc_colour = vec4(pow(c, vec3(1.0 / 2.2)) * 0.8, 1.0);` : `
  vec3 light = uSunColour * max(uSun.y, 0.0) * lit(vAt, 1.0 - uSun.y) + uAmbient;
  vec3 c = mix(vec3(0.17, 0.175, 0.185) * light, vec3(1.0, 0.56, 0.24) * 0.17, evening);
  // From above a road is a line of colour; from close by it is asphalt that the colour lies on.
  float close_ = 1.0 - smoothstep(900.0, 4200.0, vRoad.w);
  c = mix(c, vTint.rgb * mix(0.95, 0.62, evening) * mix(1.0, 0.5, close_), vTint.a * mix(0.94, 0.7, close_));
  vec3 lamp = mix(mix(vec3(1.0, 0.13, 0.06), vec3(1.0, 0.93, 0.8), step(0.0, side)), vTint.rgb * 1.5 + 0.35, vTint.a);
  c = mix(c, lamp * mix(1.1, 1.9, evening), dots * lane * mix(0.16 + vTint.a * 0.7, 1.0, evening));
  pc_colour = finish(haze(focus(c, vAt), vAt));`}
}`;

export const railVertex = /* glsl */ `
in vec3 spot; in vec2 turn; in vec3 colour;
uniform vec3 uEye; uniform float uPixel;
out vec3 vAt; out vec3 vColour;
void main() {
  float far = distance(uEye, vec3(spot.x, 0.0, spot.y));
  vec2 at = spot.xy + turn * spot.z * max(5.0, far * uPixel * 0.7);
  vAt = vec3(at.x, 26.0, at.y); vColour = colour;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
}`;
export const railFragment = /* glsl */ `
${out_}
in vec3 vAt; in vec3 vColour;
${AIR}
void main() { pc_colour = finish(haze(focus(mix(vec3(dot(vColour, vec3(0.3, 0.6, 0.1))), vColour, 0.6) * mix(0.34, 0.36, uNight), vAt), vAt)); }`;

export const skyVertex = /* glsl */ `
out vec3 vWay; uniform mat4 uUnproject; uniform vec3 uEye;
void main() {
  vec4 far = uUnproject * vec4(position.xy, 1.0, 1.0);
  vWay = far.xyz / far.w - uEye;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`;
export const skyFragment = /* glsl */ `
${out_}
in vec3 vWay;
${AIR}
void main() { pc_colour = finish(sky(normalize(vWay))); }`;
