"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { PerformanceMonitor, Stars, useGLTF } from "@react-three/drei";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Label } from "./Label";
import { progress, seg, twice } from "./progress";

/* The demo shop as a city: every page is a building, every link a street. */
type B = { id: string; x: number; z: number; h: number; w?: number; api?: boolean; bug?: string };
const CITY: B[] = [
  { id: "/", x: 0, z: 0, h: 2.4, w: 1.6 },
  { id: "/products", x: -3.2, z: -0.8, h: 1.7 },
  { id: "/products/1", x: -3.4, z: 2.6, h: 1.4, bug: "10,000 letters → crash" },
  { id: "/cart", x: 3.2, z: -1.2, h: 1.9, bug: "Qty -5 → ₹-7,495" },
  { id: "/checkout", x: 3.4, z: 2.6, h: 2.8, bug: "2 clicks → 2 orders" },
  { id: "/signup", x: 0, z: 4.2, h: 1.2, bug: "Empty form accepted" },
  { id: "/deals", x: 0.2, z: -3.6, h: 1.0, bug: "Link leads nowhere" },
  { id: "/login", x: -3.6, z: -4, h: 1.1 },
  { id: "api/cart", x: 6.2, z: 0.4, h: 0.7, api: true, bug: "Trusts a fake price" },
  { id: "api/orders", x: 6.4, z: 3.6, h: 0.6, api: true },
  { id: "api/products", x: -6.4, z: 0.6, h: 0.6, api: true },
];
const ROADS: [string, string][] = [
  ["/", "/products"], ["/", "/cart"], ["/", "/signup"], ["/", "/deals"], ["/products", "/login"],
  ["/products", "/products/1"], ["/products/1", "/signup"], ["/cart", "/checkout"], ["/cart", "api/cart"],
  ["/checkout", "api/orders"], ["/products", "api/products"], ["/checkout", "/signup"],
];
const at = (id: string) => CITY.find((b) => b.id === id)!;
const BUGGY = CITY.filter((b) => b.bug);

const DIM = new THREE.Color(0.16, 0.16, 0.16);
const WHITE = new THREE.Color(0.85, 0.83, 0.76);
const RED = new THREE.Color(3.2, 0.22, 0.22);
const GREEN = new THREE.Color(0.35, 2.6, 1.1);
const tmp = new THREE.Color();

/** Small seeded random, so every crack looks the same on each visit. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function Progress() {
  useFrame((_, d) => { progress.current = THREE.MathUtils.damp(progress.current, progress.target, 3.5, d); });
  return null;
}

/** One shared window pattern (4×4 windows, some lit) used as the facade's light map. */
let WINDOWS: THREE.CanvasTexture | null = null;
function windows() {
  if (WINDOWS) return WINDOWS;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const rnd = seeded(11);
  g.fillStyle = "#000"; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const on = rnd() < 0.62, v = 150 + rnd() * 105;
    g.fillStyle = on ? `rgb(${v | 0},${(v * 0.92) | 0},${(v * 0.8) | 0})` : "#0c0d10";
    g.fillRect(x * 16 + 3, y * 16 + 4, 10, 9);
  }
  WINDOWS = new THREE.CanvasTexture(c);
  WINDOWS.wrapS = WINDOWS.wrapT = THREE.RepeatWrapping;
  WINDOWS.colorSpace = THREE.SRGBColorSpace;
  WINDOWS.anisotropy = 4;
  return WINDOWS;
}
const WARM = new THREE.Color(1, 0.82, 0.55);

function Building({ b, i }: { b: B; i: number }) {
  const w = b.w ?? (b.api ? 0.9 : 1.25);
  const group = useRef<THREE.Group>(null!);
  const edges = useRef<THREE.LineBasicMaterial>(null!);
  const glass = useRef<THREE.MeshStandardMaterial>(null!);
  const crack = useRef<THREE.LineSegments>(null!);
  const crackMat = useRef<THREE.LineBasicMaterial>(null!);
  const beam = useRef<THREE.Mesh>(null!);
  const beamMat = useRef<THREE.MeshBasicMaterial>(null!);
  const name = useRef<HTMLDivElement | null>(null);
  const tag = useRef<HTMLDivElement | null>(null);
  const setName = useCallback((el: HTMLDivElement) => { name.current = el; }, []);
  const setTag = useCallback((el: HTMLDivElement) => { tag.current = el; }, []);
  const k = BUGGY.indexOf(b);

  const box = useMemo(() => new THREE.BoxGeometry(w, b.h, w), [w, b.h]);
  const lights = useMemo(() => {
    const t = windows().clone();
    t.repeat.set(Math.max(1, Math.round(w * 2.4)) / 2, Math.max(1, Math.round(b.h * 2.4)) / 2);
    t.offset.set((i * 0.37) % 1, (i * 0.61) % 1);
    t.needsUpdate = true;
    return t;
  }, [w, b.h, i]);
  const beacon = useRef<THREE.MeshBasicMaterial>(null!);
  const tall = b.h > 1.5 || !!b.bug;
  const outline = useMemo(() => new THREE.EdgesGeometry(box), [box]);
  // a jagged crack down the two faces we look at
  const cracks = useMemo(() => {
    const pts: number[] = [];
    const rnd = seeded(i * 97 + 13);
    const zig = (face: "x" | "z") => {
      let y = b.h * 0.95, u = (rnd() - 0.5) * w * 0.3;
      while (y > b.h * 0.1) {
        const ny = y - b.h * (0.1 + rnd() * 0.08), nu = THREE.MathUtils.clamp(u + (rnd() - 0.5) * w * 0.45, -w * 0.42, w * 0.42);
        const s = w / 2 + 0.004;
        if (face === "z") pts.push(u, y - b.h / 2, s, nu, ny - b.h / 2, s);
        else pts.push(s, y - b.h / 2, u, s, ny - b.h / 2, nu);
        y = ny; u = nu;
      }
    };
    zig("z"); zig("x");
    return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  }, [b.h, w, i]);

  useFrame((state) => {
    const p = progress.current;
    const seen = seg(p, 0.1 + i * 0.012, 0.2 + i * 0.012);
    const c = b.bug ? seg(p, 0.42 + k * 0.025, 0.58 + k * 0.025) : 0;
    const pulse = b.bug ? twice(p, 0.63, 0.8) : 0;
    const fix = b.bug ? seg(p, 0.84 + k * 0.015, 0.93 + k * 0.015) : 0;
    const hurt = c * (1 - fix);

    tmp.copy(DIM).lerp(WHITE, seen);
    if (b.bug) tmp.lerp(RED, Math.min(1, hurt * (0.75 + pulse))).lerp(GREEN, fix);
    edges.current.color.copy(tmp);
    // windows: warm lights normally, emergency red while broken, green once fixed
    glass.current.emissive.copy(WARM);
    if (b.bug) glass.current.emissive.lerp(RED, Math.min(1, hurt * 1.2)).lerp(GREEN, fix);
    glass.current.emissiveIntensity = 0.15 + 0.75 * seen + (b.bug ? hurt * (0.4 + pulse * 0.8) + fix * 0.3 : 0);
    if (tall && beacon.current) {
      const blink = Math.sin(state.clock.elapsedTime * (b.bug && hurt > 0.1 ? 9 : 2.5) + i) > 0.2 ? 1 : 0.15;
      beacon.current.color.copy(b.bug && hurt > 0.05 ? RED : b.bug && fix > 0.05 ? GREEN : WARM).multiplyScalar(blink * (b.bug ? 1.4 : 0.9));
    }

    if (b.bug) {
      const n = crack.current.geometry.attributes.position.count;
      crack.current.geometry.setDrawRange(0, Math.floor(n * c / 2) * 2);
      crackMat.current.color.copy(RED).lerp(GREEN, fix).multiplyScalar(1 + pulse * 1.5);
      crackMat.current.opacity = 1 - fix * 0.85;
      group.current.rotation.z = -0.05 * hurt;
      group.current.position.y = -0.06 * hurt + Math.sin(state.clock.elapsedTime * 30) * 0.012 * pulse;
      beam.current.scale.y = Math.max(0.001, c);
      beamMat.current.color.copy(RED).lerp(GREEN, fix);
      beamMat.current.opacity = (0.12 + pulse * 0.3) * c;
      if (tag.current) {
        tag.current.style.opacity = String(seg(p, 0.6, 0.66));
        tag.current.dataset.fixed = fix > 0.5 ? "1" : "0";
      }
    }
    if (name.current) name.current.style.opacity = String(seen * 0.9);
  });

  return (
    <group position={[b.x, 0, b.z]}>
      <group ref={group}>
        {/* podium */}
        <mesh position={[0, 0.08, 0]}>
          <boxGeometry args={[w * 1.22, 0.16, w * 1.22]} />
          <meshStandardMaterial color="#17181b" roughness={0.8} metalness={0.2} />
        </mesh>
        {/* tower: dark glass with lit windows */}
        <mesh geometry={box} position={[0, b.h / 2, 0]}>
          <meshStandardMaterial ref={glass} color="#0e1014" roughness={0.25} metalness={0.6} emissive="#ffffff" emissiveMap={lights} emissiveIntensity={0} />
        </mesh>
        {/* floor bands */}
        {Array.from({ length: Math.max(1, Math.floor(b.h / 0.6)) }).map((_, f) => (
          <mesh key={f} position={[0, 0.6 * (f + 1), 0]}>
            <boxGeometry args={[w + 0.03, 0.025, w + 0.03]} />
            <meshStandardMaterial color="#26282d" roughness={0.6} metalness={0.5} />
          </mesh>
        ))}
        {/* roof crown, then a mast with a beacon on the taller ones */}
        <mesh position={[0, b.h + 0.06, 0]}>
          <boxGeometry args={[w * 0.72, 0.12, w * 0.72]} />
          <meshStandardMaterial color="#1c1d21" roughness={0.6} metalness={0.4} />
        </mesh>
        {tall && (
          <>
            <mesh position={[0, b.h + 0.42, 0]}>
              <cylinderGeometry args={[0.015, 0.025, 0.6, 6]} />
              <meshStandardMaterial color="#3a3a3a" metalness={0.8} roughness={0.3} />
            </mesh>
            <mesh position={[0, b.h + 0.74, 0]}>
              <sphereGeometry args={[0.045, 10, 8]} />
              <meshBasicMaterial ref={beacon} toneMapped={false} />
            </mesh>
          </>
        )}
        <lineSegments geometry={outline} position={[0, b.h / 2, 0]}>
          <lineBasicMaterial ref={edges} toneMapped={false} />
        </lineSegments>
        {b.bug && (
          <lineSegments ref={crack} geometry={cracks} position={[0, b.h / 2, 0]}>
            <lineBasicMaterial ref={crackMat} toneMapped={false} transparent />
          </lineSegments>
        )}
      </group>
      {b.bug && (
        <mesh ref={beam} position={[0, b.h, 0]}>
          <cylinderGeometry args={[0.05, 0.22, 7, 12, 1, true]} />
          <meshBasicMaterial ref={beamMat} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      )}
      <Label position={[0, 0.02, w / 2 + 0.25]} text={(b.api ? "◇ " : "") + b.id} className="font-mono text-[10px] tracking-widest text-ink/80 opacity-0" onEl={setName} />
      {b.bug && <Label position={[0, b.h + 0.55, 0]} text={b.bug} kind="tag" onEl={setTag} />}
    </group>
  );
}

function Road({ a, b, i }: { a: B; b: B; i: number }) {
  const line = useRef<THREE.Mesh>(null!);
  const mat = useRef<THREE.MeshBasicMaterial>(null!);
  const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
  useFrame(() => {
    const s = seg(progress.current, 0.08 + i * 0.012, 0.18 + i * 0.012);
    line.current.scale.x = Math.max(0.001, s);
    mat.current.opacity = 0.25 + 0.55 * s;
  });
  return (
    <group position={[(a.x + b.x) / 2, 0.005, (a.z + b.z) / 2]} rotation={[0, -Math.atan2(dz, dx), 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[len, 0.42]} />
        <meshStandardMaterial color="#151515" roughness={0.9} />
      </mesh>
      <mesh ref={line} position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[len, 0.035]} />
        <meshBasicMaterial ref={mat} color={[2.2, 1.8, 0]} toneMapped={false} transparent />
      </mesh>
    </group>
  );
}

/** A crash-test dummy walking a route. */
function Dummy({ route, colour, delay }: { route: string[]; colour: string; delay: number }) {
  const g = useRef<THREE.Group>(null!);
  const pts = useMemo(() => route.map((id) => new THREE.Vector3(at(id).x, 0, at(id).z + (at(id).w ?? 1.25) / 2 + 0.35)), [route]);
  const curve = useMemo(() => new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.2), [pts]);
  const look = useMemo(() => new THREE.Vector3(), []);
  useFrame((state) => {
    const p = progress.current;
    const t = seg(p, 0.3 + delay, 0.66 + delay);
    const vis = seg(p, 0.26, 0.32) * (1 - seg(p, 0.95, 1));
    curve.getPointAt(t, g.current.position);
    curve.getPointAt(Math.min(1, t + 0.01), look);
    if (t < 0.999) g.current.lookAt(look.x, 0, look.z);
    const walking = t > 0.001 && t < 0.999;
    g.current.position.y = walking ? Math.abs(Math.sin(state.clock.elapsedTime * 9 + delay * 40)) * 0.06 : 0;
    g.current.scale.setScalar(Math.max(0.001, vis) * 0.9);
  });
  return (
    <group ref={g}>
      <mesh position={[0, 0.32, 0]}>
        <capsuleGeometry args={[0.11, 0.26, 4, 10]} />
        <meshStandardMaterial color="#ffd400" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.6, 0]}>
        <sphereGeometry args={[0.1, 16, 12]} />
        <meshStandardMaterial color="#ffd400" roughness={0.45} />
      </mesh>
      {/* the black quarter marks of a crash-test dummy */}
      <mesh position={[0, 0.6, 0]} rotation={[0, Math.PI / 4, 0]}>
        <sphereGeometry args={[0.102, 16, 12, 0, Math.PI / 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#0a0a0a" />
      </mesh>
      <mesh position={[0, 0.6, 0]} rotation={[0, Math.PI + Math.PI / 4, 0]}>
        <sphereGeometry args={[0.102, 16, 12, 0, Math.PI / 2, Math.PI / 2, Math.PI / 2]} />
        <meshStandardMaterial color="#0a0a0a" />
      </mesh>
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.16, 0.22, 24]} />
        <meshBasicMaterial color={colour} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** The city around the app's district, built in Blender (web/scripts/make_city.py). */
const CITY_URL = "/models/city.glb";
function Skyline() {
  const { scene } = useGLTF(CITY_URL);
  useEffect(() => {
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!m || !("emissive" in m)) return;
      // windows glow softly; street lamps and roof beacons cross the bloom threshold
      if (m.name.startsWith("facade")) m.emissiveIntensity = 1.15;
      if (m.name === "lane") m.emissiveIntensity = 0.5;
    });
  }, [scene]);
  return <primitive object={scene} scale={0.42} position={[0, -0.02, 0]} />;
}
useGLTF.preload(CITY_URL);

const KEYS: [THREE.Vector3, THREE.Vector3][] = [
  [new THREE.Vector3(46, 52, 58), new THREE.Vector3(0, 0, 0)],          // the whole city at night
  [new THREE.Vector3(10, 8.5, 12), new THREE.Vector3(0, 0.6, 0)],       // zoom in on your app's district
  [new THREE.Vector3(-8, 5.5, 8.5), new THREE.Vector3(-1, 0.4, 0.4)],
  [new THREE.Vector3(1.5, 2.3, 8.2), new THREE.Vector3(1, 0.9, 1.2)],
  [new THREE.Vector3(8.5, 3.8, 6.5), new THREE.Vector3(3, 1.1, 1.2)],
  [new THREE.Vector3(11, 12, 13), new THREE.Vector3(0, 0, 0.4)],
  [new THREE.Vector3(-40, 60, 70), new THREE.Vector3(0, 0, 0)],         // pull back out over the city
];
const pos = new THREE.Vector3(), aim = new THREE.Vector3(), aimNow = new THREE.Vector3(0, 0.6, 0);

function Camera() {
  useFrame((state, d) => {
    const p = progress.current * (KEYS.length - 1);
    const i = Math.min(Math.floor(p), KEYS.length - 2), f = p - i;
    const e = f * f * (3 - 2 * f);
    pos.lerpVectors(KEYS[i][0], KEYS[i + 1][0], e);
    aim.lerpVectors(KEYS[i][1], KEYS[i + 1][1], e);
    // a slow drift and a little mouse parallax so it never feels frozen
    const t = state.clock.elapsedTime;
    pos.x += Math.sin(t * 0.15) * 0.6 + state.pointer.x * 0.8;
    pos.y += state.pointer.y * 0.4;
    const cam = state.camera.position;
    cam.set(THREE.MathUtils.damp(cam.x, pos.x, 3, d), THREE.MathUtils.damp(cam.y, pos.y, 3, d), THREE.MathUtils.damp(cam.z, pos.z, 3, d));
    aimNow.x = THREE.MathUtils.damp(aimNow.x, aim.x, 3, d);
    aimNow.y = THREE.MathUtils.damp(aimNow.y, aim.y, 3, d);
    aimNow.z = THREE.MathUtils.damp(aimNow.z, aim.z, 3, d);
    state.camera.lookAt(aimNow);
  });
  return null;
}

export default function CityScene() {
  const [dpr, setDpr] = useState(1.25);
  return (
    <Canvas dpr={dpr} camera={{ position: [46, 52, 58], fov: 38, far: 400 }} gl={{ antialias: false, powerPreference: "high-performance", stencil: false }}>
      <PerformanceMonitor onIncline={() => setDpr(1.5)} onDecline={() => setDpr(0.9)} />
      <color attach="background" args={["#0a0a0a"]} />
      <fog attach="fog" args={["#0a0a0a", 40, 150]} />
      <Stars radius={160} depth={40} count={1800} factor={3} saturation={0} fade speed={0.4} />
      <Suspense fallback={null}><Skyline /></Suspense>
      <ambientLight intensity={0.35} />
      <directionalLight position={[6, 10, 4]} intensity={0.9} color="#fff4d6" />
      <directionalLight position={[-8, 4, -6]} intensity={0.25} color="#8fa2ff" />
      <Progress />
      <Camera />

      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[17, 17]} />
        <meshStandardMaterial color="#0d0d0d" roughness={1} />
      </mesh>
      <gridHelper args={[16, 16, "#2a2a2a", "#181818"]} position={[0, 0.002, 0]} />

      {ROADS.map(([a, b], i) => <Road key={a + b} a={at(a)} b={at(b)} i={i} />)}
      {CITY.map((b, i) => <Building key={b.id} b={b} i={i} />)}

      <Dummy route={["/", "/products", "/products/1", "/signup"]} colour="#b794f6" delay={0} />
      <Dummy route={["/", "/cart", "/checkout", "api/orders"]} colour="#5cc8ff" delay={0.02} />
      <Dummy route={["/", "/signup", "/checkout"]} colour="#ff7ac6" delay={0.04} />
      <Dummy route={["/", "/cart", "api/cart"]} colour="#8fa2ff" delay={0.01} />
      <Dummy route={["/", "/deals"]} colour="#f2f0e6" delay={0.03} />

      <EffectComposer multisampling={2}>
        <Bloom mipmapBlur luminanceThreshold={1} intensity={1.1} />
        <Vignette offset={0.25} darkness={0.75} />
      </EffectComposer>
    </Canvas>
  );
}
