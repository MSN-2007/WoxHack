export default function TruckPageTransition({ visible }: { visible: boolean }) {
  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] bg-[#F7F6F0] flex flex-col items-center justify-center overflow-hidden pointer-events-none"
      aria-live="polite"
      aria-label="Entering CargoLoop Dashboard"
    >
      {/* Driving Big CargoLoop Truck */}
      <div className="w-full flex flex-col items-center justify-center relative">
        <div className="cl-truck-drive">
          <svg
            viewBox="0 0 420 175"
            className="w-[320px] sm:w-[440px] md:w-[500px] h-auto"
            role="img"
            aria-label="CargoLoop delivery truck driving into dashboard"
          >
            {/* Subtle ground shadow */}
            <ellipse cx="206" cy="154" rx="166" ry="8" fill="#202622" opacity="0.14" />

            {/* Truck Chassis & Body with subtle suspension bounce */}
            <g className="cl-truck-body-bounce">
              {/* Rear Ivory Corrugated Cargo Container */}
              <rect
                x="28"
                y="24"
                width="244"
                height="100"
                rx="6"
                fill="#FFFFFF"
                stroke="#173F35"
                strokeWidth="3"
              />
              {/* Corrugation vertical ribs */}
              {Array.from({ length: 10 }).map((_, i) => (
                <line
                  key={i}
                  x1={50 + i * 22}
                  y1="30"
                  x2={50 + i * 22}
                  y2="118"
                  stroke="#E3E1D8"
                  strokeWidth="2.5"
                />
              ))}

              {/* Terracotta & Forest Green Diagonal Brand Stripes */}
              <polygon points="186,122 222,26 244,26 208,122" fill="#D77B55" />
              <polygon points="218,122 254,26 270,26 270,84 256,122" fill="#173F35" />

              {/* CargoLoop Branding on Container */}
              <text
                x="48"
                y="76"
                fill="#173F35"
                fontSize="24"
                fontWeight="800"
                fontFamily="Manrope, sans-serif"
              >
                CargoLoop
              </text>
              <text
                x="49"
                y="96"
                fill="#5A635D"
                fontSize="10"
                fontWeight="600"
                fontFamily="IBM Plex Mono, monospace"
                letterSpacing="1.2"
              >
                NO WASTED MILES
              </text>

              {/* Chassis Rail */}
              <rect x="34" y="124" width="332" height="12" rx="3" fill="#202622" />

              {/* Forest Green Tractor Cab */}
              <path
                d="M278 46 H336 C348 46 356 54 362 68 L374 96 V126 H278 Z"
                fill="#173F35"
                stroke="#102E27"
                strokeWidth="2.5"
              />
              {/* Windshield */}
              <path
                d="M306 56 H335 C342 56 347 61 351 70 L358 88 H306 Z"
                fill="#EDF2E8"
              />
              {/* Headlight */}
              <rect x="366" y="102" width="10" height="8" rx="2" fill="#D77B55" />
              {/* Exhaust Pipe */}
              <rect x="271" y="34" width="5" height="62" rx="2" fill="#5A635D" />
            </g>

            {/* Spinning Wheels */}
            {[92, 142, 326].map((cx) => (
              <g key={cx} className="cl-wheel-spin">
                <circle cx={cx} cy="136" r="20" fill="#202622" stroke="#F7F6F0" strokeWidth="2" />
                <circle cx={cx} cy="136" r="9" fill="#B7C9A8" />
                <line x1={cx - 8} y1="136" x2={cx + 8} y2="136" stroke="#173F35" strokeWidth="2.5" />
                <line x1={cx} y1="128" x2={cx} y2="144" stroke="#173F35" strokeWidth="2.5" />
              </g>
            ))}
          </svg>
        </div>

        {/* Scrolling Highway Road Line */}
        <div className="w-full max-w-3xl h-1.5 bg-[#E3E1D8] rounded-full overflow-hidden -mt-2 relative">
          <div className="cl-road-scroll flex gap-8 w-[200%]">
            {Array.from({ length: 24 }).map((_, i) => (
              <span key={i} className="w-16 h-1.5 bg-[#173F35]/60 rounded-full shrink-0" />
            ))}
          </div>
        </div>
      </div>

      {/* Minimal Label */}
      <div className="mt-8 text-center">
        <div className="font-display font-bold text-base text-[#173F35]">CargoLoop</div>
        <div className="font-mono text-xs text-[#5A635D] mt-0.5">Loading dashboard...</div>
      </div>
    </div>
  );
}
