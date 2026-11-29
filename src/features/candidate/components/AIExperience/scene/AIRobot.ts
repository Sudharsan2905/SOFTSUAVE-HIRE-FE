import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { FrameState, SceneModule } from "./types";

const WAVE_DURATION = 2.2;
const UPPER = 0.62;
const FORE = 0.64;
const SHOULDER_X = 0.64;
const SHOULDER_Y = -0.3;
const UP = new THREE.Vector3(0, 1, 0);

function damp(current: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

function glowSprite(map: THREE.Texture, color: number, scale: number, opacity: number) {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map,
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
  );
  sprite.scale.setScalar(scale);
  return sprite;
}

interface Arm {
  side: -1 | 1;
  shoulder: THREE.Vector3;
  rest: THREE.Vector3;
  upper: THREE.Mesh;
  fore: THREE.Mesh;
  elbow: THREE.Mesh;
  hand: THREE.Mesh;
}

const tmpDir = new THREE.Vector3();
const tmpPole = new THREE.Vector3();
const tmpNormal = new THREE.Vector3();
const tmpElbow = new THREE.Vector3();
const tmpTarget = new THREE.Vector3();

/** Stretches a unit-height cylinder between two points. */
function span(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3): void {
  tmpDir.subVectors(to, from);
  const length = tmpDir.length();
  mesh.position.copy(from).addScaledVector(tmpDir, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, tmpDir.normalize());
  mesh.scale.y = length;
}

/**
 * Two-bone arm solve: places the elbow so the upper arm and forearm reach `target` from `shoulder`,
 * bending toward `pole`. Keeps the hands on the keys however the laptop is posed.
 */
function solveArm(arm: Arm, target: THREE.Vector3): void {
  const { shoulder, side } = arm;
  tmpDir.subVectors(target, shoulder);
  const reach = THREE.MathUtils.clamp(
    tmpDir.length(),
    Math.abs(UPPER - FORE) + 0.02,
    UPPER + FORE - 0.02
  );
  tmpDir.normalize();
  tmpTarget.copy(shoulder).addScaledVector(tmpDir, reach);

  const along = (UPPER * UPPER - FORE * FORE + reach * reach) / (2 * reach);
  const height = Math.sqrt(Math.max(0, UPPER * UPPER - along * along));
  tmpPole.set(side * 0.7, -0.9, -0.5);
  tmpNormal.copy(tmpPole).addScaledVector(tmpDir, -tmpPole.dot(tmpDir)).normalize();
  tmpElbow.copy(shoulder).addScaledVector(tmpDir, along).addScaledVector(tmpNormal, height);

  span(arm.upper, shoulder, tmpElbow);
  span(arm.fore, tmpElbow, tmpTarget);
  arm.elbow.position.copy(tmpElbow);
  arm.hand.position.copy(tmpTarget);
}

/**
 * The SoftSuave assistant: a pearl-white robot with a dark glossy visor and glowing cyan details, seated
 * on a chair at a glass desk and typing on a laptop that carries the company logo. Built from
 * primitives so it needs no model download.
 */
export class AIRobot implements SceneModule {
  readonly object = new THREE.Group();
  /** Meshes that respond to pointer clicks. */
  readonly pickables: THREE.Object3D[] = [];

  private readonly torso: THREE.Mesh;
  private readonly head = new THREE.Group();
  private readonly eyes: THREE.Mesh[] = [];
  private readonly eyeGlows: THREE.Sprite[] = [];
  /** Face features that slide across the visor toward the cursor. */
  private readonly eyeRig: { obj: THREE.Object3D; x: number; y: number }[] = [];
  private readonly smile: THREE.Mesh;
  private readonly arms: Arm[] = [];
  private readonly waveTarget = new THREE.Vector3();

  private waveLeft = 0;
  private nextAutoWave = 6;
  private nextBlink = 2.5;
  private blinkLeft = 0;
  private lookX = 0;
  private lookY = 0;
  private waveBlend = 0;

  constructor(
    glowTexture: THREE.Texture,
    logoTexture: THREE.Texture,
    options: { laptop?: boolean } = {}
  ) {
    const withLaptop = options.laptop !== false;
    const shell = new THREE.MeshPhysicalMaterial({
      color: 0xf6f7ff,
      roughness: 0.24,
      metalness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
    });
    const dark = new THREE.MeshPhysicalMaterial({
      color: 0x0d1024,
      roughness: 0.25,
      metalness: 0.6,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
    });
    const visorMat = new THREE.MeshPhysicalMaterial({
      color: 0x04050d,
      roughness: 0.05,
      metalness: 0.85,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      emissive: 0x0a1235,
      emissiveIntensity: 0.35,
    });
    const cyan = new THREE.MeshBasicMaterial({ color: 0x4be3ff, toneMapped: false });

    // ---- chair back and torso ----
    if (withLaptop) {
      const chair = new THREE.Mesh(
        new RoundedBoxGeometry(1.7, 1.9, 0.34, 6, 0.17),
        new THREE.MeshPhysicalMaterial({ color: 0x4a50c8, roughness: 0.5, clearcoat: 0.3 })
      );
      chair.position.set(0.1, -0.2, -0.8);
      this.object.add(chair);
    }

    this.torso = new THREE.Mesh(new THREE.SphereGeometry(0.5, 40, 28), shell);
    this.torso.scale.set(1.08, 1.12, 0.88);
    this.torso.position.y = -0.55;
    this.object.add(this.torso);

    // company logo on the chest, in a dark socket ringed with cyan light
    const socket = new THREE.Mesh(new THREE.CircleGeometry(0.15, 36), dark);
    socket.position.set(0, -0.36, 0.43);
    const chestRing = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.016, 10, 40), cyan);
    chestRing.position.set(0, -0.36, 0.436);
    const chestLogo = new THREE.Mesh(
      new THREE.PlaneGeometry(0.26, 0.26),
      new THREE.MeshBasicMaterial({
        map: logoTexture,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      })
    );
    chestLogo.position.set(0, -0.36, 0.44);
    const chestGlow = glowSprite(glowTexture, 0x22d3ee, 0.5, 0.4);
    chestGlow.position.set(0, -0.36, 0.46);
    this.object.add(socket, chestRing, chestLogo, chestGlow);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.06, 14, 40), dark);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = -0.12;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.2, 20), dark);
    neck.position.y = -0.06;
    this.object.add(collar, neck);

    // ---- arms (positioned each frame by the solver) ----
    const unitCylinder = (radius: number, material: THREE.Material) =>
      new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 18), material);
    for (const side of [-1, 1] as const) {
      const shoulder = new THREE.Vector3(side * SHOULDER_X, SHOULDER_Y, 0);
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 18), shell);
      pad.position.copy(shoulder);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 16), dark);
      cap.scale.set(0.5, 1, 1);
      cap.position.set(side * (SHOULDER_X + 0.15), SHOULDER_Y, 0);
      const capRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 10, 32), cyan);
      capRing.rotation.y = Math.PI / 2;
      capRing.position.set(side * (SHOULDER_X + 0.2), SHOULDER_Y, 0);
      const upper = unitCylinder(0.088, shell);
      const fore = unitCylinder(0.078, shell);
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.1, 18, 14), dark);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 16), dark);
      hand.scale.set(1, 0.8, 1.2);
      this.object.add(pad, cap, capRing, upper, fore, elbow, hand);
      this.arms.push({
        side,
        shoulder,
        rest: new THREE.Vector3(side * 0.45, -1.05, 0.55),
        upper,
        fore,
        elbow,
        hand,
      });
    }

    // ---- head ----
    this.head.position.y = 0.58;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.7, 56, 40), shell);
    skull.scale.set(1.16, 0.94, 1);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.58, 44, 32), visorMat);
    visor.scale.set(1.08, 0.8, 0.55);
    visor.position.z = 0.42;
    this.head.add(skull, visor);

    for (const side of [-1, 1]) {
      // round glowing eyes with a small highlight
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.095, 20, 16), cyan);
      eye.scale.set(1, 1, 0.35);
      eye.position.set(side * 0.23, 0.03, 0.74);
      const shine = new THREE.Mesh(
        new THREE.SphereGeometry(0.024, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
      );
      shine.position.set(side * 0.23 - 0.03, 0.08, 0.775);
      this.eyes.push(eye);

      const glow = glowSprite(glowTexture, 0x22d3ee, 0.55, 0.6);
      glow.position.set(side * 0.23, 0.03, 0.78);
      this.eyeGlows.push(glow);

      // ear pod: dark disc with a glowing cyan ring
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 32), dark);
      pod.rotation.z = Math.PI / 2;
      pod.position.set(side * 0.84, 0.02, 0);
      const podRing = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.022, 12, 40), cyan);
      podRing.rotation.y = Math.PI / 2;
      podRing.position.set(side * 0.93, 0.02, 0);
      const podGlow = glowSprite(glowTexture, 0x22d3ee, 0.4, 0.5);
      podGlow.position.set(side * 0.96, 0.02, 0);
      this.head.add(eye, shine, glow, pod, podRing, podGlow);
      for (const obj of [eye, shine, glow]) {
        this.eyeRig.push({ obj, x: obj.position.x, y: obj.position.y });
      }
    }

    this.smile = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 10, 24, Math.PI), cyan);
    this.smile.rotation.z = Math.PI;
    this.smile.position.set(0, -0.15, 0.74);
    this.head.add(this.smile);
    this.eyeRig.push({ obj: this.smile, x: 0, y: this.smile.position.y });

    // small button on top of the head
    const topButton = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), shell);
    topButton.scale.set(1.5, 0.45, 1.5);
    topButton.position.set(0.4, 0.63, 0.18);
    topButton.rotation.z = -0.4;
    this.head.add(topButton);
    this.object.add(this.head);

    // light from the laptop screen washing up over the chest and chin
    const screenLight = new THREE.PointLight(0x38bdf8, 5, 5);
    screenLight.position.set(0, -0.4, 1.2);
    this.object.add(screenLight);

    if (withLaptop) this.buildDesk(dark, logoTexture, glowTexture);

    this.pickables.push(skull, visor, this.torso);
    this.object.userData.module = "AIRobot";
    this.solveArms(0, 0, true);
  }

  private buildDesk(
    dark: THREE.Material,
    logoTexture: THREE.Texture,
    glowTexture: THREE.Texture
  ): void {
    // light lavender desk top
    const deskTop = new THREE.Mesh(
      new RoundedBoxGeometry(4.8, 0.14, 2.0, 4, 0.05),
      new THREE.MeshPhysicalMaterial({
        color: 0xdfe2fc,
        roughness: 0.35,
        metalness: 0.1,
        clearcoat: 0.6,
      })
    );
    deskTop.position.set(0, -1.38, 0.35);
    this.object.add(deskTop);

    const laptop = new THREE.Group();
    laptop.position.set(-0.3, -1.29, 0.95);
    laptop.rotation.y = -0.42;
    laptop.scale.setScalar(0.88);

    const silver = new THREE.MeshPhysicalMaterial({
      color: 0xd5d9ef,
      roughness: 0.3,
      metalness: 0.8,
      clearcoat: 0.6,
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 1.15), silver);
    base.position.set(0, 0, -0.575);
    const keys = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.6), dark);
    keys.rotation.x = -Math.PI / 2;
    keys.position.set(0, 0.032, -0.6);
    laptop.add(base, keys);

    const hinge = new THREE.Group();
    hinge.position.set(0, 0.03, 0);
    hinge.rotation.x = 0.2;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.9, 0.05), silver);
    lid.position.y = 0.45;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.27, 0.025, 12, 48),
      new THREE.MeshBasicMaterial({ color: 0x4be3ff, toneMapped: false })
    );
    ring.position.set(0, 0.45, 0.03);
    const mark = new THREE.Mesh(
      new THREE.PlaneGeometry(0.4, 0.4),
      new THREE.MeshBasicMaterial({
        map: logoTexture,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      })
    );
    mark.position.set(0, 0.45, 0.03);
    const halo = glowSprite(glowTexture, 0x22d3ee, 1.1, 0.55);
    halo.position.set(0, 0.45, 0.04);
    hinge.add(lid, ring, mark, halo);
    laptop.add(hinge);
    this.object.add(laptop);

    // hands rest on the keyboard: convert two keyboard points into the robot's space
    laptop.updateMatrix();
    const left = new THREE.Vector3(-0.42, 0.1, -0.5).applyMatrix4(laptop.matrix);
    const right = new THREE.Vector3(0.42, 0.1, -0.5).applyMatrix4(laptop.matrix);
    this.arms[0].rest.copy(left);
    this.arms[1].rest.copy(right);

    this.buildProps(dark);
  }

  /** A plant, a mug and a phone on the desk. */
  private buildProps(dark: THREE.Material): void {
    const deskY = -1.31;
    const white = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.3,
      clearcoat: 0.6,
    });

    const plant = new THREE.Group();
    plant.position.set(-1.95, deskY, 0.1);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.26, 24), white);
    pot.position.y = 0.13;
    plant.add(pot);
    const leafMats = [0x84cc16, 0x4ade80].map(
      (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.5 })
    );
    for (let i = 0; i < 7; i += 1) {
      const pivot = new THREE.Group();
      pivot.position.y = 0.25;
      pivot.rotation.y = (i / 7) * Math.PI * 2;
      const tilt = new THREE.Group();
      tilt.rotation.z = 0.35 + (i % 3) * 0.22;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), leafMats[i % 2]);
      leaf.scale.set(0.5, 2.3, 0.16);
      leaf.position.y = 0.2;
      tilt.add(leaf);
      pivot.add(tilt);
      plant.add(pivot);
    }

    const mug = new THREE.Group();
    mug.position.set(1.95, deskY, 0.55);
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.14, 0.3, 28),
      new THREE.MeshPhysicalMaterial({ color: 0x3b82f6, roughness: 0.3, clearcoat: 0.8 })
    );
    cup.position.y = 0.15;
    const coffee = new THREE.Mesh(
      new THREE.CircleGeometry(0.13, 24),
      new THREE.MeshStandardMaterial({ color: 0x3b1f0e, roughness: 0.4 })
    );
    coffee.rotation.x = -Math.PI / 2;
    coffee.position.y = 0.285;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 10, 24), cup.material);
    handle.position.set(0.17, 0.15, 0);
    mug.add(cup, coffee, handle);

    const phone = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.025, 0.27), dark);
    phone.position.set(1.2, deskY + 0.013, 1.05);
    phone.rotation.y = -0.35;

    this.object.add(plant, mug, phone);
  }

  /** Triggers the friendly wave. */
  wave(): void {
    this.waveLeft = WAVE_DURATION;
  }

  private solveArms(time: number, waveBlend: number, still = false): void {
    for (const arm of this.arms) {
      const stroke = still ? 0 : Math.sin(time * 9 + (arm.side === 1 ? 0 : 1.7)) * 0.035;
      tmpTarget.copy(arm.rest);
      tmpTarget.y += Math.max(0, stroke);
      if (arm.side === 1 && waveBlend > 0) {
        this.waveTarget.set(1.05 + Math.sin(time * 10) * 0.16, 0.5, 0.25);
        tmpTarget.lerp(this.waveTarget, waveBlend);
      }
      solveArm(arm, tmpTarget);
    }
  }

  update({ dt, time, pointer, reducedMotion }: FrameState): void {
    const motion = reducedMotion ? 0 : 1;

    // idle wave every so often
    if (!reducedMotion && time > this.nextAutoWave) {
      this.wave();
      this.nextAutoWave = time + 9 + Math.random() * 5;
    }
    this.waveLeft = Math.max(0, this.waveLeft - dt);
    this.waveBlend = damp(this.waveBlend, this.waveLeft > 0 ? 1 : 0, 6, dt);

    // breathe
    this.torso.scale.y = 1.12 * (1 + Math.sin(time * 1.6) * 0.012 * motion);

    // head follows the pointer, with a slow idle sway
    this.lookX = damp(this.lookX, pointer.x * 0.55 * motion, 5, dt);
    this.lookY = damp(this.lookY, -pointer.y * 0.32 * motion, 5, dt);
    this.head.rotation.y = this.lookX + Math.sin(time * 0.6) * 0.06 * motion;
    this.head.rotation.x = this.lookY + Math.sin(time * 0.8 + 1) * 0.03 * motion;
    this.head.rotation.z = Math.sin(time * 0.5) * 0.025 * motion + this.waveBlend * 0.1;

    // eyes and smile slide across the visor toward the cursor, on top of the head turn
    for (const { obj, x, y } of this.eyeRig) {
      obj.position.x = x + this.lookX * 0.14;
      obj.position.y = y + this.lookY * 0.12;
    }

    // blink
    if (!reducedMotion) {
      if (this.blinkLeft > 0) this.blinkLeft -= dt;
      else if (time > this.nextBlink) {
        this.blinkLeft = 0.13;
        this.nextBlink = time + 2.5 + Math.random() * 3;
      }
    }
    const blink = this.blinkLeft > 0 ? 0.12 : 1;
    for (const eye of this.eyes) {
      eye.scale.y = damp(eye.scale.y, blink * (1 + this.waveBlend * 0.15), 30, dt);
    }
    const pulse = 0.55 + Math.sin(time * 2.4) * 0.12 * motion + this.waveBlend * 0.2;
    for (const glow of this.eyeGlows) glow.material.opacity = pulse;
    this.smile.scale.setScalar(1 + this.waveBlend * 0.25);

    this.solveArms(time * motion, this.waveBlend);
  }
}
