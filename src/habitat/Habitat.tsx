import { useEffect, useMemo, useRef, useSyncExternalStore, type CSSProperties } from 'react';
import { habitat, type Habitat as H } from './sky';
import { sfx } from '../bot/sound';
import './habitat.css';

/**
 * SAGE-E's habitat: a living backdrop behind every page. Sky follows the real time of
 * day, the moon shows (with its real phase) only when it is actually up, the landscape
 * follows the season, and the particle layer follows the weather.
 */

export const useHabitat = () => useSyncExternalStore(habitat.subscribe, habitat.get);

const MOON_NAMES = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
const moonName = (p: number) => MOON_NAMES[Math.round(p * 8) % 8];

/** Short human label for the top bar, e.g. "🌙 Night · Waxing gibbous". */
export function skyLabel(h: H) {
  const w = { rain: '🌧 Rain', storm: '⛈ Storm', snow: '🌨 Snow', fog: '🌫 Fog', cloudy: '☁️ Cloudy', clear: '' }[h.weather];
  const time = {
    night: '🌙 Night', dawn: '🌅 Dawn', morning: '🌤 Morning', noon: '☀️ Midday', afternoon: '🌇 Afternoon', dusk: '🌆 Dusk',
  }[h.phase];
  const parts = [time];
  if (h.moon && (h.phase === 'night' || h.phase === 'dusk')) parts.push(moonName(h.moon.phase));
  if (w) parts.push(w);
  if (h.temp !== null) parts.push(`${Math.round(h.temp)}°C`);
  return parts.join(' · ');
}

function MoonDisc({ phase }: { phase: number }) {
  // Lit part: outer semicircle + terminator ellipse (northern-hemisphere view).
  const r = 20, k = Math.cos(2 * Math.PI * phase);
  const waxing = phase < 0.5;
  const lit = `M0 ${-r} A${r} ${r} 0 0 1 0 ${r} A${Math.abs(k) * r} ${r} 0 0 ${k > 0 ? 0 : 1} 0 ${-r}Z`;
  return (
    <svg className="hb-moon-svg" viewBox="-22 -22 44 44">
      <circle r={r} className="moon-dark" />
      <path d={lit} className="moon-lit" transform={waxing ? undefined : 'scale(-1 1)'} />
      <circle cx="-6" cy="-5" r="3.2" className="moon-crater" />
      <circle cx="7" cy="6" r="2.2" className="moon-crater" />
      <circle cx="3" cy="-10" r="1.6" className="moon-crater" />
    </svg>
  );
}

/** Seeded positions so the landscape is the same on every visit. */
function seeded(n: number, seed: number) {
  const out: number[] = [];
  let s = seed;
  for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; out.push((s - 1) / 2147483646); }
  return out;
}

function Landscape() {
  const blades = useMemo(() => {
    const r = seeded(240, 11);
    return Array.from({ length: 80 }, (_, i) => {
      const x = (i / 80) * 1440 + r[i * 3] * 18;
      const h = 18 + r[i * 3 + 1] * 34;
      const lean = (r[i * 3 + 2] - 0.5) * 14;
      return { d: `M${x} 320 Q${x + lean * 0.4} ${320 - h * 0.6} ${x + lean} ${320 - h} Q${x + lean * 0.3 + 3} ${320 - h * 0.5} ${x + 5} 320Z`, g: i % 3 };
    });
  }, []);
  const flowers = useMemo(() => seeded(36, 5).reduce<{ x: number; y: number }[]>((a, v, i) => (i % 2 ? a : [...a, { x: v * 1440, y: 296 + seeded(36, 9)[i] * 18 }]), []), []);
  const trees = [
    { x: 90, s: 1.1 }, { x: 250, s: 0.75 }, { x: 1180, s: 1.2 }, { x: 1330, s: 0.85 }, { x: 980, s: 0.6 }, { x: 470, s: 0.55 },
  ];
  return (
    <svg className="hb-land" viewBox="0 0 1440 320" preserveAspectRatio="xMidYMax slice">
      <path className="hill-far" d="M0 190 C140 120 260 150 380 128 C520 100 640 160 760 140 C900 116 1020 70 1160 112 C1280 146 1360 120 1440 132 L1440 320 L0 320Z" />
      <path className="snowcap" d="M1080 86 C1110 74 1140 76 1160 112 C1140 100 1120 104 1100 98 C1090 96 1084 92 1080 86Z M500 104 C520 100 540 104 556 116 C536 112 520 116 500 104Z" />
      <path className="hill-mid" d="M0 236 C120 206 240 220 360 200 C500 178 600 214 740 206 C880 198 980 168 1120 186 C1260 204 1360 196 1440 200 L1440 320 L0 320Z" />
      {trees.map((t, n) => (
        <g key={n} className="tree" transform={`translate(${t.x} ${232 - n * 2}) scale(${t.s})`} style={{ '--d': `${n * 0.7}s` } as CSSProperties}>
          <path className="trunk" d="M-5 60 L-3 0 L3 0 L5 60Z M-2 20 L-16 2 M2 14 L14 -2" />
          <g className="canopy">
            <circle cx="0" cy="-14" r="26" className="leaf-a" />
            <circle cx="-18" cy="0" r="18" className="leaf-b" />
            <circle cx="18" cy="-2" r="19" className="leaf-c" />
            <circle cx="4" cy="-34" r="16" className="leaf-b" />
          </g>
          <path className="tree-snow" d="M-24 -26 Q0 -52 24 -26 Q0 -36 -24 -26Z" />
        </g>
      ))}
      {/* scrap the plants are reclaiming: a tipped barrel, a panel, a wheel */}
      <g className="scrap">
        <rect x="610" y="262" width="46" height="34" rx="5" transform="rotate(-14 633 279)" />
        <path d="M820 300 L856 252 L900 262 L870 304Z" />
        <circle cx="300" cy="292" r="16" className="scrap-wheel" />
      </g>
      <path className="ground" d="M0 280 C200 266 380 286 560 278 C760 268 940 290 1120 280 C1260 272 1360 280 1440 276 L1440 320 L0 320Z" />
      {[0, 1, 2].map((g) => (
        <g key={g} className={`grass grass-${g}`}>
          {blades.filter((b) => b.g === g).map((b, i) => <path key={i} d={b.d} />)}
        </g>
      ))}
      <g className="flowers">{flowers.map((f, i) => <circle key={i} cx={f.x} cy={f.y} r="3" />)}</g>
    </svg>
  );
}

interface P { x: number; y: number; vx: number; vy: number; s: number; r: number; vr: number; c: string; ph: number }

export default function Habitat({ reducedMotion }: { reducedMotion: boolean }) {
  const h = useHabitat();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);

  // Ambient nature sounds follow the scene (only heard when sound is on).
  useEffect(() => {
    sfx.ambient({
      wind: h.wind, rain: h.weather === 'storm' ? 1 : h.wet ? 0.6 : 0,
      birds: !h.wet && (h.phase === 'morning' || h.phase === 'dawn' || h.phase === 'noon' || h.phase === 'afternoon'),
      crickets: h.phase === 'night' && !h.wet && h.season !== 'winter',
    });
  }, [h.wind, h.wet, h.weather, h.phase, h.season]);

  // ---- particles ----
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;
    let W = 0, Hh = 0;
    const resize = () => { W = cv.width = window.innerWidth; Hh = cv.height = window.innerHeight; };
    resize();
    window.addEventListener('resize', resize);

    const area = Math.min(1.4, (window.innerWidth * window.innerHeight) / (1440 * 900));
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const night = h.phase === 'night';
    const kinds: { kind: string; n: number }[] = [];
    if (h.weather === 'rain') kinds.push({ kind: 'rain', n: 170 });
    if (h.weather === 'storm') kinds.push({ kind: 'rain', n: 320 });
    if (h.weather === 'snow') kinds.push({ kind: 'snow', n: 150 });
    if (h.season === 'autumn') kinds.push({ kind: 'leaf', n: h.wet ? 12 : 28 });
    if (h.season === 'spring' && !h.wet) kinds.push({ kind: 'petal', n: 20 });
    if ((h.season === 'monsoon' || h.season === 'summer') && h.wind > 0.8 && !night) kinds.push({ kind: 'leaf-green', n: 8 });
    if (night && !h.wet && h.season !== 'winter' && h.weather !== 'snow') kinds.push({ kind: 'firefly', n: 24 });
    if (!night && !h.wet && h.weather !== 'snow') kinds.push({ kind: 'mote', n: 22 });
    const stars = night && (h.weather === 'clear' || h.weather === 'cloudy')
      ? Array.from({ length: 150 }, () => ({ x: Math.random(), y: Math.random() * 0.62, s: rnd(0.4, 1.5), ph: rnd(0, 6) }))
      : [];

    const LEAF = ['#c0612b', '#e0a03a', '#a8402a', '#d9832f', '#8f4a22'];
    const spawn = (kind: string, anywhere: boolean): P & { kind: string } => {
      const p = { kind, x: rnd(-0.1, 1.1) * W, y: anywhere ? rnd(0, Hh) : -20, vx: 0, vy: 0, s: 1, r: rnd(0, 6), vr: rnd(-2, 2), c: '#fff', ph: rnd(0, 6) };
      switch (kind) {
        case 'rain': p.vy = rnd(850, 1250); p.s = rnd(12, 22); p.c = `rgba(190,210,235,${rnd(0.25, 0.55)})`; break;
        case 'snow': p.vy = rnd(28, 70); p.s = rnd(1.2, 3.4); break;
        case 'leaf': p.vy = rnd(28, 60); p.s = rnd(5, 9); p.c = LEAF[Math.floor(Math.random() * LEAF.length)]; break;
        case 'leaf-green': p.vy = rnd(30, 60); p.s = rnd(4, 7); p.c = Math.random() < 0.5 ? '#5f8f3a' : '#7aa64a'; break;
        case 'petal': p.vy = rnd(20, 40); p.s = rnd(3, 5); p.c = Math.random() < 0.5 ? '#f2c6d8' : '#fbe3ec'; break;
        case 'firefly': p.y = rnd(0.45, 0.95) * Hh; p.x = rnd(0, 1) * W; p.s = rnd(1.4, 2.4); p.vx = rnd(-12, 12); p.vy = rnd(-8, 8); break;
        case 'mote': p.y = rnd(0, 1) * Hh; p.s = rnd(0.8, 1.8); p.vx = rnd(4, 14); p.vy = rnd(-4, 4); break;
      }
      return p;
    };
    const parts: (P & { kind: string })[] = [];
    kinds.forEach(({ kind, n }) => { for (let i = 0; i < Math.round(n * area); i++) parts.push(spawn(kind, true)); });

    let raf = 0, last = performance.now(), nextBolt = performance.now() + rnd(4000, 9000);
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const gust = h.wind * (0.75 + 0.25 * Math.sin(t * 0.37) + 0.18 * Math.sin(t * 1.3));
      g.clearRect(0, 0, W, Hh);

      for (const s of stars) {
        g.globalAlpha = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 1.7 + s.ph));
        g.fillStyle = '#f4f1e6';
        g.fillRect(s.x * W, s.y * Hh, s.s, s.s);
      }
      g.globalAlpha = 1;

      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        switch (p.kind) {
          case 'rain': {
            const vx = gust * 160;
            p.x += vx * dt; p.y += p.vy * dt;
            g.strokeStyle = p.c; g.lineWidth = 1.1;
            g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - (vx / p.vy) * p.s, p.y - p.s); g.stroke();
            break;
          }
          case 'snow':
            p.x += (Math.sin(t + p.ph) * 14 + gust * 30) * dt; p.y += p.vy * dt;
            g.fillStyle = 'rgba(245,248,255,.85)';
            g.beginPath(); g.arc(p.x, p.y, p.s, 0, 7); g.fill();
            break;
          case 'leaf': case 'leaf-green': case 'petal': {
            p.x += (Math.sin(t * 1.3 + p.ph) * 30 + gust * 55) * dt;
            p.y += (p.vy + Math.sin(t * 2 + p.ph) * 12) * dt;
            p.r += p.vr * dt;
            g.save(); g.translate(p.x, p.y); g.rotate(p.r);
            g.scale(1, Math.cos(t * 3 + p.ph) * 0.8 + 0.2); // tumbling flutter
            g.fillStyle = p.c;
            g.beginPath(); g.ellipse(0, 0, p.s, p.s * 0.5, 0, 0, 7); g.fill();
            if (p.kind !== 'petal') { g.strokeStyle = 'rgba(60,30,10,.5)'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(-p.s, 0); g.lineTo(p.s, 0); g.stroke(); }
            g.restore();
            break;
          }
          case 'firefly': {
            p.vx += rnd(-20, 20) * dt; p.vy += rnd(-20, 20) * dt;
            p.vx = Math.max(-18, Math.min(18, p.vx)); p.vy = Math.max(-12, Math.min(12, p.vy));
            p.x += p.vx * dt; p.y += p.vy * dt;
            if (p.y < Hh * 0.4) p.vy += 10 * dt;
            const a = Math.max(0, Math.sin(t * 1.6 + p.ph));
            const grd = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.s * 6);
            grd.addColorStop(0, `rgba(222,255,140,${0.9 * a})`); grd.addColorStop(1, 'rgba(222,255,140,0)');
            g.fillStyle = grd;
            g.beginPath(); g.arc(p.x, p.y, p.s * 6, 0, 7); g.fill();
            break;
          }
          case 'mote':
            p.x += (p.vx + gust * 18) * dt; p.y += (p.vy + Math.sin(t + p.ph) * 4) * dt;
            g.fillStyle = `rgba(255,240,200,${0.18 + 0.15 * Math.sin(t * 2 + p.ph)})`;
            g.beginPath(); g.arc(p.x, p.y, p.s, 0, 7); g.fill();
            break;
        }
        if (p.y > Hh + 20 || p.x > W + 40 || p.x < -60 || (p.kind === 'firefly' && p.y < 0)) parts[i] = spawn(p.kind, p.kind === 'firefly' || p.kind === 'mote');
      }

      // lightning
      if (h.weather === 'storm' && now > nextBolt && flashRef.current) {
        nextBolt = now + rnd(6000, 14000);
        const el = flashRef.current;
        el.classList.remove('is-on'); void el.offsetWidth; el.classList.add('is-on');
        window.setTimeout(() => sfx.thunder(), rnd(300, 1400));
      }
      if (!reducedMotion) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, [h.season, h.weather, h.phase, h.wind, h.wet, reducedMotion]);

  const sunTop = Math.max(6, Math.min(86, 82 - (h.sun.alt / 70) * 72));
  const moonTop = h.moon ? Math.max(6, Math.min(80, 78 - (h.moon.alt / 70) * 70)) : 0;
  const cls = [
    'habitat', `ph-${h.phase}`, `se-${h.season}`, `we-${h.weather}`,
    h.hot && 'is-hot', h.cold && 'is-cold', reducedMotion && 'is-still',
  ].filter(Boolean).join(' ');

  return (
    <div className={cls} style={{ '--wind': h.wind.toFixed(2) } as CSSProperties} aria-hidden="true">
      <div className="hb-sky" />
      {h.sun.alt > -6 && (
        <div className="hb-sun" style={{ left: `${h.sun.x * 100}%`, top: `${sunTop}%` }} />
      )}
      {h.moon && (
        <div className="hb-moon" style={{ left: `${h.moon.x * 100}%`, top: `${moonTop}%`, opacity: h.phase === 'night' ? 1 : h.phase === 'dusk' || h.phase === 'dawn' ? 0.75 : 0.35 }}>
          <MoonDisc phase={h.moon.phase} />
        </div>
      )}
      <div className="hb-clouds">{Array.from({ length: 7 }, (_, i) => <i key={i} />)}</div>
      <div className="hb-fog" />
      <Landscape />
      <canvas ref={canvasRef} className="hb-fx" />
      <div className="hb-haze" />
      <div ref={flashRef} className="hb-flash" />
      <div className="hb-scrim" />
    </div>
  );
}
