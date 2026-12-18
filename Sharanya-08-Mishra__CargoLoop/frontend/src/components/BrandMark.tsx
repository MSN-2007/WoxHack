interface BrandMarkProps {
  compact?: boolean;
  dark?: boolean;
}

export default function BrandMark({ compact = false, dark = false }: BrandMarkProps) {
  const strokeColor = dark ? '#F7F6F0' : '#173F35';
  const accentColor = '#D77B55';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect
          x="1.5"
          y="1.5"
          width="25"
          height="25"
          rx="6"
          stroke={strokeColor}
          strokeWidth="1.75"
        />
        {/* Continuous route loop */}
        <path
          d="M8 10.5H17.5C19.433 10.5 21 12.067 21 14C21 15.933 19.433 17.5 17.5 17.5H10.5C8.567 17.5 7 15.933 7 14"
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="8" cy="10.5" r="2" fill={accentColor} />
        <circle cx="20" cy="17.5" r="2" fill={strokeColor} />
      </svg>
      {!compact && (
        <span
          className={`font-display font-extrabold text-[17px] tracking-tight ${
            dark ? 'text-[#F7F6F0]' : 'text-[#202622]'
          }`}
        >
          CargoLoop
        </span>
      )}
    </div>
  );
}
