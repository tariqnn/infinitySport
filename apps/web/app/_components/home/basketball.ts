/** A real basketball: leather grain, black channels and light from above. Part of a WebGL 2 fragment shader. */
export type Quat = [number, number, number, number];

export const BALL_LIGHT = `
vec3 turn(vec4 r, vec3 v) { return v + 2.0 * cross(r.xyz, cross(r.xyz, v) + r.w * v); }

// How far a point is from the nearest channel: two great circles and a curve round each side.
float channel(vec3 n) {
  float side = (abs(n.x) - (0.60 + 0.20 * n.y * n.y)) * 0.86;
  return min(min(abs(n.x), abs(n.y)), abs(side));
}
float height(vec3 n) { return smoothstep(0.012, 0.040, channel(n)); }

// p is the place on the disc, px one pixel of the screen, q turns from the screen to the ball.
vec3 leather(vec2 p, float px, vec4 q) {
  vec3 n = vec3(p, sqrt(max(0.0, 1.0 - dot(p, p))));
  vec3 m = turn(q, n);

  // Channels sink into the leather; pebbles stand out of it.
  float e = 0.012, h = height(m);
  vec3 dip = vec3(height(normalize(m + vec3(e, 0.0, 0.0))), height(normalize(m + vec3(0.0, e, 0.0))), height(normalize(m + vec3(0.0, 0.0, e)))) - h;
  float fine = smoothstep(0.024, 0.008, px) * h;
  vec3 w = m * 74.0;
  vec3 pebble = vec3(cos(w.x) * sin(w.y) * sin(w.z), sin(w.x) * cos(w.y) * sin(w.z), sin(w.x) * sin(w.y) * cos(w.z));
  vec3 bump = pebble * 0.20 * fine - dip * 0.55;
  vec3 nn = normalize(n + turn(vec4(-q.xyz, q.w), bump));

  float grain = sin(w.x) * sin(w.y) * sin(w.z);
  float worn = sin(m.x * 5.0 + 1.0) * sin(m.y * 4.0) * sin(m.z * 6.0 + 2.0);
  vec3 hide = vec3(0.70, 0.235, 0.055) * (1.0 + 0.10 * grain * fine + 0.07 * worn);
  vec3 base = mix(vec3(0.012, 0.010, 0.010), hide, smoothstep(0.011, 0.011 + max(0.010, 1.6 * px / max(n.z, 0.3)), channel(m)));

  vec3 key = normalize(vec3(-0.48, 0.72, 0.62));
  float light = max(dot(nn, key), 0.0);
  float wrap = max(dot(n, key) * 0.5 + 0.5, 0.0);
  float shine = pow(max(dot(nn, normalize(key + vec3(0.0, 0.0, 1.0))), 0.0), 26.0) * 0.16 * (0.3 + 0.7 * h);
  float edge = pow(1.0 - n.z, 3.0);
  vec3 col = base * (0.07 + 0.22 * wrap * wrap + 1.05 * light) + vec3(1.0, 0.90, 0.78) * shine;
  // The blue hall around it, caught on the dark side.
  col += vec3(0.10, 0.26, 0.75) * edge * max(dot(n, normalize(vec3(0.8, -0.5, 0.0))), 0.0) * 0.75;
  return sqrt(clamp(col, 0.0, 1.0));
}`;

/** Rolls the ball the way it travels on the screen. dx and dy are in ball radii, y pointing up. */
export function roll([x, y, z, w]: Quat, dx: number, dy: number): Quat {
  const angle = Math.hypot(dx, dy);
  if (angle < 1e-5) return [x, y, z, w];
  const s = Math.sin(angle / 2) / angle, [ax, ay, aw] = [-dy * s, dx * s, Math.cos(angle / 2)];
  const q: Quat = [aw * x + ax * w + ay * z, aw * y + ay * w - ax * z, aw * z + ax * y - ay * x, aw * w - ax * x - ay * y];
  const l = Math.hypot(...q);
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}
