import * as THREE from "three";
import type { FrameState, SceneModule } from "./types";

interface Comet {
  pivot: THREE.Group;
  speed: number;
}

/** The disc the robot sits on (the scaled laptop base rests at roughly this height). */
const FLOOR_Y = -2;
const TRAIL_POINTS = 36;
const TRAIL_ARC = 1.5;

/**
 * Glowing orbital rings around the robot, with a light-trail comet circling each ring, plus the
 * soft pool of light on the floor beneath the whole group.
 */
export class OrbitalEffects implements SceneModule {
  readonly object = new THREE.Group();
  private readonly rings: THREE.Mesh[] = [];
  private readonly comets: Comet[] = [];

  constructor(glowTexture: THREE.Texture, rings: 2 | 3) {
    const defs = [
      { radius: 2.9, tube: 0.03, color: 0x22d3ee, tilt: 0.12, speed: 0.55 },
      { radius: 3.7, tube: 0.026, color: 0xc084fc, tilt: 0.2, speed: -0.38 },
      { radius: 4.5, tube: 0.018, color: 0x60a5fa, tilt: 0.08, speed: 0.27 },
    ].slice(0, rings);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(4.2, 48),
      new THREE.MeshBasicMaterial({
        map: glowTexture,
        color: 0x4f46e5,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = FLOOR_Y;
    this.object.add(floor);

    for (const def of defs) {
      const holder = new THREE.Group();
      holder.position.y = FLOOR_Y + 0.02;
      holder.rotation.x = -Math.PI / 2 + def.tilt;

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(def.radius, def.tube, 8, 160),
        new THREE.MeshBasicMaterial({
          color: def.color,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        })
      );
      this.rings.push(ring);
      holder.add(ring);

      // light trail: a fading arc of points ending in a bright head
      const positions = new Float32Array(TRAIL_POINTS * 3);
      const colors = new Float32Array(TRAIL_POINTS * 3);
      const base = new THREE.Color(def.color);
      for (let i = 0; i < TRAIL_POINTS; i += 1) {
        const k = i / (TRAIL_POINTS - 1); // 0 = tail, 1 = head
        const a = -TRAIL_ARC * (1 - k);
        positions.set([Math.cos(a) * def.radius, Math.sin(a) * def.radius, 0], i * 3);
        const fade = k ** 2.2;
        colors.set([base.r * fade + k ** 6, base.g * fade + k ** 6, base.b * fade + k ** 6], i * 3);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      const trail = new THREE.Points(
        geometry,
        new THREE.PointsMaterial({
          map: glowTexture,
          size: 0.22,
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          sizeAttenuation: true,
          toneMapped: false,
        })
      );
      const pivot = new THREE.Group();
      pivot.add(trail);
      holder.add(pivot);
      this.comets.push({ pivot, speed: def.speed });
      this.object.add(holder);
    }
  }

  update({ dt, time, reducedMotion }: FrameState): void {
    const m = reducedMotion ? 0 : 1;
    for (const comet of this.comets) comet.pivot.rotation.z += dt * comet.speed * 2 * m;
    this.rings.forEach((ring, i) => {
      const material = ring.material as THREE.MeshBasicMaterial;
      material.opacity = 0.7 + Math.sin(time * 1.2 + i * 1.7) * 0.15 * m;
    });
  }
}
