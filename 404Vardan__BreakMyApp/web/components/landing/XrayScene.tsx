"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useCallback, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Label } from "./Label";
import { progress, seg, twice } from "./progress";

/* A shop page rides a belt through an X-ray scanner. Inside, it shows its skeleton and its fractures (bugs). */
const HALF = 2.3; // the scanner spans x = -2.3 .. 2.3
const INSIDE = [new THREE.Plane(new THREE.Vector3(1, 0, 0), HALF), new THREE.Plane(new THREE.Vector3(-1, 0, 0), HALF)];
const OUTSIDE = [new THREE.Plane(new THREE.Vector3(-1, 0, 0), -HALF), new THREE.Plane(new THREE.Vector3(1, 0, 0), -HALF)];

const PW = 4, PH = 2.6; // page size
type R = { x: number; y: number; w: number; h: number; kind: string; text?: string; bug?: string };
// page layout, origin in the middle, y up the page
const PAGE: R[] = [
  { x: -2, y: 1.0, w: 4, h: 0.3, kind: "header", text: "DemoKart" },
  { x: -1.8, y: -0.75, w: 1.4, h: 1.55, kind: "image" },
  { x: -0.2, y: 0.55, w: 1.6, h: 0.22, kind: "title", text: "Wireless Earbuds" },
  { x: -0.2, y: 0.25, w: 0.8, h: 0.18, kind: "price", text: "₹1,499" },
  { x: 1.5, y: 0.5, w: 0.38, h: 0.24, kind: "input", text: "WELCOME500", bug: "Coupon works 5 times" },
  { x: -0.2, y: -0.15, w: 0.5, h: 0.25, kind: "input", text: "-5", bug: "Quantity -5 accepted" },
  { x: 0.42, y: -0.15, w: 0.9, h: 0.25, kind: "button", text: "Add to cart" },
  { x: -0.2, y: -0.6, w: 2.05, h: 0.25, kind: "total", text: "Total  ₹-7,495", bug: "Shop owes the customer" },
  { x: -0.2, y: -1.08, w: 1.1, h: 0.28, kind: "button", text: "Place order", bug: "Double-click = 2 orders" },
];
const BUGS = PAGE.filter((r) => r.bug);

const RED = new THREE.Color(3.4, 0.25, 0.25), GREEN = new THREE.Color(0.3, 2.8, 1.1), BONE = new THREE.Color(1.25, 1.3, 1.35);

function Progress() {
  useFrame((_, d) => { progress.current = THREE.MathUtils.damp(progress.current, progress.target, 3.5, d); });
  return null;
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** The values a fixed shop shows instead. */
const FIXED_TEXT: Record<string, string> = { "-5": "1", "Total  ₹-7,495": "Total  ₹1,499" };

/** The normal-looking shop page, as a texture (fixed = after the bugs are fixed). */
function usePageTexture(fixed = false) {
  return useMemo(() => canvasTexture(1200, 780, (g) => {
    const label = (r: R) => (fixed && FIXED_TEXT[r.text!]) || r.text!;
    const W = 1200, H = 780, sx = W / PW, sy = H / PH;
    const px = (r: R) => [(r.x + PW / 2) * sx, (PH / 2 - (r.y + r.h)) * sy, r.w * sx, r.h * sy] as const;
    g.fillStyle = "#f6f5f1"; g.fillRect(0, 0, W, H);
    for (const r of PAGE) {
      const [x, y, w, h] = px(r);
      g.textBaseline = "middle";
      if (r.kind === "header") {
        g.fillStyle = "#151515"; g.fillRect(x, y, w, h);
        g.fillStyle = "#ff8a00"; g.font = "bold 40px Arial"; g.fillText("Demo", x + 40, y + h / 2);
        g.fillStyle = "#ffffff"; g.fillText("Kart", x + 140, y + h / 2);
        g.font = "26px Arial"; g.fillStyle = "#cfcfcf"; g.fillText("Products    Today's deals    Sign up    Cart", x + 620, y + h / 2);
      } else if (r.kind === "image") {
        g.fillStyle = "#e7e3da"; g.fillRect(x, y, w, h);
        g.fillStyle = "#ff8a00"; g.beginPath(); g.arc(x + w / 2, y + h / 2, w * 0.24, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#151515"; g.beginPath(); g.arc(x + w / 2, y + h / 2, w * 0.1, 0, Math.PI * 2); g.fill();
      } else if (r.kind === "title") { g.fillStyle = "#151515"; g.font = "bold 52px Arial"; g.fillText(r.text!, x, y + h / 2); }
      else if (r.kind === "price") { g.fillStyle = "#2f8f4e"; g.font = "bold 44px Arial"; g.fillText(r.text!, x, y + h / 2); }
      else if (r.kind === "input") {
        g.fillStyle = "#ffffff"; g.fillRect(x, y, w, h); g.strokeStyle = "#9a978f"; g.lineWidth = 3; g.strokeRect(x, y, w, h);
        g.fillStyle = "#151515"; g.font = `${r.text!.length > 3 ? 24 : 36}px Arial`; g.fillText(label(r), x + 14, y + h / 2);
      } else if (r.kind === "button") {
        g.fillStyle = "#ff8a00"; g.fillRect(x, y, w, h);
        g.fillStyle = "#ffffff"; g.font = "bold 32px Arial"; g.fillText(r.text!, x + 26, y + h / 2);
      } else if (r.kind === "total") {
        g.fillStyle = "#151515"; g.font = "bold 40px Arial"; g.fillText(label(r), x, y + h / 2);
      }
    }
  }), [fixed]);
}

function useStampTexture() {
  return useMemo(() => canvasTexture(640, 220, (g) => {
    g.strokeStyle = "#1f9d55"; g.lineWidth = 16; g.strokeRect(10, 10, 620, 200);
    g.fillStyle = "#1f9d55"; g.textBaseline = "middle"; g.textAlign = "center";
    let size = 90;
    do { g.font = `bold ${size}px Arial`; size -= 4; } while (g.measureText("READY TO SHIP").width > 560 && size > 20);
    g.fillText("READY TO SHIP", 320, 112);
  }), []);
}

function useStripeTexture() {
  return useMemo(() => {
    const t = canvasTexture(256, 64, (g) => {
      g.fillStyle = "#0a0a0a"; g.fillRect(0, 0, 256, 64);
      g.fillStyle = "#ffd400";
      for (let i = -64; i < 256; i += 64) { g.beginPath(); g.moveTo(i, 64); g.lineTo(i + 32, 64); g.lineTo(i + 64, 0); g.lineTo(i + 32, 0); g.fill(); }
    });
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(4, 1);
    return t;
  }, []);
}

/** Outline of one page element, as seen by the X-ray. */
function Bone({ r, i }: { r: R; i: number }) {
  const mat = useRef<THREE.LineBasicMaterial>(null!);
  const geo = useMemo(() => {
    const { x, y, w, h } = r;
    const p = [x, y, x + w, y, x + w, y, x + w, y + h, x + w, y + h, x, y + h, x, y + h, x, y];
    if (r.kind === "image") p.push(x, y, x + w, y + h, x + w, y, x, y + h);
    if (r.kind === "button" || r.kind === "input") p.push(x + w * 0.12, y + h / 2, x + w * 0.6, y + h / 2);
    const v: number[] = [];
    for (let k = 0; k < p.length; k += 2) v.push(p[k], p[k + 1], 0.012);
    return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  }, [r]);
  useFrame(() => {
    const s = seg(progress.current, 0.12 + i * 0.012, 0.22 + i * 0.012);
    mat.current.color.copy(BONE).multiplyScalar(0.25 + 0.75 * s);
  });
  return (
    <lineSegments geometry={geo}>
      <lineBasicMaterial ref={mat} toneMapped={false} clippingPlanes={INSIDE} />
    </lineSegments>
  );
}

/** A glowing fracture running out of a buggy element. */
function Fracture({ r, k }: { r: R; k: number }) {
  const line = useRef<THREE.LineSegments>(null!);
  const mat = useRef<THREE.LineBasicMaterial>(null!);
  const tag = useRef<HTMLDivElement | null>(null);
  const setTag = useCallback((el: HTMLDivElement) => { tag.current = el; }, []);
  const geo = useMemo(() => {
    const v: number[] = [];
    let x = r.x + r.w * 0.5, y = r.y + r.h * 0.5;
    const dir = k % 2 ? 1 : -1;
    for (let s = 0; s < 9; s++) {
      const nx = x + (0.09 + ((s * 37 + k * 11) % 7) * 0.016) * (s % 3 === 0 ? -dir : dir);
      const ny = y + (((s * 53 + k * 29) % 9) - 4) * 0.028 + 0.015 * dir;
      for (const o of [-0.006, 0, 0.006]) {
        v.push(x + o, y - o, 0.02, nx + o, ny - o, 0.02);
        if (s === 3 || s === 6) v.push(nx + o, ny - o, 0.02, nx + 0.12 * dir + o, ny - 0.14 - o, 0.02);
      }
      x = nx; y = ny;
    }
    return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  }, [r, k]);
  useFrame(() => {
    const p = progress.current;
    const c = seg(p, 0.4 + k * 0.035, 0.56 + k * 0.035);
    const pulse = twice(p, 0.62, 0.8);
    const fix = seg(p, 0.82 + k * 0.012, 0.9 + k * 0.012);
    const n = geo.attributes.position.count;
    line.current.geometry.setDrawRange(0, Math.floor((n * c * (1 - fix * 0.9)) / 2) * 2);
    mat.current.color.copy(RED).lerp(GREEN, fix).multiplyScalar(1 + pulse * 1.6);
    if (tag.current) {
      tag.current.style.opacity = String(seg(p, 0.56, 0.62) * (1 - seg(p, 0.92, 0.95)));
      tag.current.dataset.fixed = fix > 0.5 ? "1" : "0";
    }
  });
  return (
    <>
      <lineSegments ref={line} geometry={geo}>
        <lineBasicMaterial ref={mat} toneMapped={false} clippingPlanes={INSIDE} />
      </lineSegments>
      <Label position={[r.x + r.w / 2, r.y + r.h + 0.12, 0.05]} text={r.bug!} kind="tag" onEl={setTag} />
    </>
  );
}

function Page() {
  const g = useRef<THREE.Group>(null!);
  const stamp = useRef<THREE.MeshBasicMaterial>(null!);
  const map = usePageTexture();
  const fixedMap = usePageTexture(true);
  const face = useRef<THREE.MeshBasicMaterial>(null!);
  const stampMap = useStampTexture();
  useFrame(() => {
    const p = progress.current;
    // half inside at the start, fully inside for the story, out the far side at the end
    g.current.position.x = THREE.MathUtils.lerp(-HALF, 0, seg(p, 0.04, 0.24)) + seg(p, 0.86, 1) * 4.7;
    stamp.current.opacity = seg(p, 0.93, 0.98);
    const want = p > 0.86 ? fixedMap : map;
    if (face.current.map !== want) { face.current.map = want; face.current.needsUpdate = true; }
  });
  return (
    <group ref={g} position={[-HALF, 0.27, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh>
        <planeGeometry args={[PW, PH]} />
        <meshBasicMaterial ref={face} map={map} clippingPlanes={OUTSIDE} clipIntersection />
      </mesh>
      {/* the X-ray film: dark inside the scanner */}
      <mesh position={[0, 0, 0.004]}>
        <planeGeometry args={[PW, PH]} />
        <meshBasicMaterial color="#070b10" clippingPlanes={INSIDE} />
      </mesh>
      {PAGE.map((r, i) => <Bone key={i} r={r} i={i} />)}
      {BUGS.map((r, k) => <Fracture key={k} r={r} k={k} />)}
      <mesh position={[0.75, -0.25, 0.03]} rotation={[0, 0, 0.16]}>
        <planeGeometry args={[2.3, 0.79]} />
        <meshBasicMaterial ref={stamp} map={stampMap} transparent opacity={0} depthWrite={false} clippingPlanes={OUTSIDE} clipIntersection />
      </mesh>
    </group>
  );
}

function Scanner() {
  const stripes = useStripeTexture();
  const beam = useRef<THREE.Mesh>(null!);
  const beamMat = useRef<THREE.MeshBasicMaterial>(null!);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    beam.current.position.x = Math.sin(t * 0.9) * (HALF - 0.1);
    beamMat.current.opacity = 0.55 + Math.sin(t * 7) * 0.08;
  });
  const arch = (x: number) => (
    <group position={[x, 0, 0]}>
      {[-1.85, 1.85].map((z) => (
        <mesh key={z} position={[0, 1.15, z]}>
          <boxGeometry args={[0.32, 2.3, 0.32]} />
          <meshStandardMaterial color="#161616" roughness={0.6} metalness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, 2.38, 0]}>
        <boxGeometry args={[0.36, 0.34, 4.06]} />
        <meshStandardMaterial color="#161616" roughness={0.6} metalness={0.4} />
      </mesh>
      <mesh position={[0.185, 2.38, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[4.06, 0.3]} />
        <meshBasicMaterial map={stripes} />
      </mesh>
      <mesh position={[-0.185, 2.38, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[4.06, 0.3]} />
        <meshBasicMaterial map={stripes} />
      </mesh>
    </group>
  );
  return (
    <group>
      {arch(-HALF)}
      {arch(HALF)}
      {/* side walls with a glowing yellow lip */}
      {[-1.85, 1.85].map((z) => (
        <group key={z}>
          <mesh position={[0, 0.42, z]}>
            <boxGeometry args={[HALF * 2, 0.5, 0.12]} />
            <meshStandardMaterial color="#121212" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.68, z]}>
            <boxGeometry args={[HALF * 2, 0.02, 0.13]} />
            <meshBasicMaterial color={[2.4, 1.9, 0]} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* the field and the sweeping scan line */}
      <mesh position={[0, 1.2, 0]}>
        <boxGeometry args={[HALF * 2, 2.2, 3.6]} />
        <meshBasicMaterial color="#9fb4c8" transparent opacity={0.035} depthWrite={false} side={THREE.BackSide} />
      </mesh>
      <mesh ref={beam} position={[0, 0.3, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.035, 3.5]} />
        <meshBasicMaterial ref={beamMat} color={[3, 2.4, 0]} toneMapped={false} transparent />
      </mesh>
      <Label position={[0, 2.95, 0]} text="X-RAY · BREAKMYAPP" className="bg-hz px-2 py-0.5 font-mono text-[11px] font-semibold tracking-[0.2em] text-black" />
    </group>
  );
}

function Belt() {
  const stripes = useMemo(() => {
    const t = canvasTexture(64, 64, (g) => {
      g.fillStyle = "#141414"; g.fillRect(0, 0, 64, 64);
      g.fillStyle = "#1d1d1d"; g.fillRect(0, 0, 6, 64);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(40, 1);
    return t;
  }, []);
  const beltMat = useRef<THREE.MeshStandardMaterial>(null!);
  useFrame(() => { if (beltMat.current.map) beltMat.current.map.offset.x = -progress.current * 4.4; });
  return (
    <group>
      <mesh position={[0, 0.12, 0]}>
        <boxGeometry args={[18, 0.24, 3.1]} />
        <meshStandardMaterial color="#111111" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.245, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[18, 3.0]} />
        <meshStandardMaterial ref={beltMat} map={stripes} roughness={0.9} />
      </mesh>
      {Array.from({ length: 19 }).map((_, i) => (
        <mesh key={i} position={[-9 + i, 0.12, 1.6]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.1, 0.1, 0.08, 16]} />
          <meshStandardMaterial color="#2a2a2a" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------- the decode: inside the scanner the page comes apart into the layers it's made of ---------- */
const GLY = "█▓▒░<>/[]{}#$%&*+=01";
const LAYER_Y = [1.05, 1.8, 2.55];
const W = (r: R) => [r.x + r.w / 2, -(r.y + r.h / 2)] as const;        // page point → world x, z
const CALLS = [
  { from: PAGE[4], text: "POST /api/coupon", bug: true },
  { from: PAGE[6], text: "POST /api/cart", bug: true },
  { from: PAGE[8], text: "POST /api/orders", bug: true },
  { from: PAGE[2], text: "GET /api/products/1", bug: false },
];
const TABLES = [
  { name: "carts", x: -1.35, rows: 4, bad: 2, why: "qty -5" },
  { name: "orders", x: 0, rows: 5, bad: 3, why: "saved twice" },
  { name: "coupons", x: 1.35, rows: 3, bad: 0, why: "used 5×" },
];
const opened = (p: number) => seg(p, 0.42, 0.56) * (1 - seg(p, 0.8, 0.88));

/** A label whose text scrambles in as its layer opens. */
function DecodeLabel({ position, text, k, className }: { position: [number, number, number]; text: string; k: number; className: string }) {
  const el = useRef<HTMLDivElement | null>(null);
  const setEl = useCallback((e: HTMLDivElement) => { el.current = e; e.style.opacity = "0"; }, []);
  useFrame((state) => {
    const e = el.current;
    if (!e) return;
    const o = seg(opened(progress.current), 0.15 + k * 0.12, 0.6 + k * 0.12);
    e.style.opacity = String(o);
    const locked = Math.floor(o * text.length);
    const f = Math.floor(state.clock.elapsedTime * 30);
    e.textContent = o >= 1 ? text : text.split("").map((ch, i) => (i < locked || ch === " " ? ch : GLY[(i * 7 + f) % GLY.length])).join("");
  });
  return <Label position={position} text="" className={className} onEl={setEl} />;
}

function rect(x0: number, z0: number, x1: number, z1: number, y: number) {
  return [x0, y, z0, x1, y, z0, x1, y, z0, x1, y, z1, x1, y, z1, x0, y, z1, x0, y, z1, x0, y, z0];
}

function Layers() {
  const root = useRef<THREE.Group>(null!);
  const frames = useRef<THREE.LineBasicMaterial>(null!);
  const bones = useRef<THREE.LineBasicMaterial>(null!);
  const wires = useRef<THREE.LineBasicMaterial>(null!);
  const pulses = useRef<THREE.InstancedMesh>(null!);
  const rows = useRef<THREE.InstancedMesh>(null!);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const c = useMemo(() => new THREE.Color(), []);

  const geo = useMemo(() => {
    const frame: number[] = [], bone: number[] = [], wire: number[] = [];
    const hw = PW / 2 + 0.08, hh = PH / 2 + 0.08;
    LAYER_Y.forEach((y) => frame.push(...rect(-hw, -hh, hw, hh, y)));
    PAGE.forEach((r) => { const [x0, z0] = [r.x, -r.y - r.h]; bone.push(...rect(x0, z0, x0 + r.w, -r.y, LAYER_Y[0])); });
    CALLS.forEach((call, i) => {
      const [x, z] = W(call.from), ex = -1.5 + i * 1.0;
      wire.push(x, 0.3, z, x, LAYER_Y[0], z, x, LAYER_Y[0], z, ex, LAYER_Y[1], -0.4, ex, LAYER_Y[1], -0.4, TABLES[i % 3].x, LAYER_Y[2], 0.2);
    });
    const mk = (a: number[]) => new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(a, 3));
    return { frame: mk(frame), bone: mk(bone), wire: mk(wire) };
  }, []);
  const ROWS = TABLES.reduce((n, t) => n + t.rows, 0);

  useFrame((state) => {
    const p = progress.current, o = opened(p), t = state.clock.elapsedTime;
    root.current.visible = o > 0.001;
    if (!root.current.visible) return;
    // layers rise out of the page, one after another
    root.current.scale.y = Math.max(0.001, seg(o, 0, 0.7));
    frames.current.opacity = 0.55 * o;
    bones.current.opacity = o;
    wires.current.opacity = 0.9 * seg(o, 0.35, 0.8);
    // data packets running up the wires
    CALLS.forEach((call, i) => {
      const [x, z] = W(call.from), ex = -1.5 + i * 1.0;
      for (let j = 0; j < 3; j++) {
        const u = (t * 0.35 + j / 3 + i * 0.17) % 1;
        const a = u < 0.33 ? u / 0.33 : u < 0.66 ? (u - 0.33) / 0.33 : (u - 0.66) / 0.34;
        const [px, py, pz] = u < 0.33 ? [x, 0.3 + (LAYER_Y[0] - 0.3) * a, z]
          : u < 0.66 ? [x + (ex - x) * a, LAYER_Y[0] + (LAYER_Y[1] - LAYER_Y[0]) * a, z + (-0.4 - z) * a]
          : [ex + (TABLES[i % 3].x - ex) * a, LAYER_Y[1] + (LAYER_Y[2] - LAYER_Y[1]) * a, -0.4 + 0.6 * a];
        m.makeScale(o, o, o).setPosition(px, py, pz);
        pulses.current.setMatrixAt(i * 3 + j, m);
      }
    });
    pulses.current.instanceMatrix.needsUpdate = true;
    // database rows; the bad ones blink red
    let n = 0;
    TABLES.forEach((tb) => {
      for (let j = 0; j < tb.rows; j++) {
        const grow = seg(o, 0.55 + j * 0.05, 0.75 + j * 0.05);
        m.makeScale(grow, 1, 1).setPosition(tb.x, LAYER_Y[2] + 0.02, -0.75 + j * 0.24);
        rows.current.setMatrixAt(n, m);
        const bad = j === tb.bad;
        rows.current.setColorAt(n, bad ? c.copy(RED).multiplyScalar(0.6 + 0.4 * Math.sin(t * 6)) : c.setRGB(0.9, 0.92, 0.95));
        n++;
      }
    });
    rows.current.instanceMatrix.needsUpdate = true;
    if (rows.current.instanceColor) rows.current.instanceColor.needsUpdate = true;
  });

  const tagCls = "font-mono text-[10.5px] tracking-widest uppercase";
  return (
    <group ref={root}>
      <lineSegments geometry={geo.frame}><lineBasicMaterial ref={frames} color={[1.4, 1.1, 0]} transparent toneMapped={false} /></lineSegments>
      <lineSegments geometry={geo.bone}><lineBasicMaterial ref={bones} color={BONE} transparent toneMapped={false} /></lineSegments>
      <lineSegments geometry={geo.wire}><lineBasicMaterial ref={wires} color={[0.5, 1.6, 2.4]} transparent toneMapped={false} /></lineSegments>
      <instancedMesh ref={pulses} args={[undefined, undefined, CALLS.length * 3]}>
        <boxGeometry args={[0.06, 0.06, 0.06]} />
        <meshBasicMaterial color={[0.6, 2.2, 3]} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={rows} args={[undefined, undefined, ROWS]}>
        <boxGeometry args={[1.0, 0.03, 0.16]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {(["01 · what you see", "02 · structure: every box on the page", "03 · wiring: what each button sends", "04 · data: what gets saved"] as const).map((text, k) => (
        <DecodeLabel key={text} k={k} text={text} position={[-PW / 2 - 0.1, k === 0 ? 0.3 : LAYER_Y[k - 1], PH / 2 + 0.1]}
          className={`${tagCls} -translate-x-1/2 bg-black/70 px-1.5 py-0.5 text-hz`} />
      ))}
      {CALLS.map((call, i) => (
        <DecodeLabel key={call.text} k={2 + i * 0.3} text={call.text} position={[-1.5 + i * 1.0, LAYER_Y[1] + 0.12, -0.4]}
          className={`${tagCls} bg-black/70 px-1 ${call.bug ? "text-[#ff6b6b]" : "text-[#7fd4ff]"}`} />
      ))}
      {TABLES.map((tb, i) => (
        <DecodeLabel key={tb.name} k={3 + i * 0.2} text={`${tb.name} · ${tb.why}`} position={[tb.x, LAYER_Y[2] + 0.18, -1.05]}
          className={`${tagCls} bg-black/70 px-1 text-[#ff6b6b]`} />
      ))}
    </group>
  );
}

const KEYS: [THREE.Vector3, THREE.Vector3][] = [
  [new THREE.Vector3(-4.2, 7.4, 9.6), new THREE.Vector3(-3.4, 0.6, 0)],
  [new THREE.Vector3(-2.6, 6.6, 6.6), new THREE.Vector3(-2.3, 0.3, 0)],
  [new THREE.Vector3(-2.6, 4.6, 7.8), new THREE.Vector3(-1.9, 1.3, 0)],
  [new THREE.Vector3(0.6, 4.8, 7.6), new THREE.Vector3(-1.6, 1.4, 0)],
  [new THREE.Vector3(2.4, 6.6, 7.8), new THREE.Vector3(2.6, 0.2, 0)],
];
const pos = new THREE.Vector3(), aim = new THREE.Vector3(), aimNow = new THREE.Vector3(-3.4, 0.6, 0);

function Camera() {
  useFrame((state, d) => {
    const p = progress.current * (KEYS.length - 1);
    const i = Math.min(Math.floor(p), KEYS.length - 2), f = p - i, e = f * f * (3 - 2 * f);
    pos.lerpVectors(KEYS[i][0], KEYS[i + 1][0], e);
    aim.lerpVectors(KEYS[i][1], KEYS[i + 1][1], e);
    pos.x += state.pointer.x * 0.6;
    pos.y += state.pointer.y * 0.3;
    const cam = state.camera.position;
    cam.set(THREE.MathUtils.damp(cam.x, pos.x, 3, d), THREE.MathUtils.damp(cam.y, pos.y, 3, d), THREE.MathUtils.damp(cam.z, pos.z, 3, d));
    aimNow.set(THREE.MathUtils.damp(aimNow.x, aim.x, 3, d), THREE.MathUtils.damp(aimNow.y, aim.y, 3, d), THREE.MathUtils.damp(aimNow.z, aim.z, 3, d));
    state.camera.lookAt(aimNow);
  });
  return null;
}

export default function XrayScene() {
  const [dpr, setDpr] = useState(1.25);
  return (
    <Canvas dpr={dpr} camera={{ position: [-4.2, 7.4, 9.6], fov: 40 }} gl={{ antialias: false, powerPreference: "high-performance", stencil: false }}
      onCreated={({ gl }) => { gl.localClippingEnabled = true; }}>
      <PerformanceMonitor onIncline={() => setDpr(1.5)} onDecline={() => setDpr(0.9)} />
      <color attach="background" args={["#0a0a0a"]} />
      <fog attach="fog" args={["#0a0a0a", 10, 24]} />
      <ambientLight intensity={0.4} />
      <directionalLight position={[4, 8, 5]} intensity={1} color="#fff4d6" />
      <directionalLight position={[-6, 3, -4]} intensity={0.3} color="#8fa2ff" />
      <Progress />
      <Camera />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[60, 60]} />
        <meshStandardMaterial color="#0c0c0c" roughness={1} />
      </mesh>
      <gridHelper args={[40, 40, "#222222", "#151515"]} position={[0, 0.002, 0]} />
      <Belt />
      <Scanner />
      <Page />
      <Layers />
      <EffectComposer multisampling={2}>
        <Bloom mipmapBlur luminanceThreshold={1} intensity={1.15} />
        <Vignette offset={0.25} darkness={0.75} />
      </EffectComposer>
    </Canvas>
  );
}
