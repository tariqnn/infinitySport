/** The loop of light and the ball, drawn by the graphics chip so scrolling never waits for it. */
import type { Quat } from "./basketball";
import { BALL_LIGHT } from "./basketball";

export const STEPS = 150;

const LINES_VERTEX = `#version 300 es
precision highp float;
uniform vec2 size; uniform float time, scale, lines, pixel, calm;
uniform vec4 turn; uniform vec2 tilt; uniform float eye; uniform vec4 ends;
out float v_s, v_z, v_side, v_half, v_alpha, v_color;
const float TAU = 6.28318530718;
vec3 loop(float t) {
  float d = 1.0 + sin(t) * sin(t), side = cos(t) > 0.0 ? 1.1 : 0.94;
  return vec3(1.5 * cos(t) * side / d, 1.62 * sin(t) * cos(t) * side / d, 0.5 * sin(t));
}
vec2 see(vec3 q) {
  float x0 = q.x - eye, x1 = x0 * turn.x + q.z * turn.y, z1 = -x0 * turn.y + q.z * turn.x;
  float y2 = q.y * turn.z - z1 * turn.w, z2 = q.y * turn.w + z1 * turn.z, depth = 3.4 / max(0.25, 3.4 - z2);
  return vec2(size.x * 0.5 + (x1 * tilt.x - y2 * tilt.y) * scale * depth, size.y * 0.5 - (x1 * tilt.y + y2 * tilt.x) * scale * depth);
}
vec2 at(float t, float u) {
  vec3 c = loop(t); vec2 d = loop(t + 0.01).xy - c.xy; d /= max(length(d), 1e-5);
  float twist = t + time * 0.45 + 0.35 * sin(t * 3.0 + time), w = u * (0.17 + 0.05 * sin(t * 2.0 + time * 0.8));
  return see(c + vec3(-d.y * w * cos(twist), d.x * w * cos(twist), w * sin(twist)));
}
void main() {
  float s = float(gl_VertexID >> 1) / ${STEPS}.0, side = float(gl_VertexID & 1) * 2.0 - 1.0, line = float(gl_InstanceID);
  float t = s * TAU - TAU * 0.25, u = line / (lines - 1.0) * 2.0 - 1.0;
  bool edge = abs(u) > 0.94;
  v_half = edge ? 1.2 : 0.58;
  float wave = sin(line * 0.7 + time * 1.4);
  v_alpha = edge ? 0.95 : 0.34 + 0.3 * wave * wave;
  vec2 a = at(t, u), d = at(t + 0.02, u) - at(t - 0.02, u); d /= max(length(d), 1e-4);
  v_side = side * (v_half + pixel);
  vec2 p = a + vec2(-d.y, d.x) * v_side;
  vec2 along = ends.zw - ends.xy;
  v_color = dot(p - ends.xy, along) / max(dot(along, along), 1.0);
  v_s = s; v_z = loop(t).z;
  gl_Position = vec4(p.x / size.x * 2.0 - 1.0, 1.0 - p.y / size.y * 2.0, 0.0, 1.0);
}`;

const LINES_FRAGMENT = `#version 300 es
precision highp float;
uniform float drawn, fade, pixel; uniform int part;
in float v_s, v_z, v_side, v_half, v_alpha, v_color;
out vec4 o;
vec3 paint(float x) {
  x = clamp(x, 0.0, 1.0) * 4.0;
  vec3 a = vec3(0.141, 0.188, 1.0), b = vec3(0.184, 0.420, 1.0), c = vec3(0.373, 0.690, 0.933), d = vec3(0.302, 0.831, 0.769), e = vec3(0.376, 0.816, 0.400);
  return x < 1.0 ? mix(a, b, x) : x < 2.0 ? mix(b, c, x - 1.0) : x < 3.0 ? mix(c, d, x - 2.0) : mix(d, e, x - 3.0);
}
void main() {
  if (v_s > drawn || (part == 0) != (v_z <= 0.0)) discard;
  float a = clamp((v_half - abs(v_side)) / pixel + 0.5, 0.0, 1.0) * v_alpha * fade;
  o = vec4(paint(v_color) * a, a);
}`;

const BALL_VERTEX = `#version 300 es
precision highp float;
uniform vec2 size; uniform vec3 ball;
out vec2 v;
void main() {
  v = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * 1.46;
  vec2 p = ball.xy + vec2(v.x, -v.y) * ball.z;
  gl_Position = vec4(p.x / size.x * 2.0 - 1.0, 1.0 - p.y / size.y * 2.0, 0.0, 1.0);
}`;
const BALL_FRAGMENT = `#version 300 es
precision highp float;
uniform vec3 ball; uniform vec4 q; uniform float fade, pixel;
in vec2 v; out vec4 o;
${BALL_LIGHT}
void main() {
  float r = length(v), px = pixel / ball.z;
  float shade = 0.4 * (1.0 - smoothstep(0.8, 1.45, r));
  vec4 under = vec4(vec3(0.012, 0.027, 0.176) * shade, shade);
  vec4 top = vec4(0.0);
  if (r < 1.0) { float cover = 1.0 - smoothstep(1.0 - 2.0 * px, 1.0, r); top = vec4(leather(v, px, q) * cover, cover); }
  o = (top + under * (1.0 - top.a)) * fade;
}`;

export type Look = {
  width: number; height: number; pixel: number; time: number; scale: number; lines: number; drawn: number; fade: number;
  turn: [number, number, number, number]; tilt: [number, number]; eye: number; ends: [number, number, number, number];
  ball: [number, number, number]; spin: Quat; ballPart: 0 | 1;
};

/** One see-through canvas. parts says which halves of the loop it shows: 0 is behind, 1 in front. */
export function makeLight(canvas: HTMLCanvasElement, parts: (0 | 1)[]) {
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const build = (vertex: string, fragment: string) => {
    const program = gl.createProgram()!;
    for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.warn("ribbon", gl.getProgramInfoLog(program)); return null; }
    const places = new Map<string, WebGLUniformLocation | null>();
    return { program, at: (name: string) => { if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name)); return places.get(name)!; } };
  };
  const band = build(LINES_VERTEX, LINES_FRAGMENT), ball = build(BALL_VERTEX, BALL_FRAGMENT);
  if (!band || !ball) return null;
  gl.bindVertexArray(gl.createVertexArray());
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const clear = () => { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); };
  return {
    clear,
    draw(look: Look) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      clear();
      for (const part of parts) {
        gl.useProgram(band.program);
        gl.uniform2f(band.at("size"), look.width, look.height);
        for (const [name, value] of [["time", look.time], ["scale", look.scale], ["lines", look.lines], ["pixel", look.pixel], ["drawn", look.drawn], ["fade", look.fade], ["eye", look.eye]] as const) gl.uniform1f(band.at(name), value);
        gl.uniform4f(band.at("turn"), ...look.turn);
        gl.uniform2f(band.at("tilt"), ...look.tilt);
        gl.uniform4f(band.at("ends"), ...look.ends);
        gl.uniform1i(band.at("part"), part);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (STEPS + 1) * 2, look.lines);
        if (part !== look.ballPart) continue;
        gl.useProgram(ball.program);
        gl.uniform2f(ball.at("size"), look.width, look.height);
        gl.uniform3f(ball.at("ball"), ...look.ball);
        gl.uniform4f(ball.at("q"), -look.spin[0], -look.spin[1], -look.spin[2], look.spin[3]);
        gl.uniform1f(ball.at("fade"), look.fade);
        gl.uniform1f(ball.at("pixel"), look.pixel);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    },
    // Only once the page has really let go of the canvas.
    stop: () => { window.setTimeout(() => { if (!canvas.isConnected) gl.getExtension("WEBGL_lose_context")?.loseContext(); }, 0); },
  };
}
