"use client";

import { useEffect, useRef } from "react";
import { roll as rollBall, type Quat } from "./basketball";
import { makeLight } from "./ribbonLight";

/** The logo's loop as a band of light, with a ball that never stops running it. Words can pass between its two halves. */
const TAU = Math.PI * 2;

type P = { x: number; y: number; z: number };

function loop(t: number): P {
  const d = 1 + Math.sin(t) ** 2;
  // The logo's right loop is the bigger one.
  const side = Math.cos(t) > 0 ? 1.1 : 0.94;
  return { x: (1.5 * Math.cos(t) * side) / d, y: (1.62 * Math.sin(t) * Math.cos(t) * side) / d, z: 0.5 * Math.sin(t) };
}

/** progress flies the page through the right loop. Calm is one quiet canvas behind the words. */
export function Ribbon({ progress, calm = false }: { progress?: { current: number }; calm?: boolean }) {
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvases = [back.current, front.current].filter((one): one is HTMLCanvasElement => Boolean(one));
    const lights = canvases.map((canvas, i) => makeLight(canvas, calm ? [0, 1] : [i as 0 | 1]));
    if (lights.some((light) => !light)) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0, height = 0, frame = 0, seen = true, hidden = false, ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    let before: { x: number; y: number } | null = null, turned: Quat = rollBall(rollBall([0, 0, 0, 1], 0.55, 0), 0, -0.45);
    let last = 0, slow = 0, counted = 0;
    const start = performance.now();

    const size = () => {
      width = canvases[0].offsetWidth;
      height = canvases[0].offsetHeight;
      canvases.forEach((canvas) => {
        canvas.width = Math.max(1, Math.round(width * ratio));
        canvas.height = Math.max(1, Math.round(height * ratio));
      });
    };

    const draw = (now: number) => {
      if (!width || !height) return;
      const time = still ? 6 : (now - start) / 1000;
      const p = progress?.current ?? 0;
      // Hidden behind the film: nothing to draw.
      if (p >= 0.92) { if (!hidden) lights.forEach((light) => light!.clear()); hidden = true; return; }
      hidden = false;
      const tall = height > width;
      const scale = (tall ? width * 0.4 : Math.min(width * 0.29, height * 0.5)) * (1 + p * p * 5.4);
      const yaw = (calm ? 0.16 : 0.34) * Math.sin(time * 0.35) + p * 0.3, pitch = 0.2 * Math.cos(time * 0.27) - 0.1, roll = tall ? -0.95 : -0.1;
      const [cy, sy, cx, sx, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
      const eye = 1.02 * Math.min(1, p * 1.7);
      const see = (q: P) => {
        const x0 = q.x - eye, x1 = x0 * cy + q.z * sy, z1 = -x0 * sy + q.z * cy, y2 = q.y * cx - z1 * sx, z2 = q.y * sx + z1 * cx;
        const depth = 3.4 / Math.max(0.25, 3.4 - z2);
        return { x: width / 2 + (x1 * cr - y2 * sr) * scale * depth, y: height / 2 - (x1 * sr + y2 * cr) * scale * depth, depth };
      };
      const drawn = 1 - (1 - (still ? 1 : Math.min(1, time / 2.1))) ** 3;
      const t = drawn < 1 ? drawn * TAU - Math.PI * 0.5 : (time - 2.1) * 0.9 + TAU - Math.PI * 0.5;
      const c = loop(t), ball = see({ ...c, z: c.z + 0.02 }), r = (calm ? 0.13 : 0.155) * scale * ball.depth;
      // It rolls the way it runs; half the true speed, so the eye can follow the channels.
      if (before && !still) turned = rollBall(turned, Math.max(-0.5, Math.min(0.5, ((ball.x - before.x) / r) * 0.5)), Math.max(-0.5, Math.min(0.5, ((before.y - ball.y) / r) * 0.5)));
      before = { x: ball.x, y: ball.y };
      const left = see({ x: -1.45, y: 0, z: 0 }), right = see({ x: 1.6, y: 0, z: 0 });
      lights.forEach((light) => light!.draw({
        width, height, pixel: 1 / ratio, time, scale, lines: width < 700 ? 30 : 46, drawn, fade: Math.max(0, 1 - Math.max(0, p - 0.55) / 0.35),
        turn: [cy, sy, cx, sx], tilt: [cr, sr], eye, ends: [left.x, left.y, right.x, right.y], ball: [ball.x, ball.y, r], spin: turned, ballPart: c.z > 0 ? 1 : 0,
      }));
    };

    const tick = (now: number) => {
      if (seen) {
        draw(now);
        // A slow machine gets fewer pixels instead of a jumpy page.
        if (last && now - last < 200) { slow += now - last; counted += 1; }
        if (counted === 60) { if (slow / counted > 24 && ratio > 0.75) { ratio = Math.max(0.75, ratio * 0.7); size(); } slow = counted = 0; }
        last = now;
      } else last = 0;
      frame = still ? 0 : requestAnimationFrame(tick);
    };
    size();
    frame = requestAnimationFrame(tick);
    const resize = new ResizeObserver(() => { size(); draw(performance.now()); });
    resize.observe(canvases[0]);
    const watch = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; });
    watch.observe(canvases[0]);
    return () => { cancelAnimationFrame(frame); resize.disconnect(); watch.disconnect(); lights.forEach((light) => light!.stop()); };
  }, [progress, calm]);

  return (
    <>
      <canvas ref={back} aria-hidden="true" className="ih-ribbon ih-ribbon-back" />
      {calm ? null : <canvas ref={front} aria-hidden="true" className="ih-ribbon ih-ribbon-front" />}
    </>
  );
}
