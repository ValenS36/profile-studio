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
  return `rgba(182, 162, 255, ${alpha})`;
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
  accentColor = '#b6a2ff',
  contained = false,
}: IntroOverlayProps) {
  const [phase, setPhase] = useState<Phase>('welcome');

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const exitingRef = useRef(false);
  const triggeredRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const onEnterRef = useRef(onEnter);
  const onRevealStartRef = useRef(onRevealStart);
  onEnterRef.current = onEnter;
  onRevealStartRef.current = onRevealStart;

  // Transition "Welcome" (center) -> "Welcome" shifts up + "Click to continue" emerges after 1.0s
  useEffect(() => {
    const readyTimer = window.setTimeout(() => {
      setPhase((prev) => (prev === 'welcome' ? 'ready' : prev));
    }, 1000);

    return () => {
      window.clearTimeout(readyTimer);
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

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

  // Canvas 2D Neon Grid & Traveling Circuit Light Beams (single RAF loop, zero per-frame React state)
  useEffect(() => {
    const container = rootRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = container.clientWidth || window.innerWidth;
    let height = container.clientHeight || window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let gridSize = contained || width < 640 ? 32 : 44;
    let offsetX = (width * 0.5) % gridSize;
    let offsetY = (height * 0.5) % gridSize;

    const syncMetrics = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(1, rect.width || window.innerWidth);
      height = Math.max(1, rect.height || window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      gridSize = contained || width < 640 ? 32 : 44;
      offsetX = (width * 0.5) % gridSize;
      offsetY = (height * 0.5) % gridSize;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };

    syncMetrics();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncMetrics) : null;
    ro?.observe(container);
    window.addEventListener('resize', syncMetrics);

    const pickCols = () => Math.max(2, Math.floor((width - offsetX) / gridSize));
    const pickRows = () => Math.max(2, Math.floor((height - offsetY) / gridSize));

    const createBeam = (prewarm: boolean): GridBeam => {
      const cols = pickCols();
      const rows = pickRows();
      const dir = Math.floor(Math.random() * 4) as 0 | 1 | 2 | 3;
      const lenScale = contained ? 0.7 : 1;
      const maxLen = (95 + Math.random() * 100) * lenScale;
      const speed = 125 + Math.random() * 110;
      const tone = Math.random() < 0.8 ? accentColor : '#e4deff';
      const alpha = 0.65 + Math.random() * 0.35;

      let x = offsetX;
      let y = offsetY;

      if (prewarm) {
        const c = Math.floor(Math.random() * cols);
        const r = Math.floor(Math.random() * rows);
        x = offsetX + c * gridSize;
        y = offsetY + r * gridSize;
        const tailLen = maxLen * 0.65;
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
        // Enter from left edge moving right
        x = offsetX - gridSize;
        y = offsetY + Math.floor(Math.random() * rows) * gridSize;
      } else if (dir === 2) {
        // Enter from right edge moving left
        x = offsetX + (cols + 1) * gridSize;
        y = offsetY + Math.floor(Math.random() * rows) * gridSize;
      } else if (dir === 1) {
        // Enter from top edge moving down
        x = offsetX + Math.floor(Math.random() * cols) * gridSize;
        y = offsetY - gridSize;
      } else {
        // Enter from bottom edge moving up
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

    const beamCount = contained || width < 640 ? 8 : 14;
    const beams: GridBeam[] = Array.from({ length: beamCount }, (_, i) =>
      createBeam(i < Math.ceil(beamCount / 2))
    );
    const flares: JunctionFlare[] = [];

    let lastTime = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // 1. Symmetrical Orthogonal Background Grid + Subtle Junction Dots
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = offsetX; x <= width; x += gridSize) {
        const px = Math.floor(x) + 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, height);
      }
      for (let y = offsetY; y <= height; y += gridSize) {
        const py = Math.floor(y) + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(width, py);
      }
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.085)';
      for (let x = offsetX; x <= width; x += gridSize) {
        const px = Math.floor(x) + 0.5;
        for (let y = offsetY; y <= height; y += gridSize) {
          const py = Math.floor(y) + 0.5;
          ctx.fillRect(px - 0.6, py - 0.6, 1.2, 1.2);
        }
      }

      // 2. Update & Draw Traveling Neon Light Beams Along Grid Lines
      ctx.globalCompositeOperation = 'lighter';
      const speedMult = exitingRef.current ? 1.85 : 1;

      for (let bIdx = 0; bIdx < beams.length; bIdx++) {
        const beam = beams[bIdx];
        let step = beam.speed * speedMult * dt;

        while (step > 0) {
          if (step >= beam.distToNode) {
            beam.x += DIR_X[beam.dir] * beam.distToNode;
            beam.y += DIR_Y[beam.dir] * beam.distToNode;

            // Snap cleanly to grid intersection
            beam.x = offsetX + Math.round((beam.x - offsetX) / gridSize) * gridSize;
            beam.y = offsetY + Math.round((beam.y - offsetY) / gridSize) * gridSize;

            beam.points[beam.points.length - 1] = { x: beam.x, y: beam.y };
            step -= beam.distToNode;
            beam.distToNode = gridSize;

            // Occasional 90-degree circuit turn inside visible viewport
            const inBounds =
              beam.x > gridSize &&
              beam.x < width - gridSize &&
              beam.y > gridSize &&
              beam.y < height - gridSize;

            if (inBounds && Math.random() < 0.24) {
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

        const buildStrokePath = () => {
          ctx.beginPath();
          ctx.moveTo(beam.points[0].x, beam.points[0].y);
          for (let i = 1; i < beam.points.length; i++) {
            ctx.lineTo(beam.points[i].x, beam.points[i].y);
          }
        };

        const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        grad.addColorStop(0.35, hexToRgba(beam.tone, 0.32 * beam.alpha));
        grad.addColorStop(0.85, hexToRgba(beam.tone, 0.95 * beam.alpha));
        grad.addColorStop(1, `rgba(255, 255, 255, ${beam.alpha})`);

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Pass 1: Soft outer neon tube glow
        buildStrokePath();
        ctx.strokeStyle = grad;
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = 5.5;
        ctx.stroke();

        // Pass 2: Mid neon halo
        buildStrokePath();
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2.8;
        ctx.stroke();

        // Pass 3: Razor-sharp bright neon core
        buildStrokePath();
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1.3;
        ctx.stroke();

        // Leading head radial spark + crisp white dot
        const headGlow = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 9);
        headGlow.addColorStop(0, `rgba(255, 255, 255, ${0.95 * beam.alpha})`);
        headGlow.addColorStop(0.45, hexToRgba(beam.tone, 0.45 * beam.alpha));
        headGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = headGlow;
        ctx.beginPath();
        ctx.arc(head.x, head.y, 9, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 255, 255, ${beam.alpha})`;
        ctx.beginPath();
        ctx.arc(head.x, head.y, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Intersection Turn Spark Flares
      for (let i = flares.length - 1; i >= 0; i--) {
        const f = flares[i];
        f.life -= dt / 0.45;
        if (f.life <= 0) {
          flares.splice(i, 1);
          continue;
        }
        const radius = 3 + (1 - f.life) * 11;
        const flareGrad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, radius);
        flareGrad.addColorStop(0, hexToRgba(f.tone, f.life * 0.55));
        flareGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = flareGrad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalCompositeOperation = 'source-over';
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', syncMetrics);
    };
  }, [accentColor, contained]);

  const wipeClipIdle = 'polygon(-20% 0%, 120% 0%, 120% 100%, 0% 100%)';
  const wipeClipExit = 'polygon(100% 0%, 120% 0%, 120% 100%, 120% 100%)';

  return (
    <MotionConfig reducedMotion="never">
      <div
        ref={rootRef}
        className={`intro-overlay intro-v3-root${contained ? ' intro-contained' : ''}${
          phase === 'exiting' ? ' is-exiting' : ''
        }`}
        style={{ '--intro-accent': accentColor } as CSSProperties}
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
        {/* Layer A: Trailing Accent Diagonal Broadcast Wipe */}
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

        {/* Layer B: Dark Obsidian Curtain + Orthogonal Neon Grid Beams + Edge Vignette */}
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

        {/* Layer C: Ultra-Minimal Center Typography ("Welcome" -> shifts up -> "Click to continue") */}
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
            Welcome
          </motion.h2>

          <motion.div
            className="v3-emerge-seam"
            initial={{ scaleX: 0, opacity: 0 }}
            animate={phase === 'ready' ? { scaleX: 1, opacity: 0.7 } : { scaleX: 0, opacity: 0 }}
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
