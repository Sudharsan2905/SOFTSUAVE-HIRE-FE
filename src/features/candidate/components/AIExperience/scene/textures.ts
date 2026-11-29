import * as THREE from "three";

/** Canvas-drawn textures used by the login scene. All are plain CanvasTextures: dispose them. */

const FONT = '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif';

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

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Soft round glow, used for sprites and particles. */
export function createGlowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.55)");
  g.addColorStop(0.6, "rgba(255,255,255,0.12)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return toTexture(canvas);
}

/**
 * The company logo (an SVG asset) drawn onto a transparent canvas texture. The texture is usable
 * immediately and fills in once the image has loaded.
 */
export function createLogoTexture(src: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const texture = toTexture(canvas);
  const image = new Image();
  image.onload = () => {
    ctx.clearRect(0, 0, 256, 256);
    ctx.shadowColor = "rgba(255, 255, 255, 0.55)";
    ctx.shadowBlur = 18;
    ctx.drawImage(image, 36, 36, 184, 184);
    texture.needsUpdate = true;
  };
  image.src = src;
  return texture;
}

export type PanelIcon = "check" | "insights" | "growth" | "chart" | "team";

export interface PanelSpec {
  title: string;
  /** Optional second line. */
  subtitle?: string;
  icon: PanelIcon;
  /** Plane size in world units. */
  width: number;
  height: number;
}

function drawIcon(ctx: CanvasRenderingContext2D, icon: PanelIcon, cx: number, cy: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = "#e0f2fe";
  ctx.fillStyle = "#e0f2fe";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(56, 189, 248, 0.95)";
  ctx.shadowBlur = 16;
  switch (icon) {
    case "check":
      roundRect(ctx, -26, -26, 52, 52, 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-13, 0);
      ctx.lineTo(-3, 11);
      ctx.lineTo(15, -12);
      ctx.stroke();
      break;
    case "insights":
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(0, 9);
      ctx.moveTo(-9, 0);
      ctx.lineTo(9, 0);
      ctx.stroke();
      break;
    case "growth":
      ctx.beginPath();
      ctx.moveTo(-28, 18);
      ctx.lineTo(-8, -2);
      ctx.lineTo(6, 10);
      ctx.lineTo(28, -16);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(14, -16);
      ctx.lineTo(28, -16);
      ctx.lineTo(28, -2);
      ctx.stroke();
      break;
    case "chart":
      for (const [i, h] of [18, 32, 50].entries()) {
        roundRect(ctx, -30 + i * 22, 24 - h, 15, h, 4);
        ctx.fill();
      }
      break;
    case "team":
      ctx.beginPath();
      ctx.arc(-10, -10, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(16, -6, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-10, 30, 24, Math.PI, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(16, 28, 18, Math.PI, 0);
      ctx.fill();
      break;
  }
  ctx.restore();
}

/** A frosted-glass holographic card with a neon border, icon and title. */
export function createPanelTexture(spec: PanelSpec, hot: boolean): THREE.CanvasTexture {
  const scale = 300; // px per world unit
  const w = Math.round(spec.width * scale);
  const h = Math.round(spec.height * scale);
  const pad = 26;
  const [canvas, ctx] = makeCanvas(w, h);
  const x = pad;
  const y = pad;
  const iw = w - pad * 2;
  const ih = h - pad * 2;

  // neon outer glow
  ctx.save();
  ctx.shadowColor = hot ? "rgba(125, 211, 252, 1)" : "rgba(96, 165, 250, 0.85)";
  ctx.shadowBlur = hot ? 30 : 20;
  ctx.strokeStyle = hot ? "rgba(186, 230, 253, 1)" : "rgba(125, 180, 255, 0.9)";
  ctx.lineWidth = hot ? 4 : 3;
  roundRect(ctx, x, y, iw, ih, 26);
  ctx.stroke();
  ctx.restore();

  // glass body
  const body = ctx.createLinearGradient(x, y, x + iw, y + ih);
  body.addColorStop(0, hot ? "rgba(120, 150, 255, 0.55)" : "rgba(99, 120, 235, 0.42)");
  body.addColorStop(1, hot ? "rgba(80, 60, 200, 0.5)" : "rgba(60, 40, 170, 0.38)");
  ctx.fillStyle = body;
  roundRect(ctx, x, y, iw, ih, 26);
  ctx.fill();

  // top sheen
  const sheen = ctx.createLinearGradient(x, y, x, y + ih * 0.5);
  sheen.addColorStop(0, "rgba(255,255,255,0.28)");
  sheen.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = sheen;
  roundRect(ctx, x + 2, y + 2, iw - 4, ih * 0.5, 24);
  ctx.fill();

  // icon + text
  const tall = spec.height > spec.width * 0.55;
  if (tall) {
    drawIcon(ctx, spec.icon, w / 2, y + ih * 0.38);
    ctx.fillStyle = "#f0f9ff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${Math.round(ih * 0.13)}px ${FONT}`;
    const words = spec.title.split(" ");
    const mid = Math.ceil(words.length / 2);
    const lines = [words.slice(0, mid).join(" "), words.slice(mid).join(" ")].filter(Boolean);
    lines.forEach((line, i) => ctx.fillText(line, w / 2, y + ih * 0.7 + i * ih * 0.15));
  } else {
    drawIcon(ctx, spec.icon, x + ih * 0.62, h / 2);
    ctx.fillStyle = "#f0f9ff";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const textX = x + ih * 1.25;
    const maxWidth = x + iw - 28 - textX;
    let size = Math.round(ih * 0.27);
    ctx.font = `700 ${size}px ${FONT}`;
    // shrink until the title fits inside the card
    while (size > 14 && ctx.measureText(spec.title).width > maxWidth) {
      size -= 1;
      ctx.font = `700 ${size}px ${FONT}`;
    }
    ctx.fillText(spec.title, textX, h / 2);
  }
  return toTexture(canvas);
}

/** Face of the AI-chip hologram. */
export function createChipTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.strokeStyle = "#7dd3fc";
  ctx.shadowColor = "rgba(56, 189, 248, 1)";
  ctx.shadowBlur = 14;
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  for (let i = 0; i < 5; i += 1) {
    const p = 62 + i * 33;
    for (const [x1, y1, x2, y2] of [
      [p, 40, p, 66],
      [p, 190, p, 216],
      [40, p, 66, p],
      [190, p, 216, p],
    ]) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }
  const body = ctx.createLinearGradient(66, 66, 190, 190);
  body.addColorStop(0, "rgba(56, 189, 248, 0.35)");
  body.addColorStop(1, "rgba(129, 90, 255, 0.4)");
  ctx.fillStyle = body;
  roundRect(ctx, 66, 66, 124, 124, 18);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#e0f2fe";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 62px ${FONT}`;
  ctx.fillText("AI", 128, 130);
  return toTexture(canvas);
}
