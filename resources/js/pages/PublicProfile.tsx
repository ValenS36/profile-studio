import { Head } from '@inertiajs/react';
import { useState } from 'react';
import ProfileCard from '../components/ProfileCard';
import IntroOverlay from '../components/IntroOverlay';
import type { Profile } from '../types';

export default function PublicProfile({ profile }: { profile: Profile | null }) {
  const forcePreview =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('intro') === 'preview';
  const initialIntro = Boolean(profile?.introEnabled) || forcePreview;

  const [showIntro, setShowIntro] = useState(initialIntro);
  const [revealStarted, setRevealStarted] = useState(!initialIntro);

  if (!profile) {
    return (
      <>
        <Head title="Coming soon" />
        <main className="empty-page">
          <span className="brand-mark">✳</span>
          <h1>A new space is on its way.</h1>
          <p>Pemilik belum mempublikasikan profil ini.</p>
        </main>
      </>
    );
  }

  return (
    <>
      <Head title={profile.name || 'Profile'} />
      <div
        className={
          showIntro && !revealStarted
            ? 'public-profile-root is-intro-active'
            : 'public-profile-root is-intro-revealed'
        }
      >
        <ProfileCard profile={profile} readyToReveal={revealStarted} />
        {showIntro && (
          <IntroOverlay
            onRevealStart={() => setRevealStarted(true)}
            onEnter={() => setShowIntro(false)}
            accentColor={profile.accent}
            backgroundColor={profile.backgroundColor}
            name={profile.name}
            tagline={profile.tagline}
            songTitle={profile.songTitle}
            hasAudio={Boolean(profile.audio)}
            avatar={profile.avatar}
          />
        )}
      </div>
    </>
  );
}
