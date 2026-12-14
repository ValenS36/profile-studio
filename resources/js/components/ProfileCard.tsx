import { useRef, type CSSProperties } from 'react';
import { motion, MotionConfig, type Variants } from 'motion/react';
import SocialIcon from './SocialIcon';
import type { Profile } from '../types';
import AudioPlayer from './AudioPlayer';
import BackgroundEffects from './BackgroundEffects';
import CustomCursor from './CustomCursor';
import UsernameEffect from './UsernameEffect';

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 26, scale: 0.96 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.72,
      ease: [0.16, 1, 0.3, 1],
      staggerChildren: 0.065,
      delayChildren: 0.08,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.55,
      ease: [0.16, 1, 0.3, 1],
    },
  },
};

export default function ProfileCard({
  profile: p,
  preview = false,
  readyToReveal = true,
}: {
  profile: Profile;
  preview?: boolean;
  readyToReveal?: boolean;
}) {
  const sceneRef = useRef<HTMLElement>(null);
  const style = {
    '--accent': p.accent,
    backgroundColor: p.backgroundColor,
  } as CSSProperties;

  // Resolve colors based on mode (accent vs custom)
  const visualizerColor =
    p.visualizerColorMode === 'custom' ? p.visualizerColor || '#b6a2ff' : p.accent;
  const cursorColor =
    p.cursorColorMode === 'custom' ? p.cursorColor || '#b6a2ff' : p.accent;

  return (
    <MotionConfig reducedMotion="never">
      <section ref={sceneRef} className="profile-scene" style={style}>
        {/* Background Image / Video */}
        {p.background && p.backgroundType === 'image' && (
          <img className="scene-media" src={p.background} alt="" />
        )}
        {p.background && p.backgroundType === 'video' && (
          <video
            className="scene-media"
            src={p.background}
            autoPlay
            muted
            loop
            playsInline
          />
        )}

        <div className="scene-shade" />

        {/* Background Effects (Gold Falling Particles, etc.) */}
        <BackgroundEffects
          effect={p.backgroundEffect || 'none'}
          color={p.particleColor || '#d4af37'}
          density={p.particleDensity ?? 40}
          size={p.particleSize ?? 4}
          speed={p.particleSpeed ?? 3}
          glow={p.particleGlow ?? 50}
          opacity={p.particleOpacity ?? 80}
        />

        {/* Custom Cursor Effect */}
        <CustomCursor
          type={p.cursorEffect || 'default'}
          color={cursorColor}
          size={p.cursorSize ?? 20}
          glow={p.cursorGlow ?? 50}
          trail={p.cursorTrail ?? false}
          containerRef={sceneRef}
        />

        {/* Profile Card Container */}
        <motion.article
          key={p.entrance ? 'animated' : 'static'}
          variants={cardVariants}
          initial={p.entrance ? 'hidden' : false}
          animate={readyToReveal ? 'visible' : 'hidden'}
          className="profile-card"
          style={{
            background: `rgba(24,23,34,${p.opacity / 100})`,
            backdropFilter: `blur(${p.blur}px)`,
            borderRadius: `${Number(p.radius) || 0}px`,
            boxShadow: p.glow ? `0 0 65px ${p.accent}24` : undefined,
          }}
        >
          {/* Avatar */}
          <motion.div variants={itemVariants} className="avatar" style={{ borderColor: p.accent }}>
            {p.avatar ? (
              <img src={p.avatar} alt={`Foto ${p.name}`} />
            ) : (
              <span>{p.name.slice(0, 1).toUpperCase()}</span>
            )}
          </motion.div>

          {(p.tagline ?? 'MY LITTLE CORNER OF THE INTERNET') && (
            <motion.div variants={itemVariants} className="tiny-label">
              {p.tagline ?? 'MY LITTLE CORNER OF THE INTERNET'}
            </motion.div>
          )}

          {/* Username with optional effect */}
          <motion.div variants={itemVariants} className="username-reveal-slot">
            <UsernameEffect
              name={p.name}
              effect={p.nameEffect || 'none'}
              accentColor={p.accent}
            />
          </motion.div>

          {p.bio && (
            <motion.p variants={itemVariants} className="bio">
              {p.bio}
            </motion.p>
          )}
          {p.quote && <motion.blockquote variants={itemVariants}>"{p.quote}"</motion.blockquote>}

          {/* Social Links */}
          <motion.div variants={itemVariants} className="social-links">
            {p.links.map((link, i) => (
              <a
                className="social-icon-link"
                key={i}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={link.label}
                title={link.label}
              >
                <SocialIcon url={link.url} label={link.label} />
              </a>
            ))}
          </motion.div>

          {/* Custom Audio Player with Audio Visualizer */}
          {p.audio && (
            <motion.div variants={itemVariants} className="music-player-wrapper">
              <AudioPlayer
                src={p.audio}
                title={p.songTitle || 'Soundtrack'}
                visualizerEnabled={p.visualizerEnabled ?? true}
                visualizerColor={visualizerColor}
                visualizerGlow={p.visualizerGlow ?? 60}
                accentColor={p.accent}
              />
            </motion.div>
          )}
        </motion.article>

        <span className="scene-footer">a space to be yourself.</span>
      </section>
    </MotionConfig>
  );
}
