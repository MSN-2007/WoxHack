"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";

const v = new THREE.Vector3();

/**
 * A text label pinned to a point in the 3D scene. Plain DOM moved every frame
 * (lighter than drei's <Html>, which mounts a React root per label).
 * kind "tag" = red bug tag that turns into "✓ fixed" when its data-fixed is "1".
 */
export function Label({ position, text, kind = "plain", className = "", onEl }: {
  position: [number, number, number];
  text: string;
  kind?: "plain" | "tag";
  className?: string;
  onEl?: (el: HTMLDivElement) => void;
}) {
  const gl = useThree((s) => s.gl);
  const anchor = useRef<THREE.Group>(null!);
  const box = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = document.createElement("div");
    el.className = `pointer-events-none absolute left-0 top-0 whitespace-nowrap ${kind === "tag" ? "city-tag" : ""} ${className}`;
    el.replaceChildren();
    if (kind === "tag") {
      const a = document.createElement("span"); a.className = "broken"; a.textContent = text;
      const b = document.createElement("span"); b.className = "fixed"; b.textContent = "✓ fixed";
      el.append(a, b);
      el.style.opacity = "0";
    } else {
      el.textContent = text;
    }
    gl.domElement.parentElement?.appendChild(el);
    box.current = el;
    onEl?.(el);
    return () => { el.remove(); box.current = null; };
  }, [gl, text, kind, className, onEl]);

  useFrame(({ camera, size }) => {
    const el = box.current;
    if (!el) return;
    anchor.current.getWorldPosition(v).project(camera);
    if (v.z > 1) { el.style.visibility = "hidden"; return; }
    el.style.visibility = "visible";
    el.style.transform = `translate3d(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px, 0) translate(-50%, -50%)`;
  });

  return <group ref={anchor} position={position} />;
}
