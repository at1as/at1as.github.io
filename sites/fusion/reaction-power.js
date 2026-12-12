// Side elevation of an illustrative steam plant. The two water circuits
// exchange heat, the turbine and generator share a shaft, and only the
// electrical output splits between plant loads and the grid.
export function renderPowerCycle(recirculate, blanket) {
  const heat = "#ffae72", power = "#8ce2bf", cool = "#91dafa";
  const blades = [0, 1, 2, 3, 4].map(i => {
    const h = 15 + 5 * i;
    return `<g transform="translate(${225 + i * 16} 109)" stroke="#243d50">
      <path d="M-5 -${h}h10L1 0l4 ${h}H-5L-9 0Z" fill="url(#dt-metal)"/>
      <path d="M-3 -${h}L-7 0l4 ${h}" fill="none" stroke="#cde2ef" stroke-width="2"/>
    </g>`;
  }).join("");
  return `<g fill="#f4f6f4" font-size="22" font-weight="500" stroke-linejoin="round">
    <!-- A section of the same blanket, now connected to a steam generator. -->
    <ellipse cx="43" cy="110" rx="46" ry="70" fill="url(#dt-glow)"/>
    ${blanket(43, 110, .41)}
    <g fill="none" stroke-width="4">
      <path d="M74 87H127" stroke="${heat}" class="cycle-flow"/>
      <path d="M89 79 100 87 89 95" stroke="${heat}"/>
      <path d="M127 136H74" stroke="${cool}" class="cycle-flow"/>
      <path d="M101 128 90 136 101 144" stroke="${cool}"/>
    </g>
    <rect x="113" y="57" width="60" height="103" rx="22" stroke="#b8cfdd" fill="url(#dt-metal)"/>
    <rect x="120" y="65" width="46" height="87" rx="16" stroke="#203a4d" fill="#203647"/>
    <path d="M120 116Q132 111 143 116T166 116V135Q166 152 150 152H136Q120 152 120 135Z" fill="#3e799a"/>
    <path d="M113 87H148a8 8 0 0 1 0 16H137a8 8 0 0 0 0 16H148a8 8 0 0 1 0 17H113" fill="none" stroke="${heat}" stroke-width="5"/>
    <path d="M132 80q-5-5 0-10m10 10q-5-5 0-10m10 10q-5-5 0-10" stroke="#dceaf2" stroke-width="2" fill="none"/>
    <path d="M173 83H215V101" fill="none" stroke="#dceaf2" stroke-width="4" class="cycle-flow"/>
    <path d="M186 75 197 83 186 91" fill="none" stroke="#dceaf2" stroke-width="4"/>
    <text x="70" y="36" fill="${heat}">Coolant</text><text x="191" y="56">Steam</text>

    <!-- Steam expands along the blade rows. The exhaust goes to cooling. -->
    <path d="M219 130V158H305V149M205 158H315" fill="none" stroke="#7294a9" stroke-width="5"/>
    <path d="M211 90 303 64V154L211 128Z" fill="#2d4b5f" stroke="#8cabbf" stroke-width="2"/>
    ${blades}
    <rect x="208" y="105" width="145" height="9" fill="url(#dt-metal)" rx="3"/>
    <path d="M211 90 303 64M211 128 303 154" stroke="#d1e4f2" stroke-width="3"/>
    <path d="M282 68V49H327" fill="none" stroke="${cool}" stroke-width="3" class="cycle-flow"/>
    <path d="M316 41 328 49 316 57" fill="none" stroke="${cool}" stroke-width="3"/>
    <text x="304" y="27" fill="${cool}">Waste heat</text>

    <!-- Generator windings, bearings and rotor. -->
    <path d="M346 143V158H419V143M333 158H432" stroke="#7294a9" fill="none" stroke-width="5"/>
    <rect x="331" y="72" width="101" height="74" rx="14" fill="url(#dt-metal)" stroke="#adcbdc"/>
    <rect x="345" y="78" width="73" height="62" rx="4" fill="#172e3e"/>
    ${[0,1,2,3,4,5,6,7].map(i => `<rect x="${347+i*9}" y="80" width="7" height="58" rx="3" fill="url(#dt-copper)"/>`).join("")}
    <rect x="340" y="98" width="83" height="22" rx="7" fill="url(#dt-metal)" stroke="#203648" stroke-width="2"/>
    <path d="M432 109H507" stroke="${power}" stroke-width="4" class="cycle-flow"/>
    <path d="M495 101 507 109 495 117" fill="none" stroke="${power}" stroke-width="4"/>
    <text x="466" y="54" fill="${power}">${recirculate ? "Net electricity" : "Electricity"}</text>

    <g fill="none" stroke="#9ebfd2" stroke-width="2.6">
      <path d="M552 58 542 80 529 159H575L562 80ZM542 80 570 130 529 159M562 80 534 130 575 159M534 130H570"/>
      <path d="M521 82h62l-21-12h-20ZM512 109h80l-26-12h-28Z"/>
      <path d="M521 82v11m62-11v11m-71 16v11m80-11v11" stroke="${power}" stroke-width="4"/>
    </g>
    <text x="55" y="196">Blanket</text><text x="150" y="196">Boiler</text>
    <text x="262" y="196">Turbine</text><text x="383" y="196">Generator</text><text x="552" y="196">Grid</text>
    ${recirculate ? `<circle cx="467" cy="109" r="6" fill="${power}"/>
      <path d="M467 109V237H414" fill="none" stroke="${power}" stroke-width="3" class="cycle-flow"/>
      <path d="M426 229 414 237 426 245" stroke="${power}" fill="none" stroke-width="3"/>
      <text x="398" y="245" text-anchor="end" fill="${power}">Heating, pumps and fuel systems</text>` :
      `<text x="300" y="245" fill="#c0d2de">Heat → shaft rotation → electricity</text>`}
  </g>`;
}
