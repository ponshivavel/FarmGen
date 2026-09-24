import React from 'react';

interface FarmGenLogoProps {
  size?: number | 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  className?: string;
  id?: string;
  variant?: 'full' | 'icon-only';
}

/**
 * FarmGen Logo component representing the circular agritech emblem:
 * - Radiant golden harvest sun with beaming light rays
 * - Thriving 5-leaf crop plant in emerald and spring greens
 * - Classic golden farm plow turning the soil on the left
 * - Sweeping ripe golden paddy/wheat grain stalks on the right
 * - Ornate botanical crest wreath border
 */
export const FarmGenLogo: React.FC<FarmGenLogoProps> = ({
  size = 'md',
  showText = false,
  className = '',
  id = 'farmgen-brand-logo',
  variant = 'icon-only',
}) => {
  const pixelSize = typeof size === 'number'
    ? size
    : size === 'sm'
    ? 30
    : size === 'md'
    ? 40
    : size === 'lg'
    ? 50
    : 68;

  return (
    <div
      id={id}
      className={`inline-flex items-center gap-3 select-none ${className}`}
    >
      <div
        style={{ width: pixelSize, height: pixelSize }}
        className="relative flex-shrink-0 flex items-center justify-center rounded-full bg-[#FCFCF9] p-0.5 shadow-sm shadow-emerald-950/15 ring-1 ring-emerald-700/20 hover:ring-emerald-600/50 hover:shadow-md transition-all duration-300 group"
      >
        <svg
          viewBox="0 0 200 200"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full transform group-hover:scale-105 transition-transform duration-300"
          aria-label="FarmGen Logo Emblem"
        >
          <defs>
            <linearGradient id="compFgSunGrad" x1="100" y1="46" x2="100" y2="94" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FCD34D" />
              <stop offset="40%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>

            <linearGradient id="compFgPlowGold" x1="40" y1="90" x2="120" y2="165" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="30%" stopColor="#F59E0B" />
              <stop offset="70%" stopColor="#D97706" />
              <stop offset="100%" stopColor="#92400E" />
            </linearGradient>

            <linearGradient id="compFgPlowDark" x1="60" y1="130" x2="115" y2="165" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#B45309" />
              <stop offset="100%" stopColor="#78350F" />
            </linearGradient>

            <linearGradient id="compFgWheatGold" x1="100" y1="150" x2="165" y2="75" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#D97706" />
              <stop offset="50%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#FCD34D" />
            </linearGradient>

            <linearGradient id="compFgLeafDark" x1="100" y1="140" x2="70" y2="70" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#14532D" />
              <stop offset="100%" stopColor="#166534" />
            </linearGradient>

            <linearGradient id="compFgLeafLight" x1="100" y1="140" x2="130" y2="70" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#15803D" />
              <stop offset="50%" stopColor="#22C55E" />
              <stop offset="100%" stopColor="#4ADE80" />
            </linearGradient>

            <linearGradient id="compFgBorderGreen" x1="20" y1="20" x2="180" y2="180" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#14532D" />
              <stop offset="50%" stopColor="#166534" />
              <stop offset="100%" stopColor="#0F381E" />
            </linearGradient>
          </defs>

          {/* Background Base Circle */}
          <circle cx="100" cy="100" r="92" fill="#FCFCF9" />

          {/* Outer Ornate Wreath Ring */}
          <circle cx="100" cy="100" r="82" stroke="url(#compFgBorderGreen)" strokeWidth="2.5" />
          <circle cx="100" cy="100" r="76" stroke="url(#compFgBorderGreen)" strokeWidth="1" strokeDasharray="2 3" opacity="0.6" />

          {/* Decorative Crest Florets around Perimeter */}
          <path d="M 100 8 C 96 13 97 17 100 19 C 103 17 104 13 100 8 Z" fill="#166534" />
          <circle cx="100" cy="11" r="1.5" fill="#F59E0B" />
          <path d="M 94 14 C 97 17 99 18 100 19 C 101 18 103 17 106 14" stroke="#166534" strokeWidth="1.2" fill="none" />

          <path d="M 100 192 C 96 187 97 183 100 181 C 103 183 104 187 100 192 Z" fill="#166534" />
          <circle cx="100" cy="189" r="1.5" fill="#F59E0B" />

          <path d="M 8 100 C 13 96 17 97 19 100 C 17 103 13 104 8 100 Z" fill="#166534" />
          <circle cx="11" cy="100" r="1.5" fill="#F59E0B" />

          <path d="M 192 100 C 187 96 183 97 181 100 C 183 103 187 104 192 100 Z" fill="#166534" />
          <circle cx="189" cy="100" r="1.5" fill="#F59E0B" />

          <circle cx="158" cy="42" r="2" fill="#F59E0B" />
          <path d="M 154 46 Q 163 37 165 42 Q 159 49 154 46 Z" fill="#166534" />

          <circle cx="158" cy="158" r="2" fill="#F59E0B" />
          <path d="M 154 154 Q 163 163 165 158 Q 159 151 154 154 Z" fill="#166534" />

          <circle cx="42" cy="158" r="2" fill="#F59E0B" />
          <path d="M 46 154 Q 37 163 35 158 Q 41 151 46 154 Z" fill="#166534" />

          <circle cx="42" cy="42" r="2" fill="#F59E0B" />
          <path d="M 46 46 Q 37 37 35 42 Q 41 49 46 46 Z" fill="#166534" />

          <g stroke="#166534" strokeWidth="1.4" fill="none" opacity="0.85">
            <path d="M 72 23 Q 86 17 100 19 Q 114 17 128 23" />
            <path d="M 72 177 Q 86 183 100 181 Q 114 183 128 177" />
            <path d="M 23 72 Q 17 86 19 100 Q 17 114 23 128" />
            <path d="M 177 72 Q 183 86 181 100 Q 183 114 177 128" />
          </g>

          {/* Radiant Golden Sun */}
          <g fill="url(#compFgSunGrad)">
            <polygon points="98.5,66 100,34 101.5,66" />
            <polygon points="107,67 114,37 109,68" />
            <polygon points="93,67 86,37 91,68" />
            <polygon points="115,70 128,43 117,72" />
            <polygon points="85,70 72,43 83,72" />
            <polygon points="122,76 140,53 123,78" />
            <polygon points="78,76 60,53 77,78" />
            <polygon points="127,82 149,66 128,85" />
            <polygon points="73,82 51,66 72,85" />
            <polygon points="130,90 154,82 130,93" />
            <polygon points="70,90 46,82 70,93" />
          </g>
          <circle cx="100" cy="82" r="26" fill="url(#compFgSunGrad)" />

          {/* Golden Wheat / Paddy Stalks (Right) */}
          <path d="M 105 152 Q 135 150 152 120 Q 163 98 148 76" stroke="#B45309" strokeWidth="1.8" fill="none" />
          <path d="M 115 142 Q 140 135 148 108 Q 152 94 138 86" stroke="#B45309" strokeWidth="1.2" fill="none" opacity="0.8" />

          <g fill="url(#compFgWheatGold)" stroke="#B45309" strokeWidth="0.8">
            <ellipse cx="147" cy="78" rx="4.5" ry="2.6" transform="rotate(-35 147 78)" />
            <ellipse cx="154" cy="83" rx="4.8" ry="2.7" transform="rotate(-20 154 83)" />
            <ellipse cx="158" cy="90" rx="5" ry="2.8" transform="rotate(-5 158 90)" />
            <ellipse cx="160" cy="99" rx="5.2" ry="2.9" transform="rotate(15 160 99)" />
            <ellipse cx="159" cy="108" rx="5.2" ry="2.9" transform="rotate(35 159 108)" />
            <ellipse cx="156" cy="117" rx="5" ry="2.8" transform="rotate(55 156 117)" />
            <ellipse cx="150" cy="125" rx="4.8" ry="2.7" transform="rotate(70 150 125)" />
            <ellipse cx="143" cy="133" rx="4.5" ry="2.6" transform="rotate(85 143 133)" />

            <ellipse cx="138" cy="88" rx="4" ry="2.3" transform="rotate(-40 138 88)" />
            <ellipse cx="144" cy="95" rx="4.2" ry="2.4" transform="rotate(-15 144 95)" />
            <ellipse cx="147" cy="103" rx="4.5" ry="2.5" transform="rotate(10 147 103)" />
            <ellipse cx="146" cy="112" rx="4.5" ry="2.5" transform="rotate(35 146 112)" />
            <ellipse cx="142" cy="120" rx="4.2" ry="2.4" transform="rotate(60 142 120)" />
          </g>

          {/* Furrows & Lower Foliage */}
          <path d="M 40 152 C 34 135 34 112 40 102 C 43 118 46 138 52 148 Z" fill="#166534" opacity="0.9" />
          <path d="M 48 155 C 44 140 46 122 52 110 C 53 125 56 142 62 153 Z" fill="#22C55E" opacity="0.8" />
          <path d="M 42 165 C 65 150 95 154 125 165 C 105 168 70 168 42 165 Z" fill="#14532D" />
          <path d="M 55 170 C 80 158 115 160 140 172 C 115 175 80 175 55 170 Z" fill="#0F381E" opacity="0.8" />

          {/* Golden Plow */}
          <g id="component-plow-tool">
            <path d="M 39 90 C 39 88 43 88 45 91 L 46 95 L 42 95 Z" fill="#F59E0B" stroke="#92400E" strokeWidth="0.8" />
            <polygon points="41,92 46,94 73,148 67,150" fill="url(#compFgPlowGold)" stroke="#92400E" strokeWidth="1" />
            <polygon points="44,93 46,94 73,148 71,149" fill="#78350F" opacity="0.4" />
            <polygon points="68,146 124,163 76,166" fill="url(#compFgPlowGold)" stroke="#78350F" strokeWidth="1" />
            <polygon points="76,166 124,163 75,170" fill="url(#compFgPlowDark)" />
            <polygon points="66,134 92,148 68,146" fill="url(#compFgPlowGold)" stroke="#92400E" strokeWidth="0.8" />
          </g>

          {/* Central Thriving Green Plant */}
          <path d="M 100 152 C 100 130 100 100 100 70" stroke="#14532D" strokeWidth="3" strokeLinecap="round" />
          <path d="M 100 152 C 100 130 100 100 100 70" stroke="#4ADE80" strokeWidth="1" strokeLinecap="round" />

          {/* Leaf 1: Top Center Vertical Leaf */}
          <g>
            <path d="M 100 68 C 94 76 94 88 100 95 Z" fill="url(#compFgLeafDark)" />
            <path d="M 100 68 C 106 76 106 88 100 95 Z" fill="url(#compFgLeafLight)" />
            <line x1="100" y1="68" x2="100" y2="95" stroke="#BBF7D0" strokeWidth="0.8" />
          </g>

          {/* Leaf 2: Upper Left Leaf */}
          <g>
            <path d="M 100 90 C 85 88 74 76 72 70 C 82 80 92 86 100 90 Z" fill="url(#compFgLeafDark)" />
            <path d="M 100 90 C 90 84 80 77 72 70 C 80 67 92 73 100 90 Z" fill="url(#compFgLeafLight)" />
            <path d="M 100 90 Q 84 80 72 70" stroke="#BBF7D0" strokeWidth="0.8" fill="none" />
          </g>

          {/* Leaf 3: Upper Right Leaf */}
          <g>
            <path d="M 100 90 C 115 88 126 76 128 70 C 118 80 108 86 100 90 Z" fill="url(#compFgLeafDark)" />
            <path d="M 100 90 C 110 84 120 77 128 70 C 120 67 108 73 100 90 Z" fill="url(#compFgLeafLight)" />
            <path d="M 100 90 Q 116 80 128 70" stroke="#BBF7D0" strokeWidth="0.8" fill="none" />
          </g>

          {/* Leaf 4: Lower Left Broad Leaf */}
          <g>
            <path d="M 100 115 C 80 114 66 100 64 92 C 76 105 88 112 100 115 Z" fill="url(#compFgLeafDark)" />
            <path d="M 100 115 C 88 108 76 99 64 92 C 75 87 90 95 100 115 Z" fill="url(#compFgLeafLight)" />
            <path d="M 100 115 Q 80 103 64 92" stroke="#BBF7D0" strokeWidth="1" fill="none" />
          </g>

          {/* Leaf 5: Lower Right Broad Leaf */}
          <g>
            <path d="M 100 115 C 120 114 134 100 136 92 C 124 105 112 112 100 115 Z" fill="url(#compFgLeafDark)" />
            <path d="M 100 115 C 112 108 124 99 136 92 C 125 87 110 95 100 115 Z" fill="url(#compFgLeafLight)" />
            <path d="M 100 115 Q 120 103 136 92" stroke="#BBF7D0" strokeWidth="1" fill="none" />
          </g>

          {/* Lower Sprout Base Calyx */}
          <path d="M 96 142 Q 100 135 104 142 Q 100 148 96 142 Z" fill="#22C55E" />
        </svg>
      </div>

      {(showText || variant === 'full') && (
        <div className="flex flex-col text-left">
          <div className="flex items-baseline">
            <span className="font-extrabold text-xl sm:text-2xl tracking-tight text-slate-900">
              Farm
            </span>
            <span className="font-extrabold text-xl sm:text-2xl tracking-tight text-emerald-600">
              Gen
            </span>
          </div>
          <span className="text-[10px] sm:text-[11px] font-semibold tracking-wider uppercase text-emerald-800 -mt-1">
            Smart Agriculture
          </span>
        </div>
      )}
    </div>
  );
};
