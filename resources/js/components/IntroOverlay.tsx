import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react';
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

const SHUTTER_COLUMNS = [0, 1, 2, 3, 4];

export default function IntroOverlay({
  onEnter,
  onRevealStart,
  accentColor = '#b6a2ff',
  name = 'Your name',
  tagline = 'PERSONAL EDITION',
  songTitle = 'Soundtrack',
  hasAudio = false,
  contained = false,
}: IntroOverlayProps) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [progress, setProgress] = useState(0);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  const grainId = useId().replace(/:/g, '');
  const triggeredRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const onEnterRef = useRef(onEnter);
  const onRevealStartRef = useRef(onRevealStart);
  onEnterRef.current = onEnter;
  onRevealStartRef.current = onRevealStart;

  // Kinetic ease-out-quart counter (00 -> 100 in ~1150ms)
  useEffect(() => {
    const duration = 1150;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      const value = Math.min(100, Math.round(eased * 100));
      setProgress(value);

      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setPhase((prev) => (prev === 'loading' ? 'ready' : prev));
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Clear timers on unmount
  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const triggerExit = useCallback(() => {
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    setProgress(100);
    setPhase('exiting');

    if (!contained) {
      try {
        window.dispatchEvent(new CustomEvent('profile-enter'));
      } catch {
        // Ignore event dispatch failure in restricted contexts
      }
    }

    const revealTimer = window.setTimeout(() => {
      onRevealStartRef.current?.();
    }, 120);

    const exitTimer = window.setTimeout(() => {
      onEnterRef.current();
    }, 1050);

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
    setParallax({ x: nx * 16, y: ny * 12 });
  };

  const formattedCounter = String(progress).padStart(2, '0');
  const displayName = (name || 'Profile').trim();
  const subLabel = hasAudio
    ? `♪ ${songTitle || 'Soundtrack'}`
    : tagline?.trim() || 'A SPACE TO BE YOURSELF';

  return (
    <MotionConfig reducedMotion="never">
      <div
        className={`intro-overlay intro-v1-root${contained ? ' intro-contained' : ''}${
          phase === 'exiting' ? ' is-exiting' : ''
        }`}
        style={{ '--intro-accent': accentColor } as CSSProperties}
        onClick={triggerExit}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setParallax({ x: 0, y: 0 })}
        onKeyDown={(e) => {
          if (contained && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) {
            e.preventDefault();
            triggerExit();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label="Enter profile"
      >
        {/* 5 Staggered Vertical Shutter Columns */}
        <div className="v1-shutters" aria-hidden="true">
          {SHUTTER_COLUMNS.map((col) => (
            <motion.div
              key={col}
              className="v1-shutter-col"
              initial={{ y: '0%' }}
              animate={{ y: phase === 'exiting' ? '-105%' : '0%' }}
              transition={{
                duration: 0.82,
                delay: phase === 'exiting' ? col * 0.055 : 0,
                ease: [0.76, 0, 0.24, 1],
              }}
            />
          ))}
        </div>

        {/* Subtle Architectural Grid & Film Grain Texture */}
        <motion.div
          className="v1-atmosphere"
          animate={{ opacity: phase === 'exiting' ? 0 : 1 }}
          transition={{ duration: 0.35 }}
          aria-hidden="true"
        >
          <div className="v1-grid" />
          <svg className="v1-grain" width="100%" height="100%">
            <filter id={grainId}>
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.8"
                numOctaves="3"
                stitchTiles="stitch"
              />
            </filter>
            <rect width="100%" height="100%" filter={`url(#${grainId})`} />
          </svg>
        </motion.div>

        {/* Editorial Layout Chrome */}
        <motion.div
          className="v1-chrome"
          animate={{ opacity: phase === 'exiting' ? 0 : 1 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
        >
          {/* Top Header */}
          <header className="v1-header">
            <span className="v1-eyebrow">{tagline?.trim() || 'PERSONAL EDITION'}</span>
            <div className="v1-header-right">
              <span className="v1-edition">01 / INTRO</span>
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
            </div>
          </header>

          {/* Center Editorial Title Stage */}
          <div
            className="v1-center-stage"
            style={{
              transform: `translate3d(${parallax.x.toFixed(1)}px, ${parallax.y.toFixed(1)}px, 0)`,
            }}
          >
            <div className="v1-mask-box">
              <motion.h2
                className="v1-hero-name"
                initial={{ y: '115%', rotate: 1.5, opacity: 0 }}
                animate={{ y: '0%', rotate: 0, opacity: 1 }}
                transition={{ duration: 0.85, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
              >
                {displayName}
              </motion.h2>
            </div>

            <motion.div
              className="v1-accent-hairline"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.9, delay: 0.1, ease: [0.76, 0, 0.24, 1] }}
            />

            <div className="v1-mask-box">
              <motion.p
                className="v1-subline"
                initial={{ y: '-115%', opacity: 0 }}
                animate={{ y: '0%', opacity: 1 }}
                transition={{ duration: 0.75, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
              >
                {subLabel}
              </motion.p>
            </div>
          </div>

          {/* Bottom Footer with Kinetic Counter */}
          <footer className="v1-footer">
            <div className="v1-footer-left">
              {phase === 'loading' ? (
                <motion.span
                  key="loading-status"
                  className="v1-status-text"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.7 }}
                >
                  Preparing visual stage…
                </motion.span>
              ) : (
                <motion.div
                  key="ready-cta"
                  className="v1-ready-group"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                >
                  <span className="v1-enter-pill">
                    <span>[ Enter Space → ]</span>
                    {hasAudio && (
                      <span className="v1-mini-waves" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                      </span>
                    )}
                  </span>
                  <span className="v1-click-hint">Click anywhere or press Enter</span>
                </motion.div>
              )}
            </div>

            <div className="v1-counter-wrap" aria-live="polite">
              <span className="v1-counter-digits">{formattedCounter}</span>
              <span className="v1-counter-pct">%</span>
            </div>
          </footer>

          {/* Bottom Edge Hairline Progress */}
          <div className="v1-progress-track" aria-hidden="true">
            <div
              className="v1-progress-fill"
              style={{ transform: `scaleX(${progress / 100})` }}
            />
          </div>
        </motion.div>
      </div>
    </MotionConfig>
  );
}
