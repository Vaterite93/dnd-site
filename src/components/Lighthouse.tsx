/** Lighthouse at night, drawn for the front page and the sign-in screen. */
export function Lighthouse() {
  return (
    <svg className="hero-art" viewBox="0 0 1200 420" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#16296f" /><stop offset="1" stopColor="#4c74c9" /></linearGradient>
        <linearGradient id="beam" x1="1" x2="0"><stop offset="0" stopColor="#ffe9a8" stopOpacity=".95" /><stop offset="1" stopColor="#ffe9a8" stopOpacity="0" /></linearGradient>
      </defs>
      <rect width="1200" height="420" fill="url(#sky)" />
      {[[620, 50], [700, 110], [790, 40], [1090, 60], [1150, 130], [560, 130], [1040, 25], [860, 85], [470, 60], [380, 30]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 2 : 3} fill="#fff" />)}
      <circle cx="1100" cy="110" r="38" fill="#f6f1df" /><circle cx="1086" cy="102" r="34" fill="#2a4596" />
      <path d="M940 128 300 20V200L940 146z" fill="url(#beam)" />
      <path d="M0 300C140 250 240 262 340 286S560 240 700 292 900 300 1200 262V420H0z" fill="#2c4da6" />
      <path d="M720 330C780 262 830 252 880 238c60-14 110-8 150 20 60 40 110 40 170 62V420H700z" fill="#122258" />
      <path d="M1030 258c60 40 110 40 170 62V420H960z" fill="#0c1842" />
      <path d="M916 250 926 158h34l10 92z" fill="#f6f1df" /><path d="M943 158h17l10 92h-27z" fill="#c9d0e6" />
      <path d="M922.5 190h41l2.5 24h-46z" fill="#d43f22" /><path d="M943 190h20.500l2.5 24h-23z" fill="#a52c17" />
      <path d="M918 158h50v-6h-50zM928 152v-26h30v26z" fill="#0c1842" /><path d="M932 150v-20h22v20z" fill="#ffe9a8" /><path d="M922 126 943 106l21 20z" fill="#d43f22" />
      <path d="M985 262v-26l18-14 18 14v26z" fill="#f6f1df" /><path d="M980 238l23-20 23 20z" fill="#d43f22" /><path d="M999 262v-14h9v14z" fill="#0c1842" />
      <path d="M0 356c60-14 90 14 150 0s90 14 150 0 90 14 150 0 90 14 150 0 90 14 150 0 90 14 150 0 90 14 150 0 90 14 150 0V420H0z" fill="#1b3786" />
      <path d="M0 388c60-12 90 12 150 0s90 12 150 0 90 12 150 0 90 12 150 0 90 12 150 0 90 12 150 0 90 12 150 0 90 12 150 0V420H0z" fill="#122a6d" />
      <path d="M560 356h92l-16 24h-62z" fill="#0c1842" /><path d="M604 354v-62c26 12 40 34 42 56z" fill="#f6f1df" /><path d="M600 354v-50c-16 14-24 30-26 44z" fill="#d43f22" />
    </svg>
  )
}
