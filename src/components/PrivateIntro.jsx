import { useState } from 'react';
import './PrivateIntro.css';

const INTRO_SEEN = 'prianime_intro_seen';

export default function PrivateIntro({ children }) {
  const [showIntro, setShowIntro] = useState(() => sessionStorage.getItem(INTRO_SEEN) !== '1');

  function finishIntro() {
    sessionStorage.setItem(INTRO_SEEN, '1');
    setShowIntro(false);
  }

  if (!showIntro) return children;

  return (
    <div className="prianime-intro" role="dialog" aria-label="PRI-ANIME intro">
      <video
        className="prianime-intro-video"
        src="/prianime-intro.mp4"
        autoPlay
        muted
        playsInline
        preload="auto"
        onEnded={finishIntro}
        onError={finishIntro}
      />
      <div className="prianime-intro-shade" />
      <div className="prianime-intro-brand">PRIANIME</div>
      <button className="prianime-intro-skip" type="button" onClick={finishIntro}>Skip Intro <span aria-hidden="true">›</span></button>
    </div>
  );
}
