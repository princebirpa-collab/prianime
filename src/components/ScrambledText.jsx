import { useLayoutEffect, useRef } from "react";
import { gsap } from "gsap";
import { SplitText } from "gsap/SplitText";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import "./ScrambledText.css";
gsap.registerPlugin(SplitText, ScrambleTextPlugin);

export default function ScrambledText({ children, className = "", style = {}, intro = true, duration = 0.8, speed = 0.35, scrambleChars = ".:", color = "", fontFamily = "" }) {
  const rootRef = useRef(null);
  const textRef = useRef(null);
  useLayoutEffect(() => {
    const root = rootRef.current, text = textRef.current;
    if (!root || !text || !children) return;
    const split = SplitText.create(text, { type: "chars", smartWrap: true, aria: "none" });
    const chars = split.chars, original = chars.map((char) => char.textContent || "");
    let observer, timeline;
    if (intro && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      timeline = gsap.timeline({ paused: true });
      chars.forEach((char, i) => {
        const reveal = duration * (0.45 + 0.45 * (i / Math.max(1, chars.length)));
        timeline.to(char, { duration: reveal + 0.12, ease: "none", scrambleText: { text: original[i], chars: scrambleChars, speed, revealDelay: reveal * 0.35 } }, 0);
      });
      observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { observer.disconnect(); timeline.play(); } }, { threshold: 0.15 });
      observer.observe(root);
    }
    const onPointerEnter = () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      chars.forEach((char, i) => gsap.to(char, { duration: 0.45, overwrite: true, scrambleText: { text: original[i], chars: scrambleChars, speed, revealDelay: 0.08 } }));
    };
    root.addEventListener("pointerenter", onPointerEnter);
    return () => { root.removeEventListener("pointerenter", onPointerEnter); observer?.disconnect(); timeline?.kill(); gsap.killTweensOf(chars); split.revert(); };
  }, [children, intro, duration, speed, scrambleChars]);
  return <span ref={rootRef} className={`scrambled-text ${className}`} style={{ ...style, ...(color ? { color } : {}), ...(fontFamily ? { fontFamily } : {}) }}><span className="scrambled-text-sr">{children}</span><span ref={textRef} aria-hidden="true">{children}</span></span>;
}
