import * as THREE from "three";
import { createPanelTexture, type PanelSpec } from "./textures";
import type { FrameState, SceneModule } from "./types";

/** Shared orbit that every card and the chip travel on, around the robot (a slow 360°). */
export const ORBIT = { radiusX: 4.1, radiusZ: 2.3, speed: 0.17, tilt: 1.05 } as const;

/** Where an item on the orbit is right now: position plus how close to the camera it is (0..1). */
function orbitPose(angle: number, time: number, reducedMotion: boolean) {
  const theta = angle + (reducedMotion ? 0 : time * ORBIT.speed);
  return {
    x: Math.cos(theta) * ORBIT.radiusX,
    z: Math.sin(theta) * ORBIT.radiusZ,
    /**
     * The orbit plane is inclined: items dip low as they pass in front (over the laptop, below
     * the face) and rise as they swing behind the robot, so a card never crosses the robot's face.
     */
    lift: -Math.sin(theta) * ORBIT.tilt,
    /** 1 in front of the robot, 0 directly behind it. */
    front: (Math.sin(theta) + 1) / 2,
    /** Cards turn a little toward the middle so the text stays readable all the way round. */
    yaw: -Math.cos(theta) * 0.5,
  };
}

export interface PanelPlacement {
  /** Starting angle on the orbit, radians (0 = right, PI/2 = front, PI = left). */
  angle: number;
  /** Height above the floor plane. */
  y: number;
  /** Phase offset so bobbing never moves in lockstep. */
  phase: number;
  /** How strongly this card shifts with the pointer. */
  parallax: number;
}

/** A floating glass card with a neon border that circles the robot. Hovering lifts it. */
export class HolographicPanel implements SceneModule {
  readonly object = new THREE.Group();
  readonly mesh: THREE.Mesh;

  private readonly normal: THREE.CanvasTexture;
  private readonly hot: THREE.CanvasTexture;
  private readonly material: THREE.MeshBasicMaterial;
  private hover = 0;
  private hoverTarget = 0;

  constructor(
    spec: PanelSpec,
    private readonly placement: PanelPlacement
  ) {
    this.normal = createPanelTexture(spec, false);
    this.hot = createPanelTexture(spec, true);
    // the texture includes padding for the glow, so the plane is a little larger than the spec
    const pad = 26 / 300;
    this.material = new THREE.MeshBasicMaterial({
      map: this.normal,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.width + pad * 2, spec.height + pad * 2),
      this.material
    );
    this.mesh.userData.panel = this;
    this.object.add(this.mesh);
  }

  dispose(): void {
    this.normal.dispose();
    this.hot.dispose();
  }

  setHover(on: boolean): void {
    if (on === this.hoverTarget > 0) return;
    this.hoverTarget = on ? 1 : 0;
    this.material.map = on ? this.hot : this.normal;
    this.material.needsUpdate = true;
  }

  update({ dt, time, pointer, reducedMotion }: FrameState): void {
    const { angle, y, phase, parallax } = this.placement;
    const m = reducedMotion ? 0 : 1;
    this.hover = THREE.MathUtils.lerp(this.hover, this.hoverTarget, 1 - Math.exp(-8 * dt));
    const pose = orbitPose(angle, time, reducedMotion);

    this.object.position.set(
      pose.x + pointer.x * parallax * 0.2 * m,
      y + pose.lift + Math.sin(time * 0.8 + phase) * 0.07 * m + pointer.y * parallax * 0.1 * m,
      pose.z + this.hover * 0.3
    );
    this.object.rotation.y = pose.yaw - pointer.x * 0.06 * m;
    this.object.rotation.x = Math.sin(time * 0.6 + phase * 2) * 0.03 * m;
    // farther cards are smaller and dimmer, which sells the depth of the orbit
    this.object.scale.setScalar((0.74 + 0.3 * pose.front) * (1 + this.hover * 0.08));
    this.material.opacity = Math.min(1, 0.5 + 0.5 * pose.front + this.hover * 0.3);
  }
}

/** A glowing wireframe globe with a neon ring that circles the robot along with the cards. */
export class AIGlobeHologram implements SceneModule {
  readonly object = new THREE.Group();
  private readonly spinner = new THREE.Group();
  private readonly ring: THREE.Mesh;
  private readonly haloMaterial: THREE.SpriteMaterial;

  constructor(
    glowTexture: THREE.Texture,
    private readonly placement: Pick<PanelPlacement, "angle" | "y" | "phase">
  ) {
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.4, 32, 24),
      new THREE.MeshBasicMaterial({
        color: 0x1e5bd8,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        toneMapped: false,
      })
    );
    const mesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.41, 2),
      new THREE.MeshBasicMaterial({
        color: 0x7ceeff,
        wireframe: true,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    this.spinner.add(core, mesh);
    this.ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.022, 10, 80),
      new THREE.MeshBasicMaterial({
        color: 0xc084fc,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    this.ring.rotation.set(1.25, 0.2, -0.35);
    this.haloMaterial = new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const halo = new THREE.Sprite(this.haloMaterial);
    halo.scale.setScalar(2);
    this.object.add(halo, this.spinner, this.ring);
  }

  dispose(): void {
    // geometry and materials are released with the rest of the scene tree
  }

  update({ time, reducedMotion }: FrameState): void {
    const { angle, y, phase } = this.placement;
    const m = reducedMotion ? 0 : 1;
    const pose = orbitPose(angle, time, reducedMotion);
    this.object.position.set(
      pose.x,
      y + pose.lift + Math.sin(time * 0.9 + phase) * 0.08 * m,
      pose.z
    );
    this.spinner.rotation.y = time * 0.6 * m;
    this.ring.rotation.z = -0.35 + time * 0.5 * m;
    this.object.scale.setScalar(0.78 + 0.3 * pose.front);
    this.haloMaterial.opacity = 0.25 + 0.35 * pose.front;
  }
}
