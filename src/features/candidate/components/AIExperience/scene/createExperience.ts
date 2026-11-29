import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { AIRobot } from "./AIRobot";
import { AIGlobeHologram, HolographicPanel, type PanelPlacement } from "./HolographicPanel";
import { OrbitalEffects } from "./OrbitalEffects";
import logoUrl from "@/assets/favicon.svg";
import { createGlowTexture, createLogoTexture, type PanelSpec } from "./textures";
import type { ExperienceVariant, FrameState, SceneModule } from "./types";

export interface ExperienceOptions {
  container: HTMLElement;
  variant: ExperienceVariant;
  reducedMotion: boolean;
}

export interface Experience {
  setReducedMotion(value: boolean): void;
  dispose(): void;
}

const FOV = 32;
const TAN_HALF_FOV = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

/** Items evenly spaced round the orbit (60 degrees apart), at staggered heights. */
const PANELS: { spec: PanelSpec; placement: PanelPlacement }[] = [
  {
    spec: { title: "Smart Assessments", icon: "check", width: 2.2, height: 0.72 },
    placement: { angle: Math.PI, y: 0.45, phase: 0, parallax: 1 },
  },
  {
    spec: { title: "AI-Powered Insights", icon: "insights", width: 2.2, height: 0.72 },
    placement: { angle: (2 * Math.PI) / 3, y: 0.0, phase: 1.3, parallax: 1.2 },
  },
  {
    spec: { title: "Your Career Growth", icon: "growth", width: 2.2, height: 0.72 },
    placement: { angle: (4 * Math.PI) / 3, y: -0.35, phase: 2.4, parallax: 0.9 },
  },
  {
    spec: { title: "Build Your Future", icon: "chart", width: 1.5, height: 1.4 },
    placement: { angle: (5 * Math.PI) / 3, y: 0.3, phase: 3.1, parallax: 0.7 },
  },
  {
    spec: { title: "Join Our Talented Team", icon: "team", width: 1.65, height: 1.25 },
    placement: { angle: 0, y: 0.1, phase: 4.2, parallax: 1.1 },
  },
];
const GLOBE_PLACEMENT = { angle: Math.PI / 3, y: 0.0, phase: 1.7 };

function disposeMaterial(material: THREE.Material): void {
  for (const value of Object.values(material)) {
    if (value instanceof THREE.Texture) value.dispose();
  }
  material.dispose();
}

/** Releases every GPU resource owned by an object tree. */
function disposeTree(root: THREE.Object3D): void {
  root.traverse((node) => {
    const renderable = node as THREE.Mesh;
    renderable.geometry?.dispose();
    const { material } = renderable;
    if (Array.isArray(material)) material.forEach(disposeMaterial);
    else if (material) disposeMaterial(material);
  });
}

/**
 * Builds the SoftSuave AI scene inside `container` and starts rendering. Throws if WebGL is
 * unavailable (the caller shows a static fallback). All listeners, observers and GPU resources are
 * released by `dispose()`.
 */
export function createExperience(options: ExperienceOptions): Experience {
  const { container } = options;
  const bust = options.variant === "bust";
  const head = options.variant === "head";
  const peek = options.variant === "peek" || bust || head;
  let reducedMotion = options.reducedMotion;

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.setAttribute("aria-hidden", "true");
  renderer.domElement.style.display = "block";
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);

  // image-based lighting for the glossy robot shell
  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(room, 0.04).texture;
  scene.environment = environment;
  scene.environmentIntensity = 0.55;
  room.dispose();
  pmrem.dispose();

  const key = new THREE.DirectionalLight(0xdbe7ff, 1.6);
  key.position.set(-3, 4, 6);
  const rimViolet = new THREE.PointLight(0x8b5cf6, 28, 14);
  rimViolet.position.set(3.2, 1.6, -2.5);
  const rimCyan = new THREE.PointLight(0x22d3ee, 22, 12);
  rimCyan.position.set(-3.2, 0.4, 2.5);
  scene.add(new THREE.AmbientLight(0x5b6bd6, 0.5), key, rimViolet, rimCyan);

  const glowTexture = createGlowTexture();
  const logoTexture = createLogoTexture(logoUrl);

  const robot = new AIRobot(glowTexture, logoTexture, { laptop: !peek });
  const modules: SceneModule[] = [robot];
  const panels: HolographicPanel[] = [];
  const chips: AIGlobeHologram[] = [];
  if (!peek) {
    modules.push(new OrbitalEffects(glowTexture, 3));
    for (const def of PANELS) panels.push(new HolographicPanel(def.spec, def.placement));
    chips.push(new AIGlobeHologram(glowTexture, GLOBE_PLACEMENT));
    modules.push(...panels, ...chips);
  }
  // the robot is the hero on the full layout: scale it up so it dominates the frame
  robot.object.scale.setScalar(peek ? 1 : 1.5);
  for (const m of modules) scene.add(m.object);

  // ---- sizing ----
  const fitWidth = bust ? 3.5 : head ? 2.7 : peek ? 2.6 : 11;
  const fitHeight = bust ? 3.3 : head ? 2.3 : peek ? 2.3 : 6;
  const resize = (): void => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, peek ? 2 : 1.75));
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    camera.aspect = w / h;
    const dist = Math.max(
      fitHeight / 2 / TAN_HALF_FOV,
      fitWidth / 2 / (TAN_HALF_FOV * camera.aspect)
    );
    camera.userData.distance = dist;
    // leave headroom for the headline on the full layout
    if (peek) camera.clearViewOffset();
    else camera.setViewOffset(w, h, 0, -h * 0.02, w, h);
    camera.updateProjectionMatrix();
    if (reducedMotion) renderFrame(0);
  };

  // ---- pointer ----
  const pointerTarget = new THREE.Vector2();
  const pointer = { x: 0, y: 0 };
  const ndc = new THREE.Vector2();
  const raycaster = new THREE.Raycaster();
  let hovered: HolographicPanel | null = null;
  let overRobot = false;

  const pickables = [...panels.map((p) => p.mesh), ...robot.pickables];
  const pick = (e: PointerEvent | MouseEvent): THREE.Intersection | undefined => {
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    return raycaster.intersectObjects(pickables, false)[0];
  };

  const onPointerMove = (e: PointerEvent): void => {
    pointerTarget.set(
      THREE.MathUtils.clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1),
      THREE.MathUtils.clamp((e.clientY / window.innerHeight) * 2 - 1, -1, 1)
    );
    if (!container.contains(e.target as Node)) {
      if (hovered || overRobot) clearHover();
      return;
    }
    const hit = pick(e);
    const panel = (hit?.object.userData.panel as HolographicPanel | undefined) ?? null;
    const robotHit = !!hit && !panel;
    if (panel !== hovered) {
      hovered?.setHover(false);
      panel?.setHover(true);
      hovered = panel;
    }
    if (robotHit !== overRobot) overRobot = robotHit;
    container.style.cursor = panel || robotHit ? "pointer" : "";
    if (reducedMotion) renderFrame(0);
  };
  const clearHover = (): void => {
    hovered?.setHover(false);
    hovered = null;
    overRobot = false;
    container.style.cursor = "";
    if (reducedMotion) renderFrame(0);
  };
  const onClick = (e: MouseEvent): void => {
    const hit = pick(e);
    if (hit && !hit.object.userData.panel) {
      robot.wave();
      if (reducedMotion) renderFrame(0);
    }
  };

  // ---- frame loop ----
  const lookTarget = new THREE.Vector3(0, bust ? 0.25 : head ? 0.5 : peek ? 0.85 : -0.3, 0);
  let elapsed = 0;
  let last = performance.now();

  function renderFrame(dtRaw: number): void {
    const dt = Math.min(dtRaw, 0.05);
    elapsed += dt;
    const k = 1 - Math.exp(-4 * dt);
    pointer.x += (pointerTarget.x - pointer.x) * k;
    pointer.y += (pointerTarget.y - pointer.y) * k;

    const frame: FrameState = { dt, time: elapsed, pointer, reducedMotion };
    for (const m of modules) m.update(frame);

    // camera drifts a little with the pointer, within tight bounds
    const dist = (camera.userData.distance as number) ?? 10;
    const m = reducedMotion ? 0 : 1;
    camera.position.set(
      pointer.x * (peek ? 0.12 : 0.45) * m,
      (peek ? lookTarget.y : 0.45) - pointer.y * 0.2 * m,
      dist
    );
    camera.lookAt(lookTarget);
    renderer.render(scene, camera);
  }

  const tick = (): void => {
    const now = performance.now();
    renderFrame((now - last) / 1000);
    last = now;
  };

  let visible = !document.hidden;
  let inView = true;
  const sync = (): void => {
    const shouldRun = visible && inView && !reducedMotion;
    if (shouldRun) {
      last = performance.now();
      renderer.setAnimationLoop(tick);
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
  container.addEventListener("click", onClick);
  container.addEventListener("pointerleave", clearHover);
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
      container.removeEventListener("click", onClick);
      container.removeEventListener("pointerleave", clearHover);
      document.removeEventListener("visibilitychange", onVisibility);
      panels.forEach((p) => p.dispose());
      chips.forEach((c) => c.dispose());
      disposeTree(scene);
      glowTexture.dispose();
      logoTexture.dispose();
      environment.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
