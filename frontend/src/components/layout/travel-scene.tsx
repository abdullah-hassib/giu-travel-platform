// Original local vector artwork: no remote image or video service required.
export function TravelScene({ city = false }: { city?: boolean }) {
  return <svg viewBox="0 0 600 640" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true" className="destination-scene">
    <rect width="600" height="640" fill={city ? "#e9a443" : "#e6d8b3"} />
    <circle cx="425" cy="150" r="84" fill="#ffcf45" />
    <path d="M0 182C110 135 170 226 300 178S480 100 600 145V0H0Z" fill="#fff5d5" opacity=".25" />
    {city ? <>
      <path d="M0 390h80V290h56v100h45V340h70v50h65V264h62v126h46V310h74v80h102v250H0Z" fill="#7d4536" />
      <path d="M372 360V192m-6 0h12m-6-74v42" stroke="#242320" strokeWidth="5" />
      <ellipse cx="372" cy="179" rx="21" ry="16" fill="#242320" />
      <path d="M62 477h472v-29H62zm26-29h420v-24H88zm18-24h384l-192-69Z" fill="#262522" />
      {[115, 181, 247, 313, 379, 445].map((x) => <g key={x}><path d={`M${x} 477v99h28v-99Z`} fill="#eee0bb" /><path d={`M${x - 5} 478h38v10h-38zm0 87h38v12h-38Z`} fill="#262522" /></g>)}
      <path d="M65 580h470v17H65zM44 597h512v43H44z" fill="#262522" />
      <path d="m273 353 10-19h33l10 19m-27-19v-35m-17 9h35" stroke="#262522" strokeWidth="6" />
    </> : <>
      <path d="m0 390 130-244 84 133 85-198 148 232 65-135 88 159v303H0Z" fill="#969d8e" />
      <path d="m88 225 42-79 37 58-28-14-20 28zm150-24 61-120 73 114-56-22-24-37-22 56zM474 258l38-80 43 78-34-20-16-24-10 39Z" fill="#fcf5df" />
      <path d="M0 428 109 286l105 131 107-154 150 178 129-103v302H0Z" fill="#596e64" />
      <path d="M0 475c133-64 201 34 306-7s206-37 294 6v166H0Z" fill="#799489" />
      <path d="M0 525c148-38 206 35 317 8s176-29 283 9v98H0Z" fill="#b4c0aa" />
      <path d="M0 591c130-21 194 6 300-17s220-12 300 8v58H0Z" fill="#d3bc83" />
      <path d="M249 640c-18-35 95-30 94-65s-60-17-23-40" stroke="#fff0c9" strokeWidth="7" />
      {[35, 76, 492, 546].map((x) => <g key={x} fill="#294e43"><path d={`m${x} 423-29 84h58zm0 43-38 83h76Z`} /><path d={`M${x - 3} 530h6v45h-6Z`} /></g>)}
    </>}
    <path d="m58 86 20-7 27 5-12-12 28-14-7-6-34 9-21-16-7 3 13 18-19 10Z" fill="#252522" className="scene-plane" />
    <path d="M38 102c70 35 133-47 218-12" stroke="#fff8df" strokeWidth="2" strokeDasharray="4 7" className="scene-trail" />
  </svg>;
}
