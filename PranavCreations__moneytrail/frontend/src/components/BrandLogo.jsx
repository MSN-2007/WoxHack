export default function BrandLogo({ size = 34, showSubtitle = false }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className="relative flex items-center justify-center rounded-xl shadow-md"
        style={{
          width: size,
          height: size,
          background: "linear-gradient(135deg, #4169E1 0%, #7955E8 100%)",
          boxShadow: "0 6px 18px -4px rgba(65, 105, 225, 0.45)",
        }}
      >
        <svg
          width={size * 0.62}
          height={size * 0.62}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M12 2.5L4.5 5.8V11.6C4.5 16.5 7.7 20.9 12 22.2C16.3 20.9 19.5 16.5 19.5 11.6V5.8L12 2.5Z"
            stroke="white"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="11.5" r="2.1" fill="white" />
          <ellipse
            cx="12"
            cy="11.5"
            rx="5.2"
            ry="2.2"
            transform="rotate(35 12 11.5)"
            stroke="rgba(255,255,255,0.85)"
            strokeWidth="1.2"
          />
          <ellipse
            cx="12"
            cy="11.5"
            rx="5.2"
            ry="2.2"
            transform="rotate(-35 12 11.5)"
            stroke="rgba(255,255,255,0.85)"
            strokeWidth="1.2"
          />
        </svg>
      </div>
      <div className="leading-tight">
        <span className="font-display text-[15px] font-extrabold tracking-tight text-[#171717]">
          MONEY<span className="text-[#4169E1]">TRAIL</span>
        </span>
        {showSubtitle && (
          <div className="text-[11px] font-medium text-[#777777]">
            Quantum AML Intelligence
          </div>
        )}
      </div>
    </div>
  );
}
