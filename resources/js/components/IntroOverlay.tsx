import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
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

const TICK_ANGLES = Array.from({ length: 12 }, (_, idx) => idx * 30);

export default function IntroOverlay({
  onEnter,
  onRevealStart,
  accentColor = '#b6a2ff',
  name = 'Your name',
  tagline = 'OPTICAL APERTURE',
  songTitle = 'Soundtrack',
  hasAudio = false,
  contained = false,
}: IntroOverlayProps) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [portalOpen, setPortalOpen] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const [dims, setDims] = useState({ width: 1280, height: 800 });

  const rootRef = useRef<HTMLDivElement>(null);
  const maskId = `aperture-mask-${useId().replace(/:/g, '')}`;
  const triggeredRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const onEnterRef = useRef(onEnter);
  const onRevealStartRef = useRef(onRevealStart);
  onEnterRef.current = onEnter;
  onRevealStartRef.current = onRevealStart;

  // Measure container size accurately for responsive iris portal expansion
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    const updateDims = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setDims({ width: rect.width, height: rect.height });
      }
    };

    updateDims();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateDims);
      ro.observe(el);
      return () => ro.disconnect();
    }

    window.addEventListener('resize', updateDims);
    return () => window.removeEventListener('resize', updateDims);
  }, []);

  // Act I -> Act II sequence timers
  useEffect(() => {
    const portalTimer = window.setTimeout(() => {
      setPortalOpen(true);
    }, 450);
    const readyTimer = window.setTimeout(() => {
      setPhase((prev) => (prev === 'loading' ? 'ready' : prev));
    }, 1150);

    return () => {
      window.clearTimeout(portalTimer);
      window.clearTimeout(readyTimer);
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const triggerExit = useCallback(() => {
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    setPortalOpen(true);
    setPhase('exiting');

    if (!contained) {
      try {
        window.dispatchEvent(new CustomEvent('profile-enter'));
      } catch {
        // Ignore event dispatch errors
      }
    }

    const revealTimer = window.setTimeout(() => {
      onRevealStartRef.current?.();
    }, 140);

    const exitTimer = window.setTimeout(() => {
      onEnterRef.current();
    }, 980);

    timersRef.current.push(revealTimer, exitTimer);
  }, [contained]);

  // Global keyboard shortcut only when fullscreen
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
    if (phase === 'exiting') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setParallax({ x: nx * 18, y: ny * 18 });
  };

  // Compute responsive portal radii aligned with reticle scale
  const reticleSize = contained ? (dims.width < 380 ? 190 : 230) : dims.width < 640 ? 250 : 340;
  const portalIdleR = Math.round((66 / 340) * reticleSize);
  const maxRadius = Math.ceil(Math.hypot(dims.width, dims.height) * 0.64);
  const targetRadius =
    phase === 'exiting'
      ? maxRadius
      : portalOpen
      ? isHovered
        ? portalIdleR + 10
        : portalIdleR
      : 0;

  // 6 geometric iris chord lines tangent to inner portal (radius = 66 in 340x340 coordinate space)
  const irisLines = useMemo(() => {
    const cx = 170;
    const cy = 170;
    const tangentR = 66;
    const halfLen = 84;
    return Array.from({ length: 6 }, (_, i) => {
      const a = (i * Math.PI) / 3;
      const px = cx + tangentR * Math.cos(a);
      const py = cy + tangentR * Math.sin(a);
      const tx = -Math.sin(a);
      const ty = Math.cos(a);
      return {
        x1: px - tx * halfLen * 0.4,
        y1: py - ty * halfLen * 0.4,
        x2: px + tx * halfLen * 1.15,
        y2: py + ty * halfLen * 1.15,
      };
    });
  }, []);

  const monogram = (name || 'P').trim().slice(0, 1).toUpperCase() || '✳';

  return (
    <MotionConfig reducedMotion="never">
      <div
        ref={rootRef}
        className={`intro-overlay intro-v2-root${contained ? ' intro-contained' : ''}${
          phase === 'exiting' ? ' is-exiting' : ''
        }`}
        style={{ '--intro-accent': accentColor } as CSSProperties}
        onClick={triggerExit}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => {
          setIsHovered(false);
          setParallax({ x: 0, y: 0 });
        }}
        onPointerMove={handlePointerMove}
        onKeyDown={(e) => {
          if (contained && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) {
            e.preventDefault();
            triggerExit();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label="Open aperture portal to enter profile"
      >
        {/* Real SVG Optical Portal Mask: dark cinema veil with center peephole */}
        <svg className="v2-veil-svg" aria-hidden="true">
          <defs>
            <mask id={maskId}>
              <rect width="100%" height="100%" fill="white" />
              <motion.circle
                cx="50%"
                cy="50%"
                initial={{ r: 0 }}
                animate={{ r: targetRadius }}
                transition={{
                  duration: phase === 'exiting' ? 0.92 : 0.68,
                  ease: [0.76, 0, 0.24, 1],
                }}
                fill="black"
              />
            </mask>
          </defs>
          <rect width="100%" height="100%" fill="#07070d" mask={`url(#${maskId})`} />
        </svg>

        {/* Top Bar Chrome */}
        <motion.header
          className="v2-top-bar"
          animate={{ opacity: phase === 'exiting' ? 0 : 1, y: phase === 'exiting' ? -12 : 0 }}
          transition={{ duration: 0.35 }}
        >
          <span className="v2-tag">{tagline?.trim() || 'OPTICAL APERTURE'}</span>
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
        </motion.header>

        {/* Precision Centered Optical Reticle */}
        <motion.div
          className="v2-reticle-stage"
          style={{
            width: reticleSize,
            height: reticleSize,
            transform: `translate(-50%, -50%) translate3d(${(parallax.x * 0.5).toFixed(1)}px, ${(
              parallax.y * 0.5
            ).toFixed(1)}px, 0)`,
          }}
        >
          <motion.svg
            viewBox="0 0 340 340"
            className="v2-reticle-svg"
            animate={{
              scale: phase === 'exiting' ? 2.5 : isHovered ? 1.03 : 1,
              rotate: phase === 'exiting' ? 45 : 0,
              opacity: phase === 'exiting' ? 0 : 1,
            }}
            transition={{ duration: 0.72, ease: [0.76, 0, 0.24, 1] }}
          >
            {/* Outer Orbital Ring (pathLength real-time draw) */}
            <motion.circle
              cx="170"
              cy="170"
              r="148"
              fill="none"
              stroke={accentColor}
              strokeOpacity={0.75}
              strokeWidth="1.25"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.95, ease: [0.65, 0, 0.35, 1] }}
            />
            <motion.circle
              cx="170"
              cy="170"
              r="148"
              fill="none"
              stroke="#eef0ff"
              strokeOpacity={0.3}
              strokeWidth="0.75"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.95, delay: 0.08, ease: [0.65, 0, 0.35, 1] }}
            />

            {/* 12 Radial Degree Ticks */}
            <motion.g
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.55 }}
              transition={{ duration: 0.6, delay: 0.4 }}
            >
              {TICK_ANGLES.map((deg) => (
                <line
                  key={deg}
                  x1="170"
                  y1="10"
                  x2="170"
                  y2="19"
                  stroke="#eef0ff"
                  strokeWidth="1"
                  transform={`rotate(${deg} 170 170)`}
                />
              ))}
            </motion.g>

            {/* Middle Dashed Counter-Rotating Ring */}
            <g className="v2-spin-slow" style={{ transformOrigin: '170px 170px' }}>
              <motion.circle
                cx="170"
                cy="170"
                r="112"
                fill="none"
                stroke="#eef0ff"
                strokeOpacity={0.45}
                strokeWidth="1"
                strokeDasharray="6 10"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.75, delay: 0.25 }}
              />
            </g>

            {/* 6 Geometric Iris Chord Blades */}
            <motion.g
              initial={{ opacity: 0, scale: 1.15 }}
              animate={{ opacity: 0.65, scale: 1 }}
              transition={{ duration: 0.8, delay: 0.35, ease: [0.16, 1, 0.3, 1] }}
            >
              {irisLines.map((ln, idx) => (
                <line
                  key={idx}
                  x1={ln.x1}
                  y1={ln.y1}
                  x2={ln.x2}
                  y2={ln.y2}
                  stroke={accentColor}
                  strokeOpacity={0.55}
                  strokeWidth="0.9"
                />
              ))}
            </motion.g>

            {/* Inner Portal Rim Ring */}
            <motion.circle
              cx="170"
              cy="170"
              r="66"
              fill="none"
              stroke="#eef0ff"
              strokeOpacity={0.78}
              strokeWidth="1.2"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.85, delay: 0.25, ease: [0.65, 0, 0.35, 1] }}
            />

            {/* 4 Corner Reticle Brackets locking inward */}
            {[
              { path: 'M 32 58 L 32 32 L 58 32', ix: -22, iy: -22 },
              { path: 'M 282 32 L 308 32 L 308 58', ix: 22, iy: -22 },
              { path: 'M 308 282 L 308 308 L 282 308', ix: 22, iy: 22 },
              { path: 'M 58 308 L 32 308 L 32 282', ix: -22, iy: 22 },
            ].map((bracket, idx) => (
              <motion.path
                key={idx}
                d={bracket.path}
                fill="none"
                stroke="#eef0ff"
                strokeWidth="1.4"
                strokeOpacity={0.7}
                initial={{ x: bracket.ix, y: bracket.iy, opacity: 0 }}
                animate={{ x: 0, y: 0, opacity: 1 }}
                transition={{ duration: 0.65, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
              />
            ))}
          </motion.svg>

          {/* Center Lens Monogram Emblem */}
          <motion.div
            className="v2-monogram-core"
            animate={{
              scale: phase === 'exiting' ? 1.8 : isHovered ? 1.08 : 1,
              opacity: phase === 'exiting' ? 0 : 1,
            }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          >
            <span className="v2-monogram-letter">{monogram}</span>
          </motion.div>
        </motion.div>

        {/* Bottom Identity & Portal Gate Cue */}
        <motion.div
          className="v2-bottom-stage"
          animate={{ opacity: phase === 'exiting' ? 0 : 1, y: phase === 'exiting' ? 16 : 0 }}
          transition={{ duration: 0.35 }}
        >
          <div className="v2-title-row">
            <motion.span
              className="v2-wing-line"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.75, delay: 0.45, ease: [0.16, 1, 0.3, 1] }}
            />
            <motion.h2
              className="v2-profile-name"
              initial={{ opacity: 0, y: 14, filter: 'blur(10px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ duration: 0.8, delay: 0.45, ease: [0.16, 1, 0.3, 1] }}
            >
              {name}
            </motion.h2>
            <motion.span
              className="v2-wing-line"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.75, delay: 0.45, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>

          <div className="v2-gate-slot">
            {phase === 'ready' ? (
              <motion.div
                className="v2-portal-pill"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45 }}
              >
                <span className="v2-pulse-dot" />
                <span>Click to open portal</span>
                {hasAudio && <span className="v2-audio-tag">· ♪ {songTitle}</span>}
              </motion.div>
            ) : (
              <span className="v2-calibrating">Calibrating lens…</span>
            )}
          </div>
        </motion.div>
      </div>
    </MotionConfig>
  );
}
