import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import * as THREE from "three";

/**
 * Login hero animation (Three.js, transparent layer over the photo):
 *  - a whirl of light strands orbiting the boy's waist. Each strand is a bright head trailing a long
 *    fading tail; the tails braid and fan out and shed sparks, like fire splitting off a moving
 *    character. The ring is hidden behind his back, glows across his waist, and warms to gold;
 *  - four glass cards (Assessment, Select, Career Growth, Success) riding the same ring around him,
 *    larger and brighter in front, smaller and dimmer behind, hidden where he blocks them.
 * Everything is positioned in screen pixels from the boy's anchor (72vw across, ring ~58vh down),
 * which matches the photo placement in CandidateLoginPage.module.css. Decorative only.
 */

const TAU = Math.PI * 2;
/** Boy's anchor, as a fraction of the viewport. */
const BOY_X = 0.72;
const RING_Y = 0.58;

const CARDS = [
  { src: "/candidate/cards/assessment.webp", label: null },
  { src: "/candidate/cards/select.webp", label: "Select" },
  { src: "/candidate/cards/growth.webp", label: null },
  { src: "/candidate/cards/success.webp", label: "Success" },
] as const;

const STRAND_COUNT = 11;
const POINTS_PER_STRAND = 520;
const SPARK_COUNT = 360;

/* ---------------------------------------------------------------------------------------------
 * Shaders. Positions are computed in screen pixels (origin top-left) and projected with an
 * orthographic camera whose world units are pixels (y negated).
 * ------------------------------------------------------------------------------------------- */

const COMMON = /* glsl */ `
  uniform float uTime;
  uniform float uPR;
  uniform float uRx;
  uniform float uRy;
  uniform float uTilt;
  uniform float uBoyX;
  uniform float uBoyHalf;
  uniform float uGold;
  uniform vec2 uCenter;
  const float TAU = 6.2831853;

  vec2 ringPoint(float th, float scale) {
    vec2 e = vec2(cos(th) * uRx * scale, sin(th) * uRy * scale);
    float c = cos(uTilt);
    float s = sin(uTilt);
    return vec2(e.x * c - e.y * s, e.x * s + e.y * c);
  }
`;

const RING_VERT = /* glsl */ `
  ${COMMON}
  attribute float aTheta;
  attribute vec4 aStrand;   // x: orbit speed (rad/s), y: tail length (rad), z: split amplitude, w: split frequency
  attribute vec3 aMix;      // x: head phase, y: colour mix, z: size jitter
  varying float vA;
  varying vec3 vCol;

  void main() {
    float head = mod(uTime * aStrand.x + aMix.x, TAU);
    float d = mod(head - aTheta, TAU);
    float k = clamp(1.0 - d / aStrand.y, 0.0, 1.0);

    // tails braid and fan out the further they trail from the head
    float split = aStrand.z * sin(aTheta * aStrand.w + uTime * 0.8 + aMix.x * 3.0) * (0.2 + 0.8 * (1.0 - k));
    float scale = 1.0 + split;
    vec2 q = ringPoint(aTheta, scale);
    q.y += split * uRy * 1.4;
    vec2 p = vec2(uCenter.x + q.x, uCenter.y - q.y);

    float back = step(0.0, sin(aTheta));      // upper half of the ellipse = behind the boy
    float behindBoy = smoothstep(uBoyHalf, uBoyHalf * 1.4, abs(p.x - uBoyX));
    float vis = mix(1.0, behindBoy, back);

    vA = pow(k, 1.6) * vis * (0.62 + 0.38 * (1.0 - back));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x, -p.y, 0.0, 1.0);
    gl_PointSize = uPR * (1.6 + 6.5 * k * (1.0 + 0.7 * (1.0 - back))) * (0.7 + 0.6 * aMix.z);

    vec3 blue = mix(vec3(0.36, 0.78, 1.0), vec3(0.58, 0.5, 1.0), aMix.y);
    vec3 col = mix(blue, vec3(0.9, 0.56, 1.0), smoothstep(0.65, 1.0, aMix.y) * 0.85);
    vec3 gold = mix(vec3(1.0, 0.84, 0.5), vec3(1.0, 0.52, 0.22), aMix.y);
    col = mix(col, gold, uGold);
    vCol = mix(col, vec3(1.0, 0.97, 0.92), pow(k, 5.0) * 0.9);
  }
`;

const SPARK_VERT = /* glsl */ `
  ${COMMON}
  attribute vec4 aSpark;   // x: seed angle, y: rate, z: phase, w: flight distance (px)
  attribute vec2 aMisc;    // x: random direction, y: size
  varying float vA;
  varying vec3 vCol;

  void main() {
    float t = fract(uTime * aSpark.y + aSpark.z);
    float th = aSpark.x * TAU + uTime * 0.5;
    th = mod(th, TAU);

    vec2 q = ringPoint(th, 1.0);
    vec2 n = normalize(vec2(cos(th) / uRx, sin(th) / uRy));
    vec2 tang = normalize(vec2(-sin(th) * uRx, cos(th) * uRy));
    vec2 dirv = normalize(n * 0.7 + tang * 0.7 + vec2(cos(aMisc.x), sin(aMisc.x)) * 0.55);
    float c = cos(uTilt);
    float s = sin(uTilt);
    dirv = vec2(dirv.x * c - dirv.y * s, dirv.x * s + dirv.y * c);
    q += dirv * t * aSpark.w;
    vec2 p = vec2(uCenter.x + q.x, uCenter.y - q.y);

    float back = step(0.0, sin(th));
    float behindBoy = smoothstep(uBoyHalf, uBoyHalf * 1.4, abs(p.x - uBoyX));
    float vis = mix(1.0, behindBoy, back);

    float twinkle = 0.55 + 0.45 * sin(uTime * 9.0 + aSpark.z * 40.0);
    vA = pow(1.0 - t, 2.0) * vis * twinkle * (0.55 + 0.9 * uGold);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x, -p.y, 0.0, 1.0);
    gl_PointSize = uPR * aMisc.y * (1.0 - 0.6 * t) * (1.0 + 0.4 * uGold);
    vCol = mix(vec3(0.82, 0.9, 1.0), vec3(1.0, 0.78, 0.4), uGold);
  }
`;

const POINT_FRAG = /* glsl */ `
  precision highp float;
  varying float vA;
  varying vec3 vCol;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = pow(smoothstep(0.5, 0.0, d), 1.7);
    gl_FragColor = vec4(vCol, a * vA);
  }
`;

function pointMaterial(vertexShader: string, uniforms: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader: POINT_FRAG,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

function buildStrands(uniforms: Record<string, THREE.IUniform>) {
  const total = STRAND_COUNT * POINTS_PER_STRAND;
  const position = new Float32Array(total * 3); // unused by the shader, required by THREE
  const theta = new Float32Array(total);
  const strand = new Float32Array(total * 4);
  const mix = new Float32Array(total * 3);

  for (let s = 0; s < STRAND_COUNT; s++) {
    const speed = (TAU / (4.2 + Math.random() * 3.4)) * (Math.random() > 0.15 ? 1 : 0.7);
    const tail = 1.9 + Math.random() * 2.6;
    const amp = 0.025 + Math.random() * 0.1;
    const freq = 3 + Math.floor(Math.random() * 5); // integer so the strand closes seamlessly
    const phase = Math.random() * TAU;
    const colour = s / (STRAND_COUNT - 1);
    for (let i = 0; i < POINTS_PER_STRAND; i++) {
      const idx = s * POINTS_PER_STRAND + i;
      theta[idx] = (i / POINTS_PER_STRAND) * TAU;
      strand.set([speed, tail, amp, freq], idx * 4);
      mix.set([phase, colour, Math.random()], idx * 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geo.setAttribute("aTheta", new THREE.BufferAttribute(theta, 1));
  geo.setAttribute("aStrand", new THREE.BufferAttribute(strand, 4));
  geo.setAttribute("aMix", new THREE.BufferAttribute(mix, 3));
  const pts = new THREE.Points(geo, pointMaterial(RING_VERT, uniforms));
  pts.frustumCulled = false;
  pts.renderOrder = 10;
  return pts;
}

function buildSparks(uniforms: Record<string, THREE.IUniform>) {
  const position = new Float32Array(SPARK_COUNT * 3);
  const spark = new Float32Array(SPARK_COUNT * 4);
  const misc = new Float32Array(SPARK_COUNT * 2);
  for (let i = 0; i < SPARK_COUNT; i++) {
    spark.set(
      [Math.random(), 0.25 + Math.random() * 0.55, Math.random(), 18 + Math.random() * 70],
      i * 4
    );
    misc.set([Math.random() * TAU, 2 + Math.random() * 4.5], i * 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geo.setAttribute("aSpark", new THREE.BufferAttribute(spark, 4));
  geo.setAttribute("aMisc", new THREE.BufferAttribute(misc, 2));
  const pts = new THREE.Points(geo, pointMaterial(SPARK_VERT, uniforms));
  pts.frustumCulled = false;
  pts.renderOrder = 11;
  return pts;
}

/** Loads a card image and bakes its caption (if any) into a texture, so the card is one sprite. */
function loadCardTexture(src: string, label: string | null): Promise<THREE.CanvasTexture> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("no 2d context"));
        return;
      }
      ctx.drawImage(img, 0, 0);
      if (label) {
        const fontPx = Math.round(canvas.height * 0.065);
        ctx.font = `600 ${fontPx}px Inter, system-ui, sans-serif`;
        const textW = ctx.measureText(label).width;
        const padX = fontPx * 0.9;
        const padY = fontPx * 0.35;
        const w = textW + padX * 2;
        const h = fontPx + padY * 2;
        const x = (canvas.width - w) / 2;
        const y = canvas.height * 0.82 - h / 2;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, h / 2);
        ctx.fillStyle = "rgba(40, 30, 140, 0.5)";
        ctx.fill();
        ctx.lineWidth = Math.max(1, fontPx * 0.06);
        ctx.strokeStyle = "rgba(220, 228, 255, 0.5)";
        ctx.stroke();
        ctx.fillStyle = "#fff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, canvas.width / 2, y + h / 2 + fontPx * 0.04);
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      resolve(tex);
    };
    img.onerror = () => reject(new Error(`failed to load ${src}`));
    img.src = src;
  });
}

interface CardSprite {
  sprite: THREE.Sprite;
  aspect: number;
  angle0: number;
  bobSeed: number;
}

/** Transparent WebGL layer drawn over the hero photo (below the form content). */
const SCENE_STYLE: CSSProperties = {
  position: "absolute",
  inset: 0,
  zIndex: 1,
  pointerEvents: "none",
  overflow: "hidden",
};

const DESKTOP_QUERY = "(min-width: 1025px)";

/**
 * The animation is desktop-only (below 1024px the layout stacks and the photo's subject moves).
 * The breakpoint is tracked live, so resizing across it mounts or removes the scene without a
 * page refresh.
 */
export default function HeroScene() {
  const [desktop, setDesktop] = useState(() => window.matchMedia?.(DESKTOP_QUERY).matches ?? true);

  useEffect(() => {
    const mq = window.matchMedia?.(DESKTOP_QUERY);
    if (!mq) return;
    const onChange = () => setDesktop(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return desktop ? <HeroSceneCanvas /> : null;
}

function HeroSceneCanvas() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "low-power",
      });
    } catch {
      return; // no WebGL: the photo is shown without the animation
    }
    renderer.setClearColor(0x000000, 0);
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pixelRatio);
    renderer.domElement.style.display = "block";
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -1000, 1000);

    const uniforms: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
      uPR: { value: pixelRatio },
      uRx: { value: 200 },
      uRy: { value: 60 },
      // positive = counter-clockwise on screen: right side of the ring up, left side down (as in the reference)
      uTilt: { value: (10 * Math.PI) / 180 },
      uBoyX: { value: 0 },
      uBoyHalf: { value: 90 },
      uGold: { value: 0 },
      uCenter: { value: new THREE.Vector2() },
    };

    const strands = buildStrands(uniforms);
    const sparks = buildSparks(uniforms);
    scene.add(strands, sparks);

    // geometry of the ring in pixels, refreshed on resize
    const geom = {
      cx: 0,
      cy: 0,
      rx: 0,
      ry: 0,
      tilt: uniforms.uTilt.value as number,
      boyX: 0,
      boyHalf: 0,
      cardW: 0,
      w: 0,
    };

    const cards: CardSprite[] = [];
    let disposed = false;
    Promise.all(CARDS.map((c) => loadCardTexture(c.src, c.label)))
      .then((textures) => {
        if (disposed) {
          textures.forEach((t) => t.dispose());
          return;
        }
        textures.forEach((tex, i) => {
          const mat = new THREE.SpriteMaterial({
            map: tex,
            transparent: true,
            depthTest: false,
            depthWrite: false,
          });
          const sprite = new THREE.Sprite(mat);
          const img = tex.image as HTMLCanvasElement;
          cards.push({
            sprite,
            aspect: img.height / img.width,
            // cards pass any point on the ring in the order Assessment, Select, Career Growth, Success
            angle0: 0.35 - (i * TAU) / CARDS.length,
            bobSeed: i * 1.7,
          });
          scene.add(sprite);
        });
        if (reduceMotion) frame();
      })
      .catch(() => undefined); // cards are an enhancement; the ring still animates

    const resize = () => {
      const w = host.clientWidth || window.innerWidth;
      const h = host.clientHeight || window.innerHeight;
      const vh = window.innerHeight;
      // Re-read the pixel density every time (browser zoom or another monitor changes it), and
      // scale the strand/spark point sizes with the window height, like the photo and the ring.
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(dpr);
      uniforms.uPR.value = dpr * Math.min(1.5, Math.max(0.6, vh / 810));
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.left = 0;
      camera.right = w;
      camera.top = 0;
      camera.bottom = -h;
      camera.updateProjectionMatrix();

      geom.w = w;
      geom.cx = BOY_X * w;
      geom.cy = RING_Y * vh;
      // The photo (and so the boy) is sized from the viewport height, so the ring and cards scale
      // with height too; sizing them from the width let them drift off him on narrower windows.
      geom.rx = 0.32 * vh; // just wide enough that cards pass clear of his arms and hands
      geom.ry = 0.09 * vh;
      geom.boyX = BOY_X * w;
      geom.boyHalf = 0.12 * vh;
      geom.cardW = 0.125 * vh;

      uniforms.uCenter.value.set(geom.cx, geom.cy);
      uniforms.uRx.value = geom.rx;
      uniforms.uRy.value = geom.ry;
      uniforms.uBoyX.value = geom.boyX;
      uniforms.uBoyHalf.value = geom.boyHalf;
    };
    resize();
    const onResize = () => {
      resize();
      if (reduceMotion) frame();
    };
    // The container can keep its size while the window changes (the page has a minimum height),
    // yet the ring is sized from the window height, so listen to both.
    const ro = new ResizeObserver(onResize);
    ro.observe(host);
    window.addEventListener("resize", onResize);

    const smoothstep = (a: number, b: number, x: number) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };

    const clock = new THREE.Clock();
    let raf = 0;
    let running = true;

    function frame() {
      const t = reduceMotion ? 3 : clock.getElapsedTime();
      uniforms.uTime.value = t;

      // the ring warms to gold, then cools back, every 12s
      const c = t % 12;
      uniforms.uGold.value = smoothstep(7.2, 8.6, c) * (1 - smoothstep(10.4, 11.8, c));

      // cards ride the ring: 20s per lap, front larger, back smaller and dimmer
      const cosT = Math.cos(geom.tilt);
      const sinT = Math.sin(geom.tilt);
      for (const card of cards) {
        const th = card.angle0 + (t * TAU) / 20;
        const ex = Math.cos(th) * geom.rx;
        const ey = Math.sin(th) * geom.ry;
        const qx = ex * cosT - ey * sinT;
        const qy = ex * sinT + ey * cosT;
        const bob = Math.sin(t * 1.3 + card.bobSeed) * 5;
        const x = geom.cx + qx;
        const y = geom.cy - qy + bob;

        const front = -Math.sin(th); // 1 in front of the boy, -1 behind him
        const scale = 1 + 0.22 * front;
        const w = geom.cardW * scale;
        card.sprite.scale.set(w, w * card.aspect, 1);
        card.sprite.position.set(x, -y, 0);
        card.sprite.material.rotation = Math.sin(t * 0.8 + card.bobSeed) * 0.07 + geom.tilt * 0.6;
        card.sprite.renderOrder = front > 0 ? 20 : 2;

        let alpha = front > 0 ? 1 : 0.8;
        if (front <= 0) {
          // hide the card where the boy's body would be in front of it
          alpha *= smoothstep(
            geom.boyHalf + geom.cardW * 0.2,
            geom.boyHalf + geom.cardW * 0.75,
            Math.abs(x - geom.boyX)
          );
        }
        card.sprite.material.opacity = alpha;
      }

      renderer.render(scene, camera);
      if (running && !reduceMotion) raf = requestAnimationFrame(frame);
    }
    frame();

    const onVisibility = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(raf);
      } else if (!running && !reduceMotion) {
        running = true;
        clock.getDelta();
        raf = requestAnimationFrame(frame);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      disposed = true;
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      for (const pts of [strands, sparks]) {
        pts.geometry.dispose();
        (pts.material as THREE.Material).dispose();
      }
      for (const card of cards) {
        card.sprite.material.map?.dispose();
        card.sprite.material.dispose();
      }
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={hostRef} style={SCENE_STYLE} aria-hidden="true" />;
}
