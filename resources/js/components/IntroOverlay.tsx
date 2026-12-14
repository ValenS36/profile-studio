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

type Phase = 'loading' | 'ready' | 'exiting';
type CanvasPhase = 'converge' | 'orbit' | 'burst';

interface OrbitalParticle {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  orbitRx: number;
  orbitRy: number;
  tilt: number;
  angle: number;
  angularSpeed: number;
  size: number;
  alpha: number;
  color: string;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!isNaN(r)) return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  } else if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!isNaN(r)) return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(182, 162, 255, ${alpha})`;
}

export default function IntroOverlay({
  onEnter,
  onRevealStart,
  accentColor = '#b6a2ff',
  name = 'Your name',
  tagline = 'MY LITTLE CORNER OF THE INTERNET',
  songTitle = 'Soundtrack',
  hasAudio = false,
  contained = false,
}: IntroOverlayProps) {
  const [phase, setPhase] = useState<Phase>('loading');

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canvasPhaseRef = useRef<CanvasPhase>('converge');
  const pointerRef = useRef<{ x: number; y: number; nx: number; ny: number; active: boolean }>({
    x: 0,
    y: 0,
    nx: 0,
    ny: 0,
    active: false,
  });

  const triggeredRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const onEnterRef = useRef(onEnter);
  const onRevealStartRef = useRef(onRevealStart);
  onEnterRef.current = onEnter;
  onRevealStartRef.current = onRevealStart;

  // Transition from convergence -> interactive orbit & ready gate at 1.3s
  useEffect(() => {
    const readyTimer = window.setTimeout(() => {
      if (canvasPhaseRef.current === 'converge') {
        canvasPhaseRef.current = 'orbit';
      }
      setPhase((prev) => (prev === 'loading' ? 'ready' : prev));
    }, 1300);

    return () => {
      window.clearTimeout(readyTimer);
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // Single delta-time Canvas 2D engine with 3 seamless physics phases
  useEffect(() => {
    const container = rootRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = container.clientWidth || window.innerWidth;
    let height = container.clientHeight || window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(1, rect.width || window.innerWidth);
      height = Math.max(1, rect.height || window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };

    resize();

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(resize)
        : null;
    ro?.observe(container);
    window.addEventListener('resize', resize);

    const count = contained || width < 640 ? 48 : 92;
    const baseScale = Math.min(width, height);
    const particles: OrbitalParticle[] = [];

    for (let i = 0; i < count; i++) {
      // Spawn scattered near borders for dramatic convergence
      const spawnAngle = Math.random() * Math.PI * 2;
      const spawnDist = Math.max(width, height) * (0.45 + Math.random() * 0.28);
      const sx = width * 0.5 + Math.cos(spawnAngle) * spawnDist;
      const sy = height * 0.5 + Math.sin(spawnAngle) * spawnDist;

      const shell = 0.24 + Math.random() * 0.24;
      const rx = baseScale * shell * (1.1 + Math.random() * 0.55);
      const ry = baseScale * shell * (0.48 + Math.random() * 0.45);
      const rRoll = Math.random();
      const color = rRoll < 0.55 ? accentColor : rRoll < 0.85 ? '#e6c25a' : '#f5f2ff';

      particles.push({
        x: sx,
        y: sy,
        prevX: sx,
        prevY: sy,
        vx: 0,
        vy: 0,
        orbitRx: rx,
        orbitRy: ry,
        tilt: (Math.random() - 0.5) * 0.9,
        angle: Math.random() * Math.PI * 2,
        angularSpeed: (0.28 + Math.random() * 0.52) * (i % 2 === 0 ? 1 : -1),
        size: 1.3 + Math.random() * 2.2,
        alpha: 0.45 + Math.random() * 0.55,
        color,
      });
    }

    let prevBurst = false;
    let lastTime = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const cPhase = canvasPhaseRef.current;
      const cx = width * 0.5 + pointerRef.current.nx * 14;
      const cy = height * 0.5 + pointerRef.current.ny * 10;

      // Apply one-time radial dispersion impulse on burst entry
      if (cPhase === 'burst' && !prevBurst) {
        prevBurst = true;
        for (const p of particles) {
          const dx = p.x - cx;
          const dy = p.y - cy;
          const dist = Math.max(12, Math.hypot(dx, dy));
          const ux = dx / dist;
          const uy = dy / dist;
          const speed = 280 + dist * 1.9 + Math.random() * 240;
          // Outward radial + subtle swirl tangent
          p.vx = ux * speed - uy * 95;
          p.vy = uy * speed + ux * 95;
        }
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';

      for (const p of particles) {
        p.prevX = p.x;
        p.prevY = p.y;

        if (cPhase === 'burst') {
          const drag = Math.pow(0.945, dt * 60);
          p.vx *= drag;
          p.vy *= drag;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.alpha = Math.max(0, p.alpha - dt * 1.15);
        } else {
          p.angle += p.angularSpeed * dt;
          const ox = Math.cos(p.angle) * p.orbitRx;
          const oy = Math.sin(p.angle) * p.orbitRy;
          const cosT = Math.cos(p.tilt + pointerRef.current.nx * 0.18);
          const sinT = Math.sin(p.tilt + pointerRef.current.nx * 0.18);
          let targetX = cx + ox * cosT - oy * sinT;
          let targetY = cy + ox * sinT + oy * cosT;

          // Subtle gravitational wake near pointer
          if (pointerRef.current.active) {
            const pdx = pointerRef.current.x - p.x;
            const pdy = pointerRef.current.y - p.y;
            const pDist = Math.hypot(pdx, pdy);
            if (pDist < 180 && pDist > 1) {
              const pull = (1 - pDist / 180) * 28;
              targetX += (pdx / pDist) * pull;
              targetY += (pdy / pDist) * pull;
            }
          }

          const stiffness = cPhase === 'converge' ? 5.2 : 8.5;
          const damping = Math.pow(0.84, dt * 60);
          p.vx = (p.vx + (targetX - p.x) * stiffness * dt) * damping;
          p.vy = (p.vy + (targetY - p.y) * stiffness * dt) * damping;
          p.x += p.vx * (dt * 12);
          p.y += p.vy * (dt * 12);
        }

        if (p.alpha <= 0.01) continue;

        // Simulated Z-depth from vertical orbit offset
        const depthNorm = 0.65 + 0.35 * Math.sin(p.angle);
        const radius = p.size * (0.75 + depthNorm * 0.55);
        const drawAlpha = Math.min(1, p.alpha * (0.55 + depthNorm * 0.45));

        // Velocity spark streak line
        const streakX = p.x - p.vx * (cPhase === 'burst' ? 0.025 : 0.018);
        const streakY = p.y - p.vy * (cPhase === 'burst' ? 0.025 : 0.018);
        ctx.beginPath();
        ctx.moveTo(streakX, streakY);
        ctx.lineTo(p.x, p.y);
        ctx.strokeStyle = hexToRgba(p.color, drawAlpha * 0.55);
        ctx.lineWidth = Math.max(0.8, radius * 0.75);
        ctx.lineCap = 'round';
        ctx.stroke();

        // Soft luminous glow halo
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius * 2.5, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(p.color, drawAlpha * 0.18);
        ctx.fill();

        // Crisp core particle
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(p.color, drawAlpha);
        ctx.fill();
      }

      ctx.globalCompositeOperation = 'source-over';
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [accentColor, contained]);

  const triggerExit = useCallback(() => {
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    canvasPhaseRef.current = 'burst';
    setPhase('exiting');

    if (!contained) {
      try {
        window.dispatchEvent(new CustomEvent('profile-enter'));
      } catch {
        // Ignore dispatch failure
      }
    }

    const revealTimer = window.setTimeout(() => {
      onRevealStartRef.current?.();
    }, 150);

    const exitTimer = window.setTimeout(() => {
      onEnterRef.current();
    }, 1020);

    timersRef.current.push(revealTimer, exitTimer);
  }, [contained]);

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

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    pointerRef.current = {
      x,
      y,
      nx: x / rect.width - 0.5,
      ny: y / rect.height - 0.5,
      active: true,
    };
  };

  return (
    <MotionConfig reducedMotion="never">
      <div
        ref={rootRef}
        className={`intro-overlay intro-v4-root${contained ? ' intro-contained' : ''}${
          phase === 'exiting' ? ' is-exiting' : ''
        }`}
        style={{ '--intro-accent': accentColor } as CSSProperties}
        onClick={triggerExit}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => {
          pointerRef.current.active = false;
          pointerRef.current.nx = 0;
          pointerRef.current.ny = 0;
        }}
        onKeyDown={(e) => {
          if (contained && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) {
            e.preventDefault();
            triggerExit();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label="Tap anywhere to enter profile"
      >
        {/* Cosmic Velvet Radial Backdrop (dissolves smoothly on exit) */}
        <motion.div
          className="v4-cosmic-veil"
          initial={{ opacity: 1 }}
          animate={{ opacity: phase === 'exiting' ? 0 : 1 }}
          transition={{ duration: 0.92, ease: [0.16, 1, 0.3, 1] }}
          aria-hidden="true"
        />

        {/* Interactive Orbital Canvas 2D Particle Engine */}
        <canvas ref={canvasRef} className="v4-particle-canvas" aria-hidden="true" />

        {/* Discreet Top-Right Skip Control */}
        <motion.div
          className="v4-top-skip"
          initial={{ opacity: 0 }}
          animate={{ opacity: phase === 'exiting' ? 0 : 1 }}
          transition={{ duration: 0.45, delay: 0.3 }}
        >
          <button
            type="button"
            className="intro-skip-btn"
            onClick={(e) => {
              e.stopPropagation();
              triggerExit();
            }}
          >
            Skip [ESC]
          </button>
        </motion.div>

        {/* Center Typography & Atmospheric Gate */}
        <motion.div
          className="v4-center-content"
          animate={
            phase === 'exiting'
              ? { scale: 1.08, filter: 'blur(10px)', opacity: 0 }
              : { scale: 1, filter: 'blur(0px)', opacity: 1 }
          }
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        >
          <motion.span
            className="v4-star-emblem"
            initial={{ opacity: 0, scale: 0.6, rotate: -30 }}
            animate={{ opacity: 0.9, scale: 1, rotate: 0 }}
            transition={{ duration: 0.85, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            ✳
          </motion.span>

          <motion.span
            className="v4-tagline"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 0.72, y: 0 }}
            transition={{ duration: 0.75, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
          >
            {tagline?.trim() || 'MY LITTLE CORNER OF THE INTERNET'}
          </motion.span>

          <motion.h2
            className="v4-hero-name"
            initial={{
              letterSpacing: contained ? '0.26em' : '0.38em',
              filter: 'blur(12px)',
              opacity: 0,
            }}
            animate={{
              letterSpacing: '0.02em',
              filter: 'blur(0px)',
              opacity: 1,
            }}
            transition={{ duration: 1.15, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
          >
            {name}
          </motion.h2>

          <div className="v4-gate-slot">
            {phase === 'ready' ? (
              <motion.div
                className="v4-frosted-cue"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              >
                <span className="v4-ripple-icon" aria-hidden="true">
                  <i />
                </span>
                <span>Tap anywhere to enter</span>
                {hasAudio && (
                  <span className="v4-audio-sub">· ♪ {songTitle || 'Soundtrack'}</span>
                )}
              </motion.div>
            ) : (
              <motion.span
                className="v4-gathering-hint"
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.5 }}
                transition={{ duration: 0.4, delay: 0.35 }}
              >
                Entering space…
              </motion.span>
            )}
          </div>
        </motion.div>
      </div>
    </MotionConfig>
  );
}
