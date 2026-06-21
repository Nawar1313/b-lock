import { useEffect, useRef, useState } from 'react';

/**
 * Canvas-rendered flat charts — paper & ink edition. Register-green data
 * on warm-gray comparison series, dashed ink gridlines, mono figures.
 * No depth, no glow, no gradients: the data is the decoration.
 *
 * Export names keep their legacy "3D" suffix so call sites don't churn.
 * All accept a `data` array and self-size to their container width.
 */

const INK        = '#20261c';
const INK_SOFT   = '#4a5142';
const INK_FADE   = '#636a58';
const GRID       = 'rgba(32, 38, 28, 0.09)';
const GREEN      = '#e9a13b';  /* the data series wears the saffron */
const PAPER_DIM  = '#e0d6ba';  /* previous period — sand */

const FONT_NUM = '"JetBrains Mono", monospace';
const FONT_AR  = '"IBM Plex Sans Arabic", sans-serif';

interface BarData { day: string; val: number; prev: number; }

export function BarChart3D({ data, height = 160 }: { data: BarData[]; height?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const W = canvas.offsetWidth;
    const H = height;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.scale(dpr, dpr);

    const n = data.length;
    const slot = W / n;
    const barW = Math.min(26, slot * 0.42);
    const maxVal = Math.max(...data.map((d) => Math.max(d.val, d.prev)), 1);
    const maxH = H * 0.64;
    const baseY = H - 26;

    function draw(prog: number) {
      if (!ctx) return;
      ctx.clearRect(0, 0, W, H);
      // dashed gridlines
      for (let i = 0; i <= 4; i++) {
        const y = baseY - (i / 4) * maxH;
        ctx.strokeStyle = GRID;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      data.forEach((d, i) => {
        const cx = slot * i + slot / 2;
        const bh = (d.val / maxVal) * maxH * prog;
        const prevH = (d.prev / maxVal) * maxH * prog;

        // previous period — flat warm gray, beside the current bar
        ctx.fillStyle = PAPER_DIM;
        ctx.beginPath();
        ctx.roundRect(cx - barW + 1, baseY - prevH, barW - 2, prevH, [3, 3, 0, 0]);
        ctx.fill();

        // current period — flat register green
        ctx.fillStyle = GREEN;
        ctx.beginPath();
        ctx.roundRect(cx + 1, baseY - bh, barW - 2, bh, [3, 3, 0, 0]);
        ctx.fill();

        // value label once grown
        if (prog >= 0.95 && d.val > 0) {
          ctx.fillStyle = INK_SOFT;
          ctx.font = `bold 9px ${FONT_NUM}`;
          ctx.textAlign = 'center';
          ctx.fillText(`${(d.val / 1000).toFixed(1)}k`, cx + barW / 2, baseY - bh - 5);
        }

        // x-axis label
        ctx.fillStyle = INK_FADE;
        ctx.font = `10px ${FONT_AR}`;
        ctx.textAlign = 'center';
        ctx.fillText(d.day.slice(0, 3), cx, H - 8);
      });
      // baseline
      ctx.strokeStyle = 'rgba(29, 32, 29, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, baseY + 0.5);
      ctx.lineTo(W, baseY + 0.5);
      ctx.stroke();
    }

    let raf = 0;
    const start = performance.now();
    const tick = (ts: number) => {
      const p = Math.min((ts - start) / 700, 1);
      draw(1 - Math.pow(1 - p, 3));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [data, height]);

  return <canvas ref={canvasRef} style={{ width: '100%', height, display: 'block' }} />;
}

interface DonutData { label: string; val: number; color: string; }

export function DonutChart3D({
  data,
  size = 160,
  centerValue,
  centerLabel,
}: {
  data: DonutData[];
  size?: number;
  centerValue?: string | number;
  centerLabel?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hov, setHov] = useState(-1);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const cx = size / 2;
    const cy = size / 2;
    const R = size * 0.40;
    const r = size * 0.27;
    const total = data.reduce((s, d) => s + d.val, 0) || 1;
    const angles: { start: number; end: number; d: DonutData }[] = [];
    let st = -Math.PI / 2;
    data.forEach((d) => {
      const sp = (2 * Math.PI * d.val) / total;
      angles.push({ start: st, end: st + sp, d });
      st += sp;
    });

    function drawArc(a: { start: number; end: number; d: DonutData }, prog: number, isH = false) {
      if (!ctx) return;
      const endA = a.start + (a.end - a.start) * prog;
      const outer = isH ? R + 3 : R;
      ctx.fillStyle = a.d.color;
      ctx.beginPath();
      ctx.arc(cx, cy, outer, a.start, endA);
      ctx.arc(cx, cy, r, endA, a.start, true);
      ctx.closePath();
      ctx.fill();
      // white seam between segments — classic flat donut
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    const start = performance.now();
    let raf = 0;
    const animate = (ts: number) => {
      if (!ctx) return;
      const p = Math.min((ts - start) / 600, 1);
      const ease = 1 - Math.pow(1 - p, 3);
      ctx.clearRect(0, 0, size, size);
      angles.forEach((a, i) => drawArc(a, ease, i === hov));
      if (centerValue !== undefined) {
        ctx.fillStyle = INK;
        ctx.font = `bold 17px ${FONT_NUM}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(centerValue), cx, cy - 2);
      }
      if (centerLabel) {
        ctx.fillStyle = INK_FADE;
        ctx.font = `10px ${FONT_AR}`;
        ctx.textAlign = 'center';
        ctx.fillText(centerLabel, cx, cy + 13);
      }
      if (p < 1) raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf);
  }, [data, size, hov, centerValue, centerLabel]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size, cursor: 'pointer' }}
      onMouseMove={(e) => {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return;
        const x = e.clientX - rect.left - size / 2;
        const y = e.clientY - rect.top - size / 2;
        const dist = Math.sqrt(x * x + y * y);
        const angle = Math.atan2(y, x);
        if (dist > size * 0.27 * 0.9 && dist < size * 0.40 * 1.1) {
          const total = data.reduce((s, d) => s + d.val, 0) || 1;
          let st = -Math.PI / 2;
          let found = -1;
          data.forEach((d, i) => {
            const sp = (2 * Math.PI * d.val) / total;
            if (angle >= st && angle < st + sp) found = i;
            st += sp;
          });
          setHov(found);
        } else {
          setHov(-1);
        }
      }}
      onMouseLeave={() => setHov(-1)}
    />
  );
}

interface LineData { m: string; v: number; }

export function LineChart3D({ data, height = 160 }: { data: LineData[]; height?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const W = canvas.offsetWidth;
    const H = height;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.scale(dpr, dpr);

    const n = data.length;
    if (n < 2) return;
    const maxV = Math.max(...data.map((d) => d.v), 1);
    const pL = 24;
    const pR = 10;
    const pT = 14;
    const pB = 22;
    const cW = W - pL - pR;
    const cH = H - pT - pB;
    const pts = data.map((d, i) => ({ x: pL + (i / (n - 1)) * cW, y: pT + cH - (d.v / maxV) * cH }));

    const start = performance.now();
    let raf = 0;
    const draw = (prog: number) => {
      if (!ctx) return;
      ctx.clearRect(0, 0, W, H);
      // gridlines
      for (let i = 0; i <= 3; i++) {
        const y = pT + (i / 3) * cH;
        ctx.strokeStyle = GRID;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.moveTo(pL, y);
        ctx.lineTo(W - pR, y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      const maxX = pL + prog * cW;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, maxX, H);
      ctx.clip();

      // faint area under the line
      ctx.fillStyle = 'rgba(233, 161, 59, 0.12)';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, H - pB);
      pts.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(pts[pts.length - 1].x, H - pB);
      ctx.closePath();
      ctx.fill();

      // the line — one flat green stroke
      ctx.strokeStyle = GREEN;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      // dots + month labels
      pts.forEach((p, i) => {
        if (p.x <= maxX) {
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = GREEN;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          if (prog >= 0.9) {
            ctx.fillStyle = INK_FADE;
            ctx.font = `9px ${FONT_NUM}`;
            ctx.textAlign = 'center';
            ctx.fillText(data[i].m, p.x, H - pB + 12);
          }
        }
      });
      ctx.restore();
    };

    const dur = 800;
    const tick = (ts: number) => {
      const p = Math.min((ts - start) / dur, 1);
      draw(1 - Math.pow(1 - p, 2.5));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [data, height]);

  return <canvas ref={canvasRef} style={{ width: '100%', height, display: 'block' }} />;
}

/** Slim flat progress bar with a target tick. */
export function Bar3D({
  pct,
  color,
  value,
  target,
}: {
  pct: number;
  color: string;
  value: number;
  target: number;
}) {
  const [go, setGo] = useState(false);
  useEffect(() => { const t = setTimeout(() => setGo(true), 200); return () => clearTimeout(t); }, []);
  return (
    <div style={{ position: 'relative', height: 8, background: 'var(--bg-1)', borderRadius: 4, marginBottom: 2 }}>
      <div
        style={{
          position: 'absolute',
          top: 0,
          insetInlineStart: 0,
          height: '100%',
          width: go ? `${pct * 100}%` : '0%',
          background: color,
          borderRadius: 4,
          transition: 'width 0.7s ease-out 0.15s',
        }}
      />
      {/* target tick */}
      <div
        style={{
          position: 'absolute',
          top: -3,
          insetInlineStart: `${Math.min(value / target, 1) * 100}%`,
          width: 2,
          height: 14,
          background: 'rgba(29, 32, 29, 0.40)',
          borderRadius: 1,
          transform: 'translateX(-50%)',
        }}
      />
    </div>
  );
}
