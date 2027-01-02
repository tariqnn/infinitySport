"use client";

import { useEffect, useRef } from "react";
import { makeBasketball, roll as rollBall, type Quat } from "./basketball";

/** The logo's loop as a band of light, in front of and behind the words, with a ball that never stops running it. */
const TAU = Math.PI * 2;
const COLORS = ["#2430ff", "#2f6bff", "#5fb0ee", "#4dd4c4", "#60d066"];

type P = { x: number; y: number; z: number };

function loop(t: number): P {
  const d = 1 + Math.sin(t) ** 2;
  // The logo's right loop is the bigger one.
  const side = Math.cos(t) > 0 ? 1.1 : 0.94;
  return { x: (1.5 * Math.cos(t) * side) / d, y: (1.62 * Math.sin(t) * Math.cos(t) * side) / d, z: 0.5 * Math.sin(t) };
}

export function Ribbon({ progress, className = "", calm = false }: { progress: { current: number }; className?: string; calm?: boolean }) {
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvases = [back.current!, front.current!];
    const pens = canvases.map((canvas) => canvas.getContext("2d")!);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0, height = 0, frame = 0, seen = true;
    // Fewer lines on a phone keep it smooth and easy on the battery.
    let LINES = 46, STEPS = 150;
    const start = performance.now();
    const basketball = makeBasketball();
    let turned: Quat = rollBall(rollBall([0, 0, 0, 1], 0.55, 0), 0, -0.45);
    let before: { x: number; y: number } | null = null;

    const size = () => {
      const box = canvases[0].getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = canvases[0].offsetWidth || box.width;
      height = canvases[0].offsetHeight || box.height;
      [LINES, STEPS] = width < 700 ? [26, 110] : [46, 150];
      canvases.forEach((canvas, i) => {
        canvas.width = width * ratio;
        canvas.height = height * ratio;
        pens[i].setTransform(ratio, 0, 0, ratio, 0, 0);
      });
    };

    const draw = (now: number) => {
      const time = still ? 6 : (now - start) / 1000;
      const p = progress.current;
      const tall = height > width;
      const scale = (tall ? width * 0.4 : Math.min(width * 0.29, height * 0.5)) * (1 + p * p * 5.4);
      // Scrolling flies through the right loop.
      const yaw = (calm ? 0.16 : 0.34) * Math.sin(time * 0.35) + p * 0.3;
      const pitch = 0.2 * Math.cos(time * 0.27) - 0.1;
      const roll = tall ? -0.95 : -0.1;
      const [cy, sy, cx, sx, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
      const eye = { x: 1.02 * Math.min(1, p * 1.7), y: 0 };
      const see = (q: P) => {
        const x0 = q.x - eye.x, y0 = q.y - eye.y;
        const x1 = x0 * cy + q.z * sy, z1 = -x0 * sy + q.z * cy;
        const y2 = y0 * cx - z1 * sx, z2 = y0 * sx + z1 * cx;
        const depth = 3.4 / (3.4 - z2);
        const x3 = x1 * cr - y2 * sr, y3 = x1 * sr + y2 * cr;
        return { x: width / 2 + x3 * scale * depth, y: height / 2 - y3 * scale * depth, z: z2, depth };
      };
      // Hidden behind the film: nothing to draw.
      if (p >= 0.92) { pens.forEach((pen) => pen.clearRect(0, 0, width, height)); return; }
      const grown = still ? 1 : Math.min(1, time / 2.1);
      const drawn = 1 - (1 - grown) ** 3;

      pens.forEach((pen) => pen.clearRect(0, 0, width, height));
      const left = see({ x: -1.45, y: 0, z: 0 }), right = see({ x: 1.6, y: 0, z: 0 });
      const paints = pens.map((pen) => {
        const g = pen.createLinearGradient(left.x, left.y, right.x, right.y);
        COLORS.forEach((color, i) => g.addColorStop(i / (COLORS.length - 1), color));
        return g;
      });
      const fade = Math.max(0, 1 - Math.max(0, p - 0.55) / 0.35);

      for (let line = 0; line < LINES; line++) {
        const u = (line / (LINES - 1)) * 2 - 1;
        const edge = Math.abs(u) > 0.94;
        pens.forEach((pen, i) => {
          pen.beginPath();
          pen.strokeStyle = paints[i];
          pen.lineWidth = edge ? 2.4 : 1.15;
          pen.globalAlpha = fade * (edge ? 0.95 : 0.34 + 0.3 * Math.sin(line * 0.7 + time * 1.4) ** 2);
        });
        let last = -1;
        for (let s = 0; s <= STEPS * drawn; s++) {
          const t = (s / STEPS) * TAU - Math.PI * 0.5;
          const c = loop(t), n = loop(t + 0.01);
          const dx = n.x - c.x, dy = n.y - c.y, l = Math.hypot(dx, dy) || 1;
          const twist = t + time * 0.45 + 0.35 * Math.sin(t * 3 + time);
          const w = u * (0.17 + 0.05 * Math.sin(t * 2 + time * 0.8));
          const at = see({ x: c.x + (-dy / l) * w * Math.cos(twist), y: c.y + (dx / l) * w * Math.cos(twist), z: c.z + w * Math.sin(twist) });
          const side = c.z > 0 ? 1 : 0;
          if (side !== last && last >= 0) pens[last].lineTo(at.x, at.y);
          if (side !== last) pens[side].moveTo(at.x, at.y); else pens[side].lineTo(at.x, at.y);
          last = side;
        }
        pens.forEach((pen) => pen.stroke());
      }

      // The ball, with seams that really turn.
      const t = drawn < 1 ? drawn * TAU - Math.PI * 0.5 : (time - 2.1) * 0.9 + TAU - Math.PI * 0.5;
      const c = loop(t), ball = see({ ...c, z: c.z + 0.02 });
      const r = (calm ? 0.13 : 0.155) * scale * ball.depth;
      // It rolls the way it runs; half the true speed, so the eye can follow the channels.
      if (before && !still) turned = rollBall(turned, Math.max(-0.5, Math.min(0.5, ((ball.x - before.x) / r) * 0.5)), Math.max(-0.5, Math.min(0.5, ((before.y - ball.y) / r) * 0.5)));
      before = { x: ball.x, y: ball.y };
      const pen = pens[c.z > 0 ? 1 : 0];
      pen.globalAlpha = fade;
      const glow = pen.createRadialGradient(ball.x, ball.y, r * 0.8, ball.x, ball.y, r * 1.45);
      glow.addColorStop(0, "rgba(3,7,45,.4)");
      glow.addColorStop(1, "rgba(3,7,45,0)");
      pen.fillStyle = glow;
      pen.beginPath(); pen.arc(ball.x, ball.y, r * 1.45, 0, TAU); pen.fill();
      const picture = fade > 0 ? basketball(turned, r * 2 * Math.min(window.devicePixelRatio || 1, 1.5)) : null;
      if (picture) pen.drawImage(picture, ball.x - r, ball.y - r, r * 2, r * 2);
      else {
        const skin = pen.createRadialGradient(ball.x - r * 0.35, ball.y - r * 0.4, r * 0.1, ball.x, ball.y, r);
        skin.addColorStop(0, "#f6a15c"); skin.addColorStop(0.5, "#d9692a"); skin.addColorStop(1, "#6b2608");
        pen.fillStyle = skin;
        pen.beginPath(); pen.arc(ball.x, ball.y, r, 0, TAU); pen.fill();
      }
      pens.forEach((each) => { each.globalAlpha = 1; });
    };

    const tick = (now: number) => { if (seen) draw(now); frame = still ? 0 : requestAnimationFrame(tick); };
    size();
    frame = requestAnimationFrame(tick);
    const resize = new ResizeObserver(() => { size(); if (still) draw(0); });
    resize.observe(canvases[0]);
    const watch = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; });
    watch.observe(canvases[0]);
    return () => { cancelAnimationFrame(frame); resize.disconnect(); watch.disconnect(); basketball.stop(); };
  }, [progress, calm]);

  return (
    <>
      <canvas ref={back} aria-hidden="true" className={`ih-ribbon ih-ribbon-back ${className}`} />
      <canvas ref={front} aria-hidden="true" className={`ih-ribbon ih-ribbon-front ${className}`} />
    </>
  );
}
