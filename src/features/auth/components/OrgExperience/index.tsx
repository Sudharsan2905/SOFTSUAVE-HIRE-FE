import { useEffect, useRef, useState } from "react";
import styles from "./OrgExperience.module.css";
import { createOrgScene } from "./createOrgScene";

/**
 * Hosts the Three.js interview-management scene shown on the organization login. All scene logic
 * lives in ./createOrgScene; this component mounts it and cleans up. Without WebGL the CSS glow
 * behind it stays visible.
 */
export default function OrgExperience() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let scene: ReturnType<typeof createOrgScene>;
    try {
      scene = createOrgScene({ container, reducedMotion: motionQuery.matches });
    } catch (error) {
      console.warn("Organization scene disabled: WebGL is unavailable.", error);
      setFailed(true);
      return undefined;
    }
    const onChange = (e: MediaQueryListEvent): void => scene.setReducedMotion(e.matches);
    motionQuery.addEventListener("change", onChange);
    return () => {
      motionQuery.removeEventListener("change", onChange);
      scene.dispose();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`${styles.scene} ${failed ? styles.fallback : ""}`}
      data-testid="org-experience"
      aria-hidden="true"
    />
  );
}
