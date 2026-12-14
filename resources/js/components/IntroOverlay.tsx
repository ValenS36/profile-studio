import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { motion, MotionConfig } from 'motion/react';

export interface IntroOverlayProps {
  onEnter: () => void;
  onRevealStart?: () => void;
  accentColor?: string;
  backgroundColor?: string;
  name?: string;
  tagline?: string;
  songTitle?: string;
  hasAudio?: boolean;
  avatar?: string | null;
  contained?: boolean;
}

type Phase = 'welcome' | 'ready' | 'exiting';
type Point = { x: number; y: number };

interface AmbientPool {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
}

interface GridBeam {
  x: number;
  y: number;
  dir: 0 | 1 | 2 | 3; // 0: right, 1: down, 2: left, 3: up
  speed: number;
  maxLen: number;
  distToNode: number;
  points: Point[];
  alpha: number;
  tone: string;
}

interface JunctionFlare {
  x: number;
  y: number;
  life: number;
  tone: string;
}

const DIR_X = [1, 0, -1, 0] as const;
const DIR_Y = [0, 1, 0, -1] as const;

const GREETINGS = [
  'Welcome',
  'Selamat Datang',
  'Bienvenue',
  'Bienvenido',
  'Willkommen',
  'Benvenuto',
  'ようこそ',
  '환영합니다',
] as const;

function pickPurpleTone(): string {
  const roll = Math.random();
  if (roll < 0.45) return '#9333ea'; // Rich violet-purple
  if (roll < 0.8) return '#a855f7'; // Soft luminous purple
  return '#7c3aed'; // Deep royal violet
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  } else if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return `rgba(168, 85, 247, ${alpha})`;
}

function trimPolyline(points: Point[], maxLen: number): void {
  if (points.length < 2) return;

  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    total += Math.abs(points[i + 1].x - points[i].x) + Math.abs(points[i + 1].y - points[i].y);
  }

  let excess = total - maxLen;
  while (excess > 0 && points.length >= 2) {
    const p0 = points[0];
    const p1 = points[1];
    const segLen = Math.abs(p1.x - p0.x) + Math.abs(p1.y - p0.y);
    if (segLen <= excess) {
      points.shift();
      excess -= segLen;
    } else {
      const ratio = excess / segLen;
      p0.x += (p1.x - p0.x) * ratio;
      p0.y += (p1.y - p0.y) * ratio;
      excess = 0;
    }
  }
}

export default function IntroOverlay({
  onEnter,
  onRevealStart,
  contained = false,
}: IntroOverlayProps) {
  const [phase, setPhase] = useState<Phase>('welcome');
  const [greetingIdx, setGreetingIdx] = useState(0);
  const [typedText, setTypedText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [isPausedCaret, setIsPausedCaret] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const exitingRef = useRef(false);
  const triggeredRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const onEnterRef = useRef(onEnter);
  const onRevealStartRef = useRef(onRevealStart);
  onEnterRef.current = onEnter;
  onRevealStartRef.current = onRevealStart;

  // Transition "Welcome" (center) -> shifts up + "Click to continue" emerges after 1.0s
  useEffect(() => {
    const readyTimer = window.setTimeout(() => {
      setPhase((prev) => (prev === 'welcome' ? 'ready' : prev));
    }, 1000);

    return () => {
      window.clearTimeout(readyTimer);
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // Multilingual typewriter loop: "Welcome" -> pause -> backspace -> "Selamat Datang" -> ...
  useEffect(() => {
    if (phase === 'exiting') return;

    const currentWord = GREETINGS[greetingIdx];
    let delay = 78;
    let timer = 0;

    if (!isDeleting) {
      if (typedText.length < currentWord.length) {
        setIsPausedCaret(false);
        delay = typedText.length === 0 ? 80 : 78;
        timer = window.setTimeout(() => {
          setTypedText(currentWord.slice(0, typedText.length + 1));
        }, delay);
      } else {
        setIsPausedCaret(true);
        timer = window.setTimeout(() => {
          setIsDeleting(true);
        }, 2200);
      }
    } else {
      if (typedText.length > 0) {
        setIsPausedCaret(false);
        timer = window.setTimeout(() => {
          setTypedText(currentWord.slice(0, typedText.length - 1));
        }, 42);
      } else {
        setIsPausedCaret(true);
        timer = window.setTimeout(() => {
          setIsDeleting(false);
          setGreetingIdx((i) => (i + 1) % GREETINGS.length);
        }, 320);
      }
    }

    return () => window.clearTimeout(timer);
  }, [phase, greetingIdx, typedText, isDeleting]);

  const triggerExit = useCallback(() => {
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    exitingRef.current = true;
    setPhase('exiting');

    if (!contained) {
      try {
        window.dispatchEvent(new CustomEvent('profile-enter'));
      } catch {
        // Ignore dispatch errors in restricted environments
      }
    }

    const revealTimer = window.setTimeout(() => {
      onRevealStartRef.current?.();
    }, 140);

    const exitTimer = window.setTimeout(() => {
      onEnterRef.current();
    }, 880);

    timersRef.current.push(revealTimer, exitTimer);
  }, [contained]);

  // Global Enter / Space / Escape support when fullscreen
  useEffect(() => {
    if (contained) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        triggerExit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [contained, triggerExit]);

  // Canvas 2D Backlit Matte Wall + Hidden Mild Purple Light Pipeline
  useEffect(() => {
    const container = rootRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const wallCanvas = document.createElement('canvas');
    const wallCtx = wallCanvas.getContext('2d');
    if (!wallCtx) return;

    let width = container.clientWidth || window.innerWidth;
    let height = container.clientHeight || window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let gridSize = contained || width < 640 ? 34 : 48;
    let seamWidth = contained || width < 640 ? 1.4 : 1.8;
    let offsetX = (width * 0.5) % gridSize;
    let offsetY = (height * 0.5) % gridSize;

    const rebuildWallMask = () => {
      wallCanvas.width = canvas.width;
      wallCanvas.height = canvas.height;
      wallCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      wallCtx.clearRect(0, 0, width, height);

      for (let x = offsetX - gridSize; x <= width + gridSize; x += gridSize) {
        for (let y = offsetY - gridSize; y <= height + gridSize; y += gridSize) {
          const tx = Math.round(x + seamWidth * 0.5);
          const ty = Math.round(y + seamWidth * 0.5);
          const tw = Math.max(1, Math.round(gridSize - seamWidth));
          const th = Math.max(1, Math.round(gridSize - seamWidth));

          wallCtx.fillStyle = '#07070c';
          wallCtx.fillRect(tx, ty, tw, th);

          // Ultra-subtle recessed architectural panel bevel
          wallCtx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
          wallCtx.lineWidth = 1;
          wallCtx.strokeRect(tx + 0.5, ty + 0.5, Math.max(0, tw - 1), Math.max(0, th - 1));
        }
      }
    };

    const syncMetrics = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(1, rect.width || window.innerWidth);
      height = Math.max(1, rect.height || window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      gridSize = contained || width < 640 ? 34 : 48;
      seamWidth = contained || width < 640 ? 1.4 : 1.8;
      offsetX = (width * 0.5) % gridSize;
      offsetY = (height * 0.5) % gridSize;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      rebuildWallMask();
    };

    syncMetrics();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncMetrics) : null;
    ro?.observe(container);
    window.addEventListener('resize', syncMetrics);

    const pickCols = () => Math.max(2, Math.floor((width - offsetX) / gridSize));
    const pickRows = () => Math.max(2, Math.floor((height - offsetY) / gridSize));

    // Slow drifting ambient purple backlight pools behind the wall
    const poolCount = contained || width < 640 ? 2 : 3;
    const pools: AmbientPool[] = Array.from({ length: poolCount }, (_, i) => {
      const angle = (i / poolCount) * Math.PI * 2 + Math.random();
      const speed = 14 + Math.random() * 12;
      return {
        x: width * (0.2 + Math.random() * 0.6),
        y: height * (0.2 + Math.random() * 0.6),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: (contained ? 0.68 : 1) * (150 + Math.random() * 90),
        phase: Math.random() * Math.PI * 2,
      };
    });

    const createBeam = (prewarm: boolean): GridBeam => {
      const cols = pickCols();
      const rows = pickRows();
      const dir = Math.floor(Math.random() * 4) as 0 | 1 | 2 | 3;
      const lenScale = contained ? 0.7 : 1;
      const maxLen = (120 + Math.random() * 110) * lenScale;
      const speed = 78 + Math.random() * 67;
      const tone = pickPurpleTone();
      const alpha = 0.65 + Math.random() * 0.35;

      let x = offsetX;
      let y = offsetY;

      if (prewarm) {
        const c = Math.floor(Math.random() * cols);
        const r = Math.floor(Math.random() * rows);
        x = offsetX + c * gridSize;
        y = offsetY + r * gridSize;
        const tailLen = maxLen * 0.7;
        return {
          x,
          y,
          dir,
          speed,
          maxLen,
          distToNode: gridSize,
          points: [
            { x: x - DIR_X[dir] * tailLen, y: y - DIR_Y[dir] * tailLen },
            { x, y },
          ],
          alpha,
          tone,
        };
      }

      if (dir === 0) {
        x = offsetX - gridSize;
        y = offsetY + Math.floor(Math.random() * rows) * gridSize;
      } else if (dir === 2) {
        x = offsetX + (cols + 1) * gridSize;
        y = offsetY + Math.floor(Math.random() * rows) * gridSize;
      } else if (dir === 1) {
        x = offsetX + Math.floor(Math.random() * cols) * gridSize;
        y = offsetY - gridSize;
      } else {
        x = offsetX + Math.floor(Math.random() * cols) * gridSize;
        y = offsetY + (rows + 1) * gridSize;
      }

      return {
        x,
        y,
        dir,
        speed,
        maxLen,
        distToNode: gridSize,
        points: [
          { x, y },
          { x, y },
        ],
        alpha,
        tone,
      };
    };

    const beamCount = contained || width < 640 ? 6 : 10;
    const beams: GridBeam[] = Array.from({ length: beamCount }, (_, i) =>
      createBeam(i < Math.ceil(beamCount / 2))
    );
    const flares: JunctionFlare[] = [];

    let lastTime = performance.now();
    let rafId = 0;

    const buildBeamPath = (pts: Point[]) => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      // ─── PASS 1: Resting Dark Purple Seam Base ───
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#120e1e';
      ctx.fillRect(0, 0, width, height);

      // ─── PASS 2: Hidden Mild Purple Backlight Sources (Behind the Wall) ───
      ctx.globalCompositeOperation = 'lighter';

      // 2A. Slow drifting ambient purple pools behind panels
      for (const pool of pools) {
        pool.phase += dt * 0.9;
        pool.x += pool.vx * dt;
        pool.y += pool.vy * dt;

        if (pool.x < -pool.radius) pool.x = width + pool.radius;
        if (pool.x > width + pool.radius) pool.x = -pool.radius;
        if (pool.y < -pool.radius) pool.y = height + pool.radius;
        if (pool.y > height + pool.radius) pool.y = -pool.radius;

        const breathe = 0.85 + 0.15 * Math.sin(pool.phase);
        const poolGrad = ctx.createRadialGradient(
          pool.x,
          pool.y,
          0,
          pool.x,
          pool.y,
          pool.radius * breathe
        );
        poolGrad.addColorStop(0, 'rgba(124, 58, 237, 0.22)');
        poolGrad.addColorStop(0.5, 'rgba(147, 51, 234, 0.08)');
        poolGrad.addColorStop(1, 'rgba(147, 51, 234, 0)');
        ctx.fillStyle = poolGrad;
        ctx.beginPath();
        ctx.arc(pool.x, pool.y, pool.radius * breathe, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2B. Grid-guided purple light streams traveling behind seams
      const speedMult = exitingRef.current ? 1.6 : 1;

      for (let bIdx = 0; bIdx < beams.length; bIdx++) {
        const beam = beams[bIdx];
        let step = beam.speed * speedMult * dt;

        while (step > 0) {
          if (step >= beam.distToNode) {
            beam.x += DIR_X[beam.dir] * beam.distToNode;
            beam.y += DIR_Y[beam.dir] * beam.distToNode;

            beam.x = offsetX + Math.round((beam.x - offsetX) / gridSize) * gridSize;
            beam.y = offsetY + Math.round((beam.y - offsetY) / gridSize) * gridSize;

            beam.points[beam.points.length - 1] = { x: beam.x, y: beam.y };
            step -= beam.distToNode;
            beam.distToNode = gridSize;

            const inBounds =
              beam.x > gridSize &&
              beam.x < width - gridSize &&
              beam.y > gridSize &&
              beam.y < height - gridSize;

            if (inBounds && Math.random() < 0.26) {
              beam.dir = ((beam.dir + (Math.random() < 0.5 ? 1 : 3)) % 4) as 0 | 1 | 2 | 3;
              beam.points.push({ x: beam.x, y: beam.y });
              if (flares.length < 24) {
                flares.push({ x: beam.x, y: beam.y, life: 1, tone: beam.tone });
              }
            }
          } else {
            beam.x += DIR_X[beam.dir] * step;
            beam.y += DIR_Y[beam.dir] * step;
            beam.points[beam.points.length - 1] = { x: beam.x, y: beam.y };
            beam.distToNode -= step;
            step = 0;
          }
        }

        trimPolyline(beam.points, beam.maxLen);

        const pad = beam.maxLen + gridSize;
        if (
          beam.x < -pad ||
          beam.x > width + pad ||
          beam.y < -pad ||
          beam.y > height + pad
        ) {
          beams[bIdx] = createBeam(false);
          continue;
        }

        const tail = beam.points[0];
        const head = beam.points[beam.points.length - 1];
        if (!tail || !head) continue;

        const softGrad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
        softGrad.addColorStop(0, hexToRgba(beam.tone, 0));
        softGrad.addColorStop(0.35, hexToRgba(beam.tone, 0.35 * beam.alpha));
        softGrad.addColorStop(0.8, hexToRgba(beam.tone, 0.9 * beam.alpha));
        softGrad.addColorStop(1, hexToRgba(beam.tone, 0.55 * beam.alpha));

        const coreGrad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
        coreGrad.addColorStop(0, 'rgba(192, 132, 252, 0)');
        coreGrad.addColorStop(0.45, hexToRgba('#c084fc', 0.35 * beam.alpha));
        coreGrad.addColorStop(0.84, hexToRgba('#c084fc', 0.78 * beam.alpha));
        coreGrad.addColorStop(1, hexToRgba('#c084fc', 0.45 * beam.alpha));

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Wide behind-wall glow spills naturally into neighboring perpendicular seams
        buildBeamPath(beam.points);
        ctx.strokeStyle = softGrad;
        ctx.globalAlpha = 0.26;
        ctx.lineWidth = 28;
        ctx.stroke();

        // Mid behind-wall purple glow
        buildBeamPath(beam.points);
        ctx.strokeStyle = softGrad;
        ctx.globalAlpha = 0.48;
        ctx.lineWidth = 10;
        ctx.stroke();

        // Soft lavender seam-aligned core (mild peak, no harsh laser white dot)
        buildBeamPath(beam.points);
        ctx.strokeStyle = coreGrad;
        ctx.globalAlpha = 0.72;
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // 2C. Soft behind-wall corner glow where streams turn
      for (let i = flares.length - 1; i >= 0; i--) {
        const f = flares[i];
        f.life -= dt / 0.65;
        if (f.life <= 0) {
          flares.splice(i, 1);
          continue;
        }
        const radius = 14 + (1 - f.life) * 18;
        const flareGrad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, radius);
        flareGrad.addColorStop(0, hexToRgba(f.tone, f.life * 0.38));
        flareGrad.addColorStop(1, hexToRgba(f.tone, 0));
        ctx.globalAlpha = 1;
        ctx.fillStyle = flareGrad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // ─── PASS 3: Wall Occlusion Blit (Opaque Matte Panels Sit In Front of the Light!) ───
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(wallCanvas, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // ─── PASS 4: Ultra-Mild Wall-Surface Mist Spill Along Slit Edges ───
      ctx.globalCompositeOperation = 'screen';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const beam of beams) {
        const tail = beam.points[0];
        const head = beam.points[beam.points.length - 1];
        if (!tail || !head) continue;

        const mistGrad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
        mistGrad.addColorStop(0, 'rgba(168, 85, 247, 0)');
        mistGrad.addColorStop(0.55, hexToRgba('#a855f7', 0.75 * beam.alpha));
        mistGrad.addColorStop(0.88, hexToRgba('#c084fc', 0.9 * beam.alpha));
        mistGrad.addColorStop(1, 'rgba(168, 85, 247, 0)');

        buildBeamPath(beam.points);
        ctx.strokeStyle = mistGrad;
        ctx.globalAlpha = 0.085;
        ctx.lineWidth = 14;
        ctx.stroke();
      }

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', syncMetrics);
    };
  }, [contained]);

  const wipeClipIdle = 'polygon(-20% 0%, 120% 0%, 120% 100%, 0% 100%)';
  const wipeClipExit = 'polygon(100% 0%, 120% 0%, 120% 100%, 120% 100%)';

  return (
    <MotionConfig reducedMotion="never">
      <div
        ref={rootRef}
        className={`intro-overlay intro-v3-root${contained ? ' intro-contained' : ''}${
          phase === 'exiting' ? ' is-exiting' : ''
        }`}
        style={
          {
            '--v3-purple': '#a855f7',
            '--v3-purple-deep': '#7c3aed',
            '--v3-purple-soft': '#c084fc',
          } as CSSProperties
        }
        onClick={triggerExit}
        onKeyDown={(e) => {
          if (contained && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) {
            e.preventDefault();
            triggerExit();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label="Welcome — Click to continue"
      >
        {/* Layer A: Trailing Mild Purple Diagonal Broadcast Wipe */}
        <motion.div
          className="v3-wipe-accent"
          initial={{ clipPath: wipeClipIdle }}
          animate={{ clipPath: phase === 'exiting' ? wipeClipExit : wipeClipIdle }}
          transition={{
            duration: 0.72,
            delay: phase === 'exiting' ? 0.09 : 0,
            ease: [0.76, 0, 0.24, 1],
          }}
          aria-hidden="true"
        />

        {/* Layer B: Matte Dark Wall Curtain + Backlit Purple Seams + Soft Vignette */}
        <motion.div
          className="v3-curtain-main"
          initial={{ clipPath: wipeClipIdle }}
          animate={{ clipPath: phase === 'exiting' ? wipeClipExit : wipeClipIdle }}
          transition={{
            duration: 0.68,
            delay: 0,
            ease: [0.76, 0, 0.24, 1],
          }}
          aria-hidden="true"
        >
          <canvas ref={canvasRef} className="v3-grid-canvas" />
          <div className="v3-vignette" />
        </motion.div>

        {/* Layer C: Minimal Center Typography ("Welcome" -> shifts up -> "Click to continue") */}
        <motion.div
          className="v3-center-minimal"
          animate={
            phase === 'exiting'
              ? { opacity: 0, scale: 1.05, filter: 'blur(8px)' }
              : { opacity: 1, scale: 1, filter: 'blur(0px)' }
          }
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        >
          <motion.h2
            className="v3-welcome-title"
            initial={{ opacity: 0, y: 12, scale: 0.96, filter: 'blur(10px)' }}
            animate={{
              opacity: 1,
              y: phase === 'ready' || phase === 'exiting' ? (contained ? -10 : -14) : 0,
              scale: 1,
              filter: 'blur(0px)',
            }}
            transition={{
              opacity: { duration: 0.7, ease: [0.16, 1, 0.3, 1] },
              scale: { duration: 0.7, ease: [0.16, 1, 0.3, 1] },
              filter: { duration: 0.7, ease: [0.16, 1, 0.3, 1] },
              y: { duration: 0.72, ease: [0.16, 1, 0.3, 1] },
            }}
          >
            <span className="v3-welcome-text">{typedText}</span>
            <span
              className={`v3-type-caret${isPausedCaret ? ' is-blinking' : ''}`}
              aria-hidden="true"
            />
          </motion.h2>

          <motion.div
            className="v3-emerge-seam"
            initial={{ scaleX: 0, opacity: 0 }}
            animate={phase === 'ready' ? { scaleX: 1, opacity: 0.68 } : { scaleX: 0, opacity: 0 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            aria-hidden="true"
          />

          <div className="v3-continue-mask">
            <motion.p
              className="v3-continue-text"
              initial={{ y: '-125%', opacity: 0, filter: 'blur(4px)' }}
              animate={
                phase === 'ready'
                  ? { y: '0%', opacity: 1, filter: 'blur(0px)' }
                  : { y: '-125%', opacity: 0, filter: 'blur(4px)' }
              }
              transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
            >
              <span className="v3-continue-glow">Click to continue</span>
            </motion.p>
          </div>
        </motion.div>
      </div>
    </MotionConfig>
  );
}
