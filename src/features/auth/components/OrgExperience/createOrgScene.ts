import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  createGlowTexture,
  createLogoTexture,
} from "@/features/candidate/components/AIExperience/scene/textures";
import logoUrl from "@/assets/favicon.svg";

export interface OrgSceneOptions {
  container: HTMLElement;
  reducedMotion: boolean;
}

export interface OrgScene {
  setReducedMotion(value: boolean): void;
  dispose(): void;
}

const FOV = 32;
const TAN_HALF_FOV = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const FONT = '"Inter", "Segoe UI", system-ui, sans-serif';
const ORBIT_RX = 2.75;
const ORBIT_RZ = 1.5;
const ORBIT_SPEED = 0.12;
const VIOLET = 0x8b5cf6;
const CYAN = 0x22d3ee;

/* ----------------------------- canvas textures ----------------------------- */

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas context unavailable");
  return [canvas, ctx];
}

function toTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/**
 * The laptop screen: a modern dark interview dashboard with a slim sidebar, a SoftSuave header,
 * a video-call tile with controls, side widgets and an activity chart. Purely illustrative, so it
 * carries no figures. The REC dot and the logo mark are separate meshes laid over it.
 */
function createScreenTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(640, 392);
  const W = 640;
  const H = 392;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#0b1033");
  bg.addColorStop(0.55, "#1b1560");
  bg.addColorStop(1, "#2a1a78");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const aura = ctx.createRadialGradient(470, 80, 10, 470, 80, 280);
  aura.addColorStop(0, "rgba(56, 189, 248, 0.28)");
  aura.addColorStop(1, "rgba(56, 189, 248, 0)");
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, W, H);

  // sidebar with icon tiles (the logo sits on the first one)
  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  ctx.fillRect(0, 0, 72, H);
  ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
  ctx.fillRect(72, 0, 1, H);
  for (let k = 0; k < 4; k += 1) {
    const y = 96 + k * 54;
    if (k === 0) {
      const act = ctx.createLinearGradient(16, y, 56, y + 40);
      act.addColorStop(0, "#6366f1");
      act.addColorStop(1, "#06b6d4");
      ctx.fillStyle = act;
    } else {
      ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
    }
    rr(ctx, 16, y, 40, 40, 12);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    rr(ctx, 28, y + 14, 16, 4, 2);
    ctx.fill();
    rr(ctx, 28, y + 22, 10, 4, 2);
    ctx.fill();
  }

  // header: wordmark, search pill, REC pill, avatar
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 24px ${FONT}`;
  ctx.fillText("SoftSuave", 92, 40);
  ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
  ctx.font = `500 13px ${FONT}`;
  ctx.fillText("Interview Hub", 200, 42);
  ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
  rr(ctx, 292, 26, 150, 28, 14);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
  rr(ctx, 312, 38, 70, 5, 2.5);
  ctx.fill();
  ctx.fillStyle = "rgba(239, 68, 68, 0.2)";
  rr(ctx, 456, 24, 130, 32, 16);
  ctx.fill();
  ctx.fillStyle = "#fecaca";
  ctx.font = `700 13px ${FONT}`;
  ctx.fillText("REC  00:24:18", 504, 41);
  const av = ctx.createLinearGradient(596, 24, 628, 56);
  av.addColorStop(0, "#f472b6");
  av.addColorStop(1, "#8b5cf6");
  ctx.fillStyle = av;
  ctx.beginPath();
  ctx.arc(610, 40, 14, 0, Math.PI * 2);
  ctx.fill();

  // video tile
  const tile = ctx.createLinearGradient(92, 76, 400, 300);
  tile.addColorStop(0, "#4f46e5");
  tile.addColorStop(0.55, "#7c3aed");
  tile.addColorStop(1, "#0891b2");
  ctx.fillStyle = tile;
  rr(ctx, 92, 76, 308, 224, 20);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.beginPath();
  ctx.arc(246, 156, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(246, 262, 62, 56, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = "rgba(8, 8, 40, 0.45)";
  rr(ctx, 106, 266, 104, 22, 11);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
  rr(ctx, 118, 274, 60, 6, 3);
  ctx.fill();
  for (const [cx, color] of [
    [302, "rgba(255,255,255,0.28)"],
    [336, "rgba(255,255,255,0.28)"],
    [370, "#ef4444"],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, 277, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // participants widget
  ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
  rr(ctx, 414, 76, 210, 96, 18);
  ctx.fill();
  ["#f472b6", "#60a5fa", "#34d399", "#fbbf24"].forEach((c, k) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(442 + k * 28, 108, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#1b1560";
    ctx.lineWidth = 3;
    ctx.stroke();
  });
  ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
  rr(ctx, 430, 138, 120, 7, 3.5);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
  rr(ctx, 430, 154, 80, 6, 3);
  ctx.fill();

  // checklist widget
  ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
  rr(ctx, 414, 184, 210, 116, 18);
  ctx.fill();
  for (let k = 0; k < 3; k += 1) {
    const y = 198 + k * 32;
    ctx.fillStyle = k < 2 ? "#10b981" : "#f59e0b";
    rr(ctx, 430, y, 20, 20, 6);
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(434, y + 10);
    ctx.lineTo(438, y + 14);
    ctx.lineTo(445, y + 6);
    ctx.stroke();
    ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
    rr(ctx, 460, y + 3, 130 - k * 24, 6, 3);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    rr(ctx, 460, y + 13, 90 - k * 10, 5, 2.5);
    ctx.fill();
  }

  // activity chart
  ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
  rr(ctx, 92, 312, 532, 62, 16);
  ctx.fill();
  const points = [0.55, 0.4, 0.62, 0.35, 0.5, 0.25, 0.45, 0.2, 0.38, 0.15];
  const px = (k: number): number => 110 + (k / (points.length - 1)) * 496;
  const py = (v: number): number => 322 + v * 44;
  ctx.beginPath();
  ctx.moveTo(px(0), 368);
  points.forEach((v, k) => ctx.lineTo(px(k), py(v)));
  ctx.lineTo(px(points.length - 1), 368);
  ctx.closePath();
  const fillG = ctx.createLinearGradient(0, 322, 0, 372);
  fillG.addColorStop(0, "rgba(99, 102, 241, 0.5)");
  fillG.addColorStop(1, "rgba(99, 102, 241, 0)");
  ctx.fillStyle = fillG;
  ctx.fill();
  ctx.beginPath();
  points.forEach((v, k) => (k === 0 ? ctx.moveTo(px(k), py(v)) : ctx.lineTo(px(k), py(v))));
  const lineG = ctx.createLinearGradient(110, 0, 606, 0);
  lineG.addColorStop(0, "#22d3ee");
  lineG.addColorStop(1, "#a855f7");
  ctx.strokeStyle = lineG;
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.stroke();
  return toTexture(canvas);
}

/** Frosted-glass calendar with booked days and a "Schedule Interview" button. */
function createCalendarTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(540, 400);
  // glass slab
  ctx.save();
  ctx.shadowColor = "rgba(99, 102, 241, 0.45)";
  ctx.shadowBlur = 26;
  ctx.fillStyle = "rgba(255,255,255,0.78)";
  rr(ctx, 24, 20, 492, 350, 28);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "rgba(165, 180, 252, 0.9)";
  ctx.lineWidth = 3;
  rr(ctx, 24, 20, 492, 350, 28);
  ctx.stroke();

  const days = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#64748b";
  ctx.font = `600 17px ${FONT}`;
  days.forEach((d, c) => ctx.fillText(d, 76 + c * 64, 56));

  const booked = new Map<number, string>([
    [6, "#2563eb"],
    [7, "#2563eb"],
    [8, "#2563eb"],
    [9, "#10b981"],
    [10, "#10b981"],
    [13, "#2563eb"],
    [14, "#10b981"],
    [15, "#10b981"],
    [16, "#10b981"],
  ]);
  for (let n = 1; n <= 28; n += 1) {
    const idx = n + 2; // month starts on a Tuesday
    const col = idx % 7;
    const row = Math.floor(idx / 7);
    const cx = 76 + col * 64;
    const cy = 100 + row * 46;
    const color = booked.get(n);
    if (color) {
      ctx.fillStyle = color;
      rr(ctx, cx - 22, cy - 18, 44, 36, 11);
      ctx.fill();
    }
    ctx.fillStyle = color ? "#fff" : "#475569";
    ctx.font = `${color ? 700 : 500} 18px ${FONT}`;
    ctx.fillText(String(n), cx, cy);
  }

  // call-to-action
  ctx.save();
  ctx.shadowColor = "rgba(37, 99, 235, 0.8)";
  ctx.shadowBlur = 18;
  const btn = ctx.createLinearGradient(250, 0, 500, 0);
  btn.addColorStop(0, "#3b82f6");
  btn.addColorStop(1, "#4f46e5");
  ctx.fillStyle = btn;
  rr(ctx, 262, 318, 232, 40, 12);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#fff";
  ctx.font = `700 17px ${FONT}`;
  ctx.fillText("Schedule Interview", 378, 339);
  return toTexture(canvas);
}

/** A candidate card: avatar, name, role, placeholder lines and skill chips. */
function createProfileTexture(name: string, role: string, hueA: string, hueB: string) {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.save();
  ctx.shadowColor = "rgba(79, 70, 229, 0.35)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = "rgba(255,255,255,0.97)";
  rr(ctx, 22, 18, 468, 204, 26);
  ctx.fill();
  ctx.restore();

  const g = ctx.createLinearGradient(46, 40, 126, 120);
  g.addColorStop(0, hueA);
  g.addColorStop(1, hueB);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(88, 78, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = `800 36px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(name.charAt(0), 88, 80);

  ctx.textAlign = "left";
  ctx.fillStyle = "#0f172a";
  ctx.font = `800 31px ${FONT}`;
  ctx.fillText(name, 146, 62);
  ctx.fillStyle = "#64748b";
  ctx.font = `500 22px ${FONT}`;
  ctx.fillText(role, 146, 98);

  ctx.fillStyle = "#e2e8f0";
  rr(ctx, 50, 138, 400, 11, 5.5);
  ctx.fill();
  rr(ctx, 50, 162, 300, 11, 5.5);
  ctx.fill();
  for (let k = 0; k < 3; k += 1) {
    ctx.fillStyle = ["#ddd6fe", "#c7d2fe", "#bae6fd"][k] ?? "#ddd6fe";
    rr(ctx, 50 + k * 50, 186, 40, 22, 8);
    ctx.fill();
  }
  return toTexture(canvas);
}

/** Phone screen: a muted chat with a "Confirmed!" card on top. */
function createPhoneTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = "#f4f6ff";
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = "#e2e8f0";
  rr(ctx, 24, 70, 140, 14, 7);
  ctx.fill();
  rr(ctx, 24, 96, 200, 12, 6);
  ctx.fill();
  ctx.fillStyle = "#34d399";
  rr(ctx, 130, 130, 100, 24, 12);
  ctx.fill();

  ctx.save();
  ctx.shadowColor = "rgba(30, 41, 59, 0.25)";
  ctx.shadowBlur = 20;
  ctx.fillStyle = "#fff";
  rr(ctx, 26, 176, 204, 150, 20);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#10b981";
  ctx.beginPath();
  ctx.arc(128, 226, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(114, 226);
  ctx.lineTo(124, 237);
  ctx.lineTo(144, 214);
  ctx.stroke();
  ctx.fillStyle = "#0f172a";
  ctx.font = `700 26px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Confirmed!", 128, 286);

  ctx.fillStyle = "#e2e8f0";
  rr(ctx, 30, 350, 196, 12, 6);
  ctx.fill();
  rr(ctx, 30, 374, 150, 12, 6);
  ctx.fill();
  ctx.fillStyle = "#3b82f6";
  rr(ctx, 24, 430, 208, 40, 12);
  ctx.fill();
  return toTexture(canvas);
}

/** Keyboard keys for the laptop deck. */
function createKeyboardTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 232);
  ctx.fillStyle = "#1c2150";
  ctx.fillRect(0, 0, 512, 232);
  ctx.fillStyle = "#303772";
  for (let r = 0; r < 5; r += 1) {
    for (let c = 0; c < 14; c += 1) {
      rr(ctx, 12 + c * 35.5, 12 + r * 41, 31, 34, 5);
      ctx.fill();
    }
  }
  return toTexture(canvas);
}

type ChipKind = "clock" | "check";

/** A small rounded-square icon chip (clock or tick). */
function createChipTexture(kind: ChipKind): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.save();
  ctx.shadowColor = "rgba(79, 70, 229, 0.4)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = kind === "clock" ? "#ffffff" : "#34d399";
  rr(ctx, 14, 12, 100, 100, 26);
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (kind === "clock") {
    ctx.strokeStyle = "#3b5bdb";
    ctx.beginPath();
    ctx.arc(64, 62, 29, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(64, 46);
    ctx.lineTo(64, 62);
    ctx.lineTo(76, 70);
    ctx.stroke();
  } else {
    ctx.strokeStyle = "#fff";
    ctx.beginPath();
    ctx.moveTo(44, 64);
    ctx.lineTo(58, 78);
    ctx.lineTo(86, 46);
    ctx.stroke();
  }
  return toTexture(canvas);
}

/* ------------------------------- scene objects ------------------------------ */

interface Orbiter {
  group: THREE.Group;
  plane: THREE.Mesh;
  angle: number;
  baseY: number;
  phase: number;
  roll: number;
}

function disposeMaterial(material: THREE.Material): void {
  for (const value of Object.values(material)) {
    if (value instanceof THREE.Texture) value.dispose();
  }
  material.dispose();
}

function disposeTree(root: THREE.Object3D): void {
  root.traverse((node) => {
    const item = node as THREE.Mesh;
    item.geometry?.dispose();
    const { material } = item;
    if (Array.isArray(material)) material.forEach(disposeMaterial);
    else if (material) disposeMaterial(material);
  });
}

/**
 * Builds the interview-management scene inside `container`: a laptop on a white desk with a glass
 * scheduling calendar floating behind it, a phone showing a confirmed interview, candidate
 * cards and clock / tick chips circling the laptop, a succulent and a pen pot. Throws if WebGL is
 * unavailable. `dispose()` releases every listener and GPU resource.
 */
export function createOrgScene({ container, reducedMotion: initialReduced }: OrgSceneOptions) {
  let reducedMotion = initialReduced;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.style.display = "block";
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);

  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(room, 0.04).texture;
  scene.environment = environment;
  scene.environmentIntensity = 0.75;
  room.dispose();
  pmrem.dispose();

  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(-3, 5, 6);
  const violetLight = new THREE.PointLight(VIOLET, 22, 14);
  violetLight.position.set(3.2, 1.5, 2.5);
  const blueLight = new THREE.PointLight(0x3b82f6, 20, 12);
  blueLight.position.set(-3, 0, 3);
  scene.add(new THREE.AmbientLight(0xa5b4ff, 0.7), key, violetLight, blueLight);

  const glowTexture = createGlowTexture();
  const textures: THREE.Texture[] = [glowTexture];
  const track = <T extends THREE.Texture>(tex: T): T => {
    textures.push(tex);
    return tex;
  };

  const world = new THREE.Group();
  scene.add(world);

  const glowSprite = (color: number, opacity: number): THREE.Sprite =>
    new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color,
        opacity,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
  const texturedPlane = (
    tex: THREE.Texture,
    w: number,
    h: number,
    opts: { transparent?: boolean } = {}
  ): THREE.Mesh =>
    new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: opts.transparent ?? true,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      })
    );

  // ---- desk ----
  const deskTop = -1.44;
  const desk = new THREE.Mesh(
    new RoundedBoxGeometry(6.4, 0.22, 3.1, 4, 0.06),
    new THREE.MeshPhysicalMaterial({
      color: 0xf5f6ff,
      roughness: 0.4,
      metalness: 0.05,
      clearcoat: 0.5,
    })
  );
  desk.position.set(0, deskTop - 0.11, 0.2);
  const deskGlow = glowSprite(0x6d7cff, 0.55);
  deskGlow.scale.set(9, 3, 1);
  deskGlow.position.set(0, deskTop - 0.2, 0.3);
  world.add(deskGlow, desk);

  // ---- laptop ----
  const silver = new THREE.MeshPhysicalMaterial({
    color: 0xd5d9ef,
    metalness: 0.75,
    roughness: 0.3,
    clearcoat: 0.6,
  });
  const frame = new THREE.MeshStandardMaterial({
    color: 0x151a45,
    metalness: 0.5,
    roughness: 0.35,
  });
  const laptop = new THREE.Group();
  laptop.position.set(-0.25, deskTop, 0.1);
  const keyboardBase = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.09, 2.1), silver);
  keyboardBase.position.set(0, 0.045, 0.4);
  const keys = texturedPlane(track(createKeyboardTexture()), 2.9, 1.3, { transparent: false });
  keys.rotation.x = -Math.PI / 2;
  keys.position.set(0, 0.095, 0.2);

  const lid = new THREE.Group();
  lid.position.set(0, 0.09, -0.62);
  lid.rotation.x = -0.22;
  const lidBody = new THREE.Mesh(new THREE.BoxGeometry(3.3, 2.1, 0.08), frame);
  lidBody.position.y = 1.05;
  const screen = texturedPlane(track(createScreenTexture()), 3.0, 1.84, { transparent: false });
  screen.position.set(0, 1.05, 0.045);

  // recording indicator and company logo, laid over the screen's header bar
  const recDot = new THREE.Mesh(
    new THREE.CircleGeometry(0.058, 24),
    new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false })
  );
  recDot.position.set(0.806, 1.05 + 0.7345, 0.052);
  const recGlow = glowSprite(0xff4d4d, 0.8);
  recGlow.scale.setScalar(0.36);
  recGlow.position.set(0.806, 1.05 + 0.7345, 0.07);
  const logo = texturedPlane(track(createLogoTexture(logoUrl)), 0.3, 0.3);
  logo.position.set(-1.3125, 1.05 + 0.7345, 0.052);
  lid.add(lidBody, screen, recDot, recGlow, logo);
  laptop.add(keyboardBase, keys, lid);
  world.add(laptop);

  // ---- glass calendar floating behind the laptop ----
  const calendar = new THREE.Group();
  calendar.position.set(1.35, 1.0, -1.7);
  calendar.rotation.y = -0.12;
  const calendarGlow = glowSprite(0x6366f1, 0.5);
  calendarGlow.scale.set(4.4, 3.4, 1);
  calendarGlow.position.z = -0.1;
  calendar.add(calendarGlow, texturedPlane(track(createCalendarTexture()), 3.7, 2.75));
  world.add(calendar);

  // ---- phone ----
  const phone = new THREE.Group();
  phone.position.set(-2.2, deskTop + 0.68, 1.15);
  phone.rotation.set(-0.12, 0.38, 0);
  const phoneBody = new THREE.Mesh(
    new RoundedBoxGeometry(0.78, 1.36, 0.09, 4, 0.1),
    new THREE.MeshPhysicalMaterial({
      color: 0x1e2a5a,
      metalness: 0.6,
      roughness: 0.3,
      clearcoat: 1,
    })
  );
  const phoneScreen = texturedPlane(track(createPhoneTexture()), 0.68, 1.26, {
    transparent: false,
  });
  phoneScreen.position.z = 0.048;
  phone.add(phoneBody, phoneScreen);
  world.add(phone);

  // ---- succulent and pen pot ----
  const white = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.3, clearcoat: 0.6 });
  const plant = new THREE.Group();
  plant.position.set(2.45, deskTop, 0.3);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.34, 28), white);
  pot.position.y = 0.17;
  plant.add(pot);
  const leafMats = [0x34d399, 0x2dd4bf, 0x6ee7b7].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.45 })
  );
  for (let ring = 0; ring < 2; ring += 1) {
    const count = ring === 0 ? 8 : 6;
    for (let i = 0; i < count; i += 1) {
      const pivot = new THREE.Group();
      pivot.position.y = 0.33 + ring * 0.04;
      pivot.rotation.y = (i / count) * Math.PI * 2 + ring * 0.4;
      const tilt = new THREE.Group();
      tilt.rotation.z = ring === 0 ? 1.0 : 0.5;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), leafMats[(i + ring) % 3]);
      leaf.scale.set(0.45, 1.7, 0.32);
      leaf.position.y = 0.15;
      tilt.add(leaf);
      pivot.add(tilt);
      plant.add(pivot);
    }
  }
  const penPot = new THREE.Group();
  penPot.position.set(3.0, deskTop, -0.1);
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.2, 0.5, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      wireframe: true,
      transparent: true,
      opacity: 0.7,
    })
  );
  mesh.position.y = 0.25;
  penPot.add(mesh);
  [
    { x: -0.06, tilt: 0.28, color: 0x4f46e5 },
    { x: 0.06, tilt: -0.2, color: 0x0f172a },
    { x: 0.0, tilt: 0.06, color: 0x7c3aed },
  ].forEach((pen) => {
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.75, 8),
      new THREE.MeshStandardMaterial({ color: pen.color, roughness: 0.4 })
    );
    stick.position.set(pen.x, 0.42, 0);
    stick.rotation.z = pen.tilt;
    penPot.add(stick);
  });
  world.add(plant, penPot);

  // ---- candidate cards and chips that circle the laptop ----
  const orbiters: Orbiter[] = [];
  const addOrbiter = (
    tex: THREE.Texture,
    w: number,
    h: number,
    angle: number,
    baseY: number,
    phase: number,
    roll: number
  ): void => {
    const group = new THREE.Group();
    const plane = texturedPlane(tex, w, h);
    group.add(plane);
    world.add(group);
    orbiters.push({ group, plane, angle, baseY, phase, roll });
  };
  const cards: [string, string, string, string, number, number][] = [
    ["Sarah Chen", "Product Manager", "#f472b6", "#a855f7", Math.PI * 0.96, 0],
    ["David Lee", "Software Engineer", "#60a5fa", "#4f46e5", Math.PI * 1.72, 2.1],
    ["Maria Rodriguez", "UX Designer", "#34d399", "#0ea5e9", Math.PI * 0.3, 4.2],
  ];
  for (const [name, role, a, b, angle, phase] of cards) {
    addOrbiter(track(createProfileTexture(name, role, a, b)), 2.1, 1.05, angle, 0.95, phase, 0.04);
  }
  const clock = track(createChipTexture("clock"));
  const tick = track(createChipTexture("check"));
  addOrbiter(clock, 0.6, 0.6, Math.PI * 1.3, 1.2, 1.1, -0.12);
  addOrbiter(tick, 0.54, 0.54, Math.PI * 1.98, 1.1, 3.1, 0.1);
  addOrbiter(clock, 0.54, 0.54, Math.PI * 0.62, 0.8, 5.0, 0.12);
  addOrbiter(tick, 0.48, 0.48, Math.PI * 0.05, 1.3, 2.4, -0.1);

  // ---- sparkles ----
  const COUNT = 90;
  const positions = new Float32Array(COUNT * 3);
  const colors = new Float32Array(COUNT * 3);
  const speeds = new Float32Array(COUNT);
  const tint = new THREE.Color();
  for (let i = 0; i < COUNT; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 8;
    positions[i * 3 + 1] = -1.2 + Math.random() * 4.2;
    positions[i * 3 + 2] = -1.5 + Math.random() * 3;
    speeds[i] = 0.08 + Math.random() * 0.16;
    tint.set(Math.random() > 0.5 ? CYAN : VIOLET);
    colors.set([tint.r, tint.g, tint.b], i * 3);
  }
  const sparkGeometry = new THREE.BufferGeometry();
  sparkGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  sparkGeometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const sparkles = new THREE.Points(
    sparkGeometry,
    new THREE.PointsMaterial({
      map: glowTexture,
      size: 0.12,
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  world.add(sparkles);

  // ---- sizing ----
  const fitWidth = 7.4;
  const fitHeight = 4.4;
  const lookTarget = new THREE.Vector3(0, 0.1, 0);
  const resize = (): void => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    camera.aspect = w / h;
    camera.userData.distance = Math.max(
      fitHeight / 2 / TAN_HALF_FOV,
      fitWidth / 2 / (TAN_HALF_FOV * camera.aspect)
    );
    camera.updateProjectionMatrix();
    if (reducedMotion) renderFrame(0);
  };

  // ---- pointer parallax ----
  const pointerTarget = new THREE.Vector2();
  const pointer = { x: 0, y: 0 };
  const onPointerMove = (e: PointerEvent): void => {
    pointerTarget.set(
      THREE.MathUtils.clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1),
      THREE.MathUtils.clamp((e.clientY / window.innerHeight) * 2 - 1, -1, 1)
    );
    if (reducedMotion) renderFrame(0);
  };

  // ---- frame loop ----
  let elapsed = 0;
  let last = performance.now();

  function renderFrame(dtRaw: number): void {
    const dt = Math.min(dtRaw, 0.05);
    elapsed += dt;
    const t = elapsed;
    const k = 1 - Math.exp(-4 * dt);
    pointer.x += (pointerTarget.x - pointer.x) * k;
    pointer.y += (pointerTarget.y - pointer.y) * k;
    const m = reducedMotion ? 0 : 1;

    // laptop turns a touch with the pointer; the calendar floats in front of it
    laptop.rotation.y = pointer.x * 0.1 * m;
    calendar.position.y = 1.0 + Math.sin(t * 1.1) * 0.07 * m;
    calendar.rotation.y = -0.12 + pointer.x * 0.1 * m;
    phone.position.y = deskTop + 0.68 + Math.sin(t * 1.3 + 1) * 0.03 * m;

    // recording indicator blinks
    const blink = reducedMotion ? 1 : 0.55 + 0.45 * Math.sin(t * 4.2);
    recDot.scale.setScalar(0.85 + 0.25 * blink);
    (recGlow.material as THREE.SpriteMaterial).opacity = 0.25 + 0.65 * blink;

    // cards and chips circle the laptop; the ones in front are lower, larger and brighter
    for (const o of orbiters) {
      const a = o.angle + t * ORBIT_SPEED * 2 * m;
      const front = 0.5 + 0.5 * Math.sin(a);
      o.group.position.set(
        Math.cos(a) * ORBIT_RX,
        o.baseY - Math.sin(a) * 0.45 + Math.sin(t * 1.2 + o.phase) * 0.06 * m,
        Math.sin(a) * ORBIT_RZ
      );
      o.group.rotation.z = o.roll + Math.sin(t * 0.6 + o.phase) * 0.03 * m;
      o.group.scale.setScalar(0.78 + 0.34 * front);
      (o.plane.material as THREE.MeshBasicMaterial).opacity = 0.7 + 0.3 * front;
    }

    // sparkles drift upward and wrap
    const attr = sparkGeometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < COUNT; i += 1) {
      let y = attr.getY(i) + (speeds[i] ?? 0.1) * dt * m;
      if (y > 3) y = -1.2;
      attr.setY(i, y);
    }
    attr.needsUpdate = true;

    camera.position.set(
      pointer.x * 0.35 * m,
      0.7 - pointer.y * 0.18 * m,
      camera.userData.distance ?? 10
    );
    camera.lookAt(lookTarget);
    renderer.render(scene, camera);
  }

  const loop = (): void => {
    const now = performance.now();
    renderFrame((now - last) / 1000);
    last = now;
  };

  let visible = !document.hidden;
  let inView = true;
  const sync = (): void => {
    if (visible && inView && !reducedMotion) {
      last = performance.now();
      renderer.setAnimationLoop(loop);
    } else {
      renderer.setAnimationLoop(null);
    }
  };
  const onVisibility = (): void => {
    visible = !document.hidden;
    sync();
  };

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);
  const intersection = new IntersectionObserver(([entry]) => {
    inView = entry?.isIntersecting ?? true;
    sync();
  });
  intersection.observe(container);
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  document.addEventListener("visibilitychange", onVisibility);

  resize();
  renderFrame(0);
  sync();

  let disposed = false;
  return {
    setReducedMotion(value: boolean): void {
      reducedMotion = value;
      sync();
      if (value) renderFrame(0);
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect();
      intersection.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", onVisibility);
      disposeTree(scene);
      textures.forEach((tx) => tx.dispose());
      environment.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  } satisfies OrgScene;
}
