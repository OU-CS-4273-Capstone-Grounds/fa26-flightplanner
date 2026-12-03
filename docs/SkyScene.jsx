import React from "react";

// Decorative sky backdrop for the landing page.
// Clouds are plain ellipses run through SVG fractal-noise filters, which turns
// them into soft, irregular cumulus shapes without any image assets.

// Deterministic pseudo-random numbers so the cloud bank looks the same every load.
function seeded(n) {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

const CUMULUS_LARGE = [
  [150, 235, 105, 55], [270, 200, 125, 90], [395, 222, 110, 72],
  [215, 160, 78, 68], [320, 128, 92, 86], [425, 175, 72, 62],
  [110, 255, 85, 38], [490, 252, 85, 35], [300, 255, 210, 42],
];

const CUMULUS_SMALL = [
  [110, 150, 70, 40], [190, 120, 82, 66], [275, 140, 68, 50],
  [160, 95, 52, 48], [230, 82, 50, 46], [200, 165, 130, 30],
];

const CIRRUS = [
  [400, 100, 330, 16], [290, 78, 210, 9], [540, 122, 230, 11], [470, 92, 140, 7],
];

const CLOUD_BANK = Array.from({ length: 26 }, (_, i) => [
  i * 66 - 20 + seeded(i) * 30,
  150 + seeded(i + 40) * 55,
  80 + seeded(i + 80) * 70,
  55 + seeded(i + 120) * 40,
]);

const CLOUD_BANK_TOPS = CLOUD_BANK.map(([cx, cy, rx, ry]) => [cx, cy, rx * 0.92, ry * 0.85]);

function Puffs({ puffs }) {
  return puffs.map(([cx, cy, rx, ry], index) => (
    <ellipse key={index} cx={cx} cy={cy} rx={rx} ry={ry} />
  ));
}

// One cloud = shaded underside + lit body + bright sun-facing highlight.
function Cumulus({ className, viewBox, puffs }) {
  return (
    <div className={`sky-cloud ${className}`}>
      <svg viewBox={viewBox}>
        <g filter="url(#cloud-shade)" fill="#8ea6c2" opacity="0.7" transform="translate(-6 22)">
          <Puffs puffs={puffs} />
        </g>
        <g filter="url(#cloud-body)" fill="#eef4fa">
          <Puffs puffs={puffs} />
        </g>
        <g filter="url(#cloud-body)" fill="#ffffff" transform="translate(14 -16) scale(0.97)">
          <Puffs puffs={puffs} />
        </g>
      </svg>
    </div>
  );
}

function CloudFilters() {
  return (
    <svg className="sky-defs" width="0" height="0" focusable="false">
      <defs>
        <filter id="cloud-body" x="-35%" y="-45%" width="170%" height="190%">
          <feTurbulence type="fractalNoise" baseFrequency="0.011" numOctaves="5" seed="7" result="noise" />
          <feGaussianBlur in="SourceGraphic" stdDeviation="13" result="soft" />
          <feDisplacementMap in="soft" in2="noise" scale="85" xChannelSelector="R" yChannelSelector="B" result="shape" />
          <feGaussianBlur in="shape" stdDeviation="1.5" />
        </filter>
        <filter id="cloud-shade" x="-35%" y="-45%" width="170%" height="190%">
          <feTurbulence type="fractalNoise" baseFrequency="0.011" numOctaves="4" seed="7" result="noise" />
          <feGaussianBlur in="SourceGraphic" stdDeviation="20" result="soft" />
          <feDisplacementMap in="soft" in2="noise" scale="90" xChannelSelector="R" yChannelSelector="B" />
        </filter>
        <filter id="cloud-cirrus" x="-30%" y="-150%" width="160%" height="400%">
          <feTurbulence type="fractalNoise" baseFrequency="0.003 0.06" numOctaves="4" seed="3" result="noise" />
          <feGaussianBlur in="SourceGraphic" stdDeviation="14 3" result="soft" />
          <feDisplacementMap in="soft" in2="noise" scale="55" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
  );
}

export default function SkyScene() {
  return (
    <div className="sky-scene" aria-hidden="true">
      <CloudFilters />

      <div className="sky-cloud cloud-cirrus">
        <svg viewBox="0 0 800 200">
          <g filter="url(#cloud-cirrus)" fill="#ffffff"><Puffs puffs={CIRRUS} /></g>
        </svg>
      </div>
      <Cumulus className="cloud-bg-1" viewBox="0 0 600 320" puffs={CUMULUS_LARGE} />
      <Cumulus className="cloud-bg-2" viewBox="0 0 400 220" puffs={CUMULUS_SMALL} />

      <div className="sky-cloud cloud-bank">
        <svg viewBox="0 0 1600 360" preserveAspectRatio="xMidYMax slice">
          <rect x="-200" y="230" width="2000" height="300" fill="#dbe7f2" filter="url(#cloud-body)" />
          <g filter="url(#cloud-shade)" fill="#b4c7dc"><Puffs puffs={CLOUD_BANK} /></g>
          <g filter="url(#cloud-body)" fill="#f4f8fc" transform="translate(10 -18)"><Puffs puffs={CLOUD_BANK_TOPS} /></g>
        </svg>
      </div>

      <div className="sky-sun" />
      <Cumulus className="hero-cloud" viewBox="0 0 600 320" puffs={CUMULUS_LARGE} />
    </div>
  );
}
