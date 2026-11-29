import { useEffect, useRef, useState } from "react";
import styles from "./AIExperience.module.css";
import { createExperience } from "./scene/createExperience";
import type { Experience } from "./scene/createExperience";
import type { ExperienceVariant } from "./scene/types";

interface AIExperienceSceneProps {
  /** "full" is the whole scene; "peek" is only the robot's head, for phones. */
  variant: ExperienceVariant;
}

/**
 * Hosts the Three.js SoftSuave AI scene. All scene logic lives in ./scene; this component only
 * mounts it, forwards the reduced-motion preference and cleans up on unmount. If WebGL is not
 * available the CSS gradient behind it stays visible.
 */
export default function AIExperienceScene({ variant }: Readonly<AIExperienceSceneProps>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const experienceRef = useRef<Experience | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let experience: Experience;
    try {
      experience = createExperience({
        container,
        variant,
        reducedMotion: motionQuery.matches,
      });
    } catch (error) {
      console.warn("SoftSuave AI scene disabled: WebGL is unavailable.", error);
      setFailed(true);
      return undefined;
    }
    experienceRef.current = experience;
    const onMotionChange = (e: MediaQueryListEvent): void => experience.setReducedMotion(e.matches);
    motionQuery.addEventListener("change", onMotionChange);
    return () => {
      motionQuery.removeEventListener("change", onMotionChange);
      experience.dispose();
      experienceRef.current = null;
    };
  }, [variant]);

  return (
    <div
      ref={containerRef}
      className={`${styles.scene} ${failed ? styles.fallback : ""}`}
      data-testid="ai-experience"
      aria-hidden="true"
    />
  );
}
