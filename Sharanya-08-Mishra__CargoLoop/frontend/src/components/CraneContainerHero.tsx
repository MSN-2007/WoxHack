import { useState } from 'react';
import { RotateCcw } from 'lucide-react';

export default function CraneContainerHero() {
  const [replayKey, setReplayKey] = useState(0);

  return (
    <div className="relative w-full bg-white border border-[#E3E1D8] rounded-[12px] overflow-hidden select-none">
      {/* Editorial Background Typography (Inspired by reference) */}
      <div className="relative h-[380px] sm:h-[430px] flex flex-col justify-between p-6 sm:p-8 bg-gradient-to-b from-[#FAFAF7] to-[#FFFFFF]">
        <div className="font-display font-extrabold text-5xl sm:text-6xl tracking-tight text-[#202622] leading-none z-0">
          Precision
        </div>

        <div className="font-display font-extrabold text-5xl sm:text-6xl tracking-tight text-[#202622] leading-none text-right z-0">
          Delivery
        </div>

        {/* Suspended 3D Corrugated Shipping Container Dropping on Crane Pulley */}
        <div
          key={replayKey}
          className="absolute inset-0 flex items-start justify-center pointer-events-none z-10"
        >
          <svg
            viewBox="0 0 520 390"
            className="w-full max-w-[490px] h-auto cl-crane-drop"
            role="img"
            aria-label="CargoLoop corrugated shipping container lowered by crane pulley"
          >
            <defs>
              <linearGradient id="frontFace" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#F5F4EE" />
                <stop offset="100%" stopColor="#E4E2D8" />
              </linearGradient>
              <linearGradient id="sideFace" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#DCDAD0" />
                <stop offset="100%" stopColor="#C9C6BA" />
              </linearGradient>
              <linearGradient id="bottomFace" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#B8B5A8" />
                <stop offset="100%" stopColor="#9C9A8E" />
              </linearGradient>
            </defs>

            {/* Vertical Crane Hoist Cables */}
            <line x1="255" y1="0" x2="255" y2="52" stroke="#5A635D" strokeWidth="2.4" />
            <line x1="265" y1="0" x2="265" y2="52" stroke="#5A635D" strokeWidth="2.4" />

            {/* Crane Pulley Block & Hook */}
            <rect x="247" y="48" width="26" height="24" rx="12" fill="#202622" />
            <circle cx="260" cy="60" r="7" fill="#5A635D" stroke="#F7F6F0" strokeWidth="1.5" />
            <path
              d="M260 72 V84 C260 91 251 92 251 86"
              fill="none"
              stroke="#202622"
              strokeWidth="3.2"
              strokeLinecap="round"
            />

            {/* 4 Steel Sling Cables to Container Corner Castings */}
            <line x1="258" y1="86" x2="108" y2="162" stroke="#5A635D" strokeWidth="1.6" />
            <line x1="260" y1="86" x2="318" y2="128" stroke="#5A635D" strokeWidth="1.8" />
            <line x1="262" y1="86" x2="412" y2="152" stroke="#5A635D" strokeWidth="1.6" />
            <line x1="259" y1="86" x2="215" y2="145" stroke="#8C948E" strokeWidth="1.2" opacity="0.65" />

            {/* Container Bottom Face */}
            <polygon points="108,298 318,274 412,296 202,318" fill="url(#bottomFace)" />

            {/* Container Front-Left Main Face (Corrugated) */}
            <polygon
              points="108,162 318,128 318,274 108,298"
              fill="url(#frontFace)"
              stroke="#B8B5A8"
              strokeWidth="1.5"
            />

            {/* Corrugation Ribs on Front Face */}
            {Array.from({ length: 14 }).map((_, i) => {
              const t = (i + 1) / 15;
              const x = 108 + (318 - 108) * t;
              const yTop = 162 + (128 - 162) * t + 6;
              const yBot = 298 + (274 - 298) * t - 6;
              return (
                <line
                  key={`f-${i}`}
                  x1={x}
                  y1={yTop}
                  x2={x}
                  y2={yBot}
                  stroke="#D3D0C5"
                  strokeWidth="3"
                />
              );
            })}

            {/* Terracotta & Forest Green CargoLoop Diagonal Stripes on Front Face */}
            <polygon points="222,268 264,176 264,230 222,282" fill="#D77B55" opacity="0.92" />
            <polygon points="266,262 308,168 308,224 266,276" fill="#173F35" opacity="0.92" />

            {/* CargoLoop Branding on Container */}
            <text
              x="126"
              y="246"
              fill="#173F35"
              fontSize="16"
              fontWeight="800"
              fontFamily="Manrope, sans-serif"
              transform="skewY(-9)"
            >
              CargoLoop
            </text>
            <text
              x="126"
              y="262"
              fill="#D77B55"
              fontSize="10"
              fontWeight="600"
              fontFamily="IBM Plex Mono, monospace"
              transform="skewY(-9)"
            >
              NO WASTED MILES
            </text>

            {/* Container Right-End Door Face */}
            <polygon
              points="318,128 412,152 412,296 318,274"
              fill="url(#sideFace)"
              stroke="#A9A699"
              strokeWidth="1.5"
            />

            {/* Door Locking Bars */}
            {[0.25, 0.45, 0.62, 0.8].map((t, idx) => {
              const x = 318 + (412 - 318) * t;
              const yTop = 128 + (152 - 128) * t + 5;
              const yBot = 274 + (296 - 274) * t - 5;
              return (
                <line
                  key={`d-${idx}`}
                  x1={x}
                  y1={yTop}
                  x2={x}
                  y2={yBot}
                  stroke="#8C897C"
                  strokeWidth="2"
                />
              );
            })}

            {/* Terracotta Accent Mark on Right Side */}
            <polygon points="334,254 366,216 366,246 334,264" fill="#D77B55" opacity="0.88" />
            <polygon points="370,262 400,224 400,256 370,272" fill="#173F35" opacity="0.88" />

            {/* Forest Green Corner Castings */}
            <rect x="103" y="158" width="9" height="9" rx="1.5" fill="#173F35" />
            <rect x="313" y="124" width="9" height="9" rx="1.5" fill="#173F35" />
            <rect x="407" y="148" width="9" height="9" rx="1.5" fill="#173F35" />
            <rect x="103" y="293" width="9" height="9" rx="1.5" fill="#173F35" />
            <rect x="313" y="269" width="9" height="9" rx="1.5" fill="#173F35" />
            <rect x="407" y="291" width="9" height="9" rx="1.5" fill="#173F35" />
          </svg>
        </div>

        {/* Soft Ground Shadow Beneath Suspended Container */}
        <div
          key={`sh-${replayKey}`}
          className="absolute bottom-7 left-1/2 -translate-x-1/2 w-64 h-6 rounded-full bg-[#202622] blur-xl cl-crane-shadow pointer-events-none"
        />
      </div>

      {/* Subtle Replay Control */}
      <button
        onClick={() => setReplayKey((k) => k + 1)}
        className="absolute top-3 right-3 z-20 p-1.5 rounded-[6px] bg-white/90 border border-[#E3E1D8] text-[#5A635D] hover:text-[#173F35] transition"
        title="Replay container drop animation"
        aria-label="Replay container drop animation"
      >
        <RotateCcw className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
