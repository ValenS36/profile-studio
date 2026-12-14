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

const GLYPHS = '#/%@01X*+=-';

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
  const [bootPct, setBootPct] = useState(0);
  const [decodedTagline, setDecodedTagline] = useState('');
  const [resLabel, setResLabel] = useState('RES 1440x900');

  const rootRef = useRef<HTMLDivElement>(null);
  const triggeredRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const onEnterRef = useRef(onEnter);
  const onRevealStartRef = useRef(onRevealStart);
  onEnterRef.current = onEnter;
  onRevealStartRef.current = onRevealStart;

  const targetTagline = (tagline?.trim() || 'SYSTEM ONLINE // READY').toUpperCase();

  // Read live viewport/preview dimensions for HUD readout
  useEffect(() => {
    const updateRes = () => {
      if (contained && rootRef.current) {
        const rect = rootRef.current.getBoundingClientRect();
        if (rect.width > 0) {
          setResLabel(`VIEW ${Math.round(rect.width)}x${Math.round(rect.height)}`);
          return;
        }
      }
      setResLabel(`RES ${window.innerWidth}x${window.innerHeight}`);
    };

    updateRes();
    window.addEventListener('resize', updateRes);
    return () => window.removeEventListener('resize', updateRes);
  }, [contained]);

  // Rapid Boot Percentage (00% -> 100% over 950ms) + Scramble Decode Beat 3 (0.55s -> 0.95s)
  useEffect(() => {
    const bootDuration = 950;
    const scrambleDelay = 550;
    const scrambleDuration = 380;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const bootProgress = Math.min(1, elapsed / bootDuration);
      setBootPct(Math.round(bootProgress * 100));

      if (elapsed >= scrambleDelay) {
        const sElapsed = elapsed - scrambleDelay;
        const sProgress = Math.min(1, sElapsed / scrambleDuration);
        const lockedCount = Math.floor(sProgress * targetTagline.length);
        let next = '';
        for (let i = 0; i < targetTagline.length; i++) {
          const ch = targetTagline[i];
          if (i < lockedCount || ch === ' ') {
            next += ch;
          } else {
            next += GLYPHS[(i + Math.floor(elapsed / 28)) % GLYPHS.length];
          }
        }
        setDecodedTagline(next);
      }

      if (elapsed < 1080) {
        rafId = requestAnimationFrame(tick);
      } else {
        setBootPct(100);
        setDecodedTagline(targetTagline);
        setPhase((prev) => (prev === 'loading' ? 'ready' : prev));
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [targetTagline]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const triggerExit = useCallback(() => {
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    setBootPct(100);
    setDecodedTagline(targetTagline);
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
    }, 140);

    const exitTimer = window.setTimeout(() => {
      onEnterRef.current();
    }, 880);

    timersRef.current.push(revealTimer, exitTimer);
  }, [contained, targetTagline]);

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

  const displayName = (name || 'Profile').trim();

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
        aria-label="Click to initialize profile"
      >
        {/* Layer A: Trailing Accent Diagonal Broadcast Wipe */}
        <motion.div
          className="v3-wipe-accent"
          initial={{ x: '0%', skewX: -14 }}
          animate={{ x: phase === 'exiting' ? '125%' : '0%', skewX: -14 }}
          transition={{
            duration: 0.72,
            delay: phase === 'exiting' ? 0.085 : 0,
            ease: [0.76, 0, 0.24, 1],
          }}
          aria-hidden="true"
        />

        {/* Layer B: Main Dark HUD Canvas + Coordinate Grid + Scanline Sheen */}
        <motion.div
          className="v3-wipe-dark"
          initial={{ x: '0%', skewX: -14 }}
          animate={{ x: phase === 'exiting' ? '125%' : '0%', skewX: -14 }}
          transition={{
            duration: 0.68,
            delay: 0,
            ease: [0.76, 0, 0.24, 1],
          }}
          aria-hidden="true"
        >
          <div className="v3-grid-overlay" />
          <div className="v3-scanlines" />
        </motion.div>

        {/* Foreground Content Layer (Un-skewed, crisp telemetry & kinetic typography) */}
        <div className="v3-stage-wrap">
          {/* 4-Corner Telemetry HUD */}
          <motion.div
            className="v3-hud-corner v3-hud-tl"
            initial={{ opacity: 0, x: -14, y: -10 }}
            animate={
              phase === 'exiting'
                ? { opacity: 0, x: -24, y: -16 }
                : { opacity: 1, x: 0, y: 0 }
            }
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="v3-hud-line">
              <span className="v3-led-dot" />
              <span>SYS // PROFILE.STUDIO</span>
            </div>
            <span className="v3-hud-sub">SIGNAL LOCKED</span>
          </motion.div>

          <motion.div
            className="v3-hud-corner v3-hud-tr"
            initial={{ opacity: 0, x: 14, y: -10 }}
            animate={
              phase === 'exiting'
                ? { opacity: 0, x: 24, y: -16 }
                : { opacity: 1, x: 0, y: 0 }
            }
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          >
            <span className="v3-hud-sub">{resLabel}</span>
            <button
              type="button"
              className="intro-skip-btn"
              onClick={(e) => {
                e.stopPropagation();
                triggerExit();
              }}
            >
              [ SKIP / ESC ]
            </button>
          </motion.div>

          <motion.div
            className="v3-hud-corner v3-hud-bl"
            initial={{ opacity: 0, x: -14, y: 10 }}
            animate={
              phase === 'exiting'
                ? { opacity: 0, x: -24, y: 16 }
                : { opacity: 1, x: 0, y: 0 }
            }
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="v3-eq-bars" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
              <i />
            </div>
            <span className="v3-hud-audio">
              AUDIO :: {hasAudio ? (songTitle || 'SOUNDTRACK').toUpperCase() : 'STANDBY'}
            </span>
          </motion.div>

          <motion.div
            className="v3-hud-corner v3-hud-br"
            initial={{ opacity: 0, x: 14, y: 10 }}
            animate={
              phase === 'exiting'
                ? { opacity: 0, x: 24, y: 16 }
                : { opacity: 1, x: 0, y: 0 }
            }
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          >
            <span className="v3-hud-boot">
              BOOT // {String(bootPct).padStart(2, '0')}%
            </span>
          </motion.div>

          {/* Center Kinetic Type 3-Beat Sequence */}
          <motion.div
            className="v3-center-kinetic"
            animate={
              phase === 'exiting'
                ? { opacity: 0, scale: 1.06, filter: 'blur(4px)' }
                : { opacity: 1, scale: 1, filter: 'blur(0px)' }
            }
            transition={{ duration: 0.26 }}
          >
            <div className="v3-title-stack">
              {/* Beat 1: Ghosted Oversized Outline Echo */}
              <motion.span
                className="v3-ghost-outline"
                aria-hidden="true"
                initial={{ scale: 1.28, opacity: 0 }}
                animate={{ scale: [1.28, 1.04], opacity: [0, 0.35, 0.16] }}
                transition={{ duration: 0.45, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
              >
                {displayName}
              </motion.span>

              {/* Beat 2: Accent Horizontal Scanner Flash */}
              <motion.div
                className="v3-scanner-beam"
                aria-hidden="true"
                initial={{ scaleX: 0, opacity: 0 }}
                animate={{ scaleX: [0, 1.15, 0], opacity: [0, 1, 0] }}
                transition={{ duration: 0.48, delay: 0.22, ease: [0.76, 0, 0.24, 1] }}
              />

              {/* Beat 2: Chromatic Accent/Cyan Snap Echo */}
              <motion.span
                className="v3-chromatic-echo"
                aria-hidden="true"
                initial={{ x: -12, opacity: 0 }}
                animate={{ x: [-12, 6, 0], opacity: [0, 0.75, 0] }}
                transition={{ duration: 0.26, delay: 0.28, ease: 'easeOut' }}
              >
                {displayName}
              </motion.span>

              {/* Beat 2: Solid Kinetic Skew-Snap Hero Name */}
              <motion.h2
                className="v3-hero-name"
                initial={{ skewX: -14, scale: 0.88, opacity: 0 }}
                animate={{ skewX: 0, scale: 1, opacity: 1 }}
                transition={{ duration: 0.45, delay: 0.26, ease: [0.16, 1, 0.3, 1] }}
              >
                {displayName}
              </motion.h2>
            </div>

            {/* Beat 3: Scramble-Decode Tagline */}
            <div className="v3-decode-line" aria-live="polite">
              <span>{decodedTagline || 'INITIALIZING…'}</span>
            </div>

            {/* Act II: Cyber-Tactile Target Gate Button */}
            <div className="v3-gate-wrap">
              <motion.div
                className={`v3-init-button${phase === 'ready' ? ' is-ready' : ''}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: phase === 'ready' ? 1 : 0.45, y: 0 }}
                transition={{ duration: 0.35 }}
              >
                <span className="v3-corner v3-c-tl" />
                <span className="v3-corner v3-c-tr" />
                <span className="v3-corner v3-c-bl" />
                <span className="v3-corner v3-c-br" />
                <span className="v3-btn-scan" aria-hidden="true" />
                <span className="v3-btn-label">
                  {phase === 'ready' ? '[ CLICK TO INITIALIZE ]' : '[ CALIBRATING TELEMETRY… ]'}
                </span>
              </motion.div>
            </div>
          </motion.div>
        </div>
      </div>
    </MotionConfig>
  );
}
