import type * as THREE from "three";

/** Per-frame inputs shared by every scene module. */
export interface FrameState {
  /** Seconds since the previous frame (clamped). */
  dt: number;
  /** Seconds since the scene started. */
  time: number;
  /** Smoothed pointer position in normalised device space, each axis -1..1. */
  pointer: { x: number; y: number };
  /** When true, modules should render a calm, essentially static pose. */
  reducedMotion: boolean;
}

/** A self-contained piece of the scene: owns its objects and animates them. */
export interface SceneModule {
  readonly object: THREE.Object3D;
  update(frame: FrameState): void;
}

/**
 * "full" is the whole scene (robot, laptop, orbiting cards, galaxy). "peek" is just the robot's
 * head and shoulders, meant to look over the top edge of the login card on phones. "bust" frames the head and
 * torso. "head" frames just the head down to the shoulders, for the organization login.
 */
export type ExperienceVariant = "full" | "peek" | "bust" | "head";
