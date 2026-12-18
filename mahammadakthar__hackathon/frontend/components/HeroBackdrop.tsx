"use client";

import React from "react";

export function HeroBackdrop() {
  return (
    <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
      <svg
        viewBox="0 0 1440 620"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full opacity-55"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="obsidianGlow" cx="50%" cy="35%" r="55%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
            <stop offset="45%" stopColor="#ffffff" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="ribStroke" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.02" />
            <stop offset="50%" stopColor="#ffffff" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <rect width="1440" height="620" fill="url(#obsidianGlow)" />
        {Array.from({ length: 18 }).map((_, idx) => {
          const y = 70 + idx * 28;
          const amp = 32 + (idx % 5) * 9;
          return (
            <path
              key={idx}
              d={`M -60 ${y} Q 360 ${y - amp} 720 ${y} T 1500 ${y}`}
              fill="none"
              stroke="url(#ribStroke)"
              strokeWidth={idx % 3 === 0 ? "1.3" : "0.75"}
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/30 to-black" />
    </div>
  );
}
