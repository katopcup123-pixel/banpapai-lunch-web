// Interactive Minecraft-style Voxel Chef & Basket Game Stage (pure SVG + CSS animations)

export const VOXEL_GRASS_LOGO = `
<svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
  <polygon points="14,2 26,8 14,14 2,8" fill="#7EC868"/>
  <polygon points="2,8 14,14 14,18 2,12" fill="#5D9E4E"/>
  <polygon points="26,8 14,14 14,18 26,12" fill="#4E8A40"/>
  <polygon points="2,12 14,18 14,26 2,20" fill="#B57A4E"/>
  <polygon points="26,12 14,18 14,26 26,20" fill="#925F3A"/>
  <rect x="6" y="15" width="3" height="3" fill="#8C5934" opacity="0.6"/>
  <rect x="18" y="18" width="3" height="3" fill="#6E4427" opacity="0.6"/>
</svg>`;

const VOXEL_CHEF_SVG = `
<svg class="voxel-chef-svg" viewBox="0 0 64 84" fill="none" aria-hidden="true">
  <!-- Chef Hat (blocky pixel white) -->
  <rect x="18" y="2" width="28" height="10" fill="#FFFFFF" stroke="#D5DCE4" stroke-width="1"/>
  <rect x="16" y="10" width="32" height="6" fill="#F1F5F9" stroke="#CBD5E1" stroke-width="1"/>
  <!-- Hair & Head -->
  <rect x="18" y="16" width="28" height="22" fill="#F6C89F"/>
  <rect x="18" y="16" width="28" height="5" fill="#6D4428"/>
  <rect x="18" y="16" width="4" height="10" fill="#6D4428"/>
  <rect x="42" y="16" width="4" height="10" fill="#6D4428"/>
  <!-- Pixel Eyes & Smile -->
  <rect x="23" y="25" width="4" height="4" fill="#1E293B"/>
  <rect x="23" y="25" width="1.5" height="1.5" fill="#FFFFFF"/>
  <rect x="37" y="25" width="4" height="4" fill="#1E293B"/>
  <rect x="37" y="25" width="1.5" height="1.5" fill="#FFFFFF"/>
  <rect x="20" y="30" width="4" height="2" fill="#F4978E" opacity="0.8"/>
  <rect x="40" y="30" width="4" height="2" fill="#F4978E" opacity="0.8"/>
  <rect x="29" y="32" width="6" height="2.5" fill="#9A5B3C"/>
  <!-- Body (Grass-Green Shirt + White Apron) -->
  <rect x="18" y="38" width="28" height="24" fill="#6BAF5D"/>
  <rect x="22" y="42" width="20" height="20" fill="#FFFFFF"/>
  <rect x="24" y="38" width="3" height="5" fill="#FFFFFF"/>
  <rect x="37" y="38" width="3" height="5" fill="#FFFFFF"/>
  <rect x="28" y="49" width="8" height="6" fill="#F5E6D3" stroke="#D6C0A5" stroke-width="1"/>
  <!-- Left & Right Arms -->
  <g class="chef-arm-l">
    <rect x="9" y="38" width="9" height="20" fill="#5D9E4E"/>
    <rect x="9" y="54" width="9" height="6" fill="#F6C89F"/>
  </g>
  <g class="chef-arm-r">
    <rect x="46" y="38" width="9" height="20" fill="#5D9E4E"/>
    <rect x="46" y="54" width="9" height="6" fill="#F6C89F"/>
  </g>
  <!-- Legs -->
  <g class="chef-leg-l">
    <rect x="20" y="62" width="10" height="18" fill="#4B5563"/>
    <rect x="20" y="76" width="10" height="5" fill="#3B2F2F"/>
  </g>
  <g class="chef-leg-r">
    <rect x="34" y="62" width="10" height="18" fill="#374151"/>
    <rect x="34" y="76" width="10" height="5" fill="#2A2020"/>
  </g>
</svg>`;

const VOXEL_BASKET_SVG = `
<svg class="voxel-basket-svg" viewBox="0 0 76 64" fill="none" aria-hidden="true">
  <!-- Handle -->
  <path d="M18 24V12H58V24" stroke="#8C5934" stroke-width="5" stroke-linecap="square"/>
  <!-- Basket Rim -->
  <rect x="6" y="22" width="64" height="9" fill="#C98D5B" stroke="#7A4C2B" stroke-width="2"/>
  <!-- Basket Body (woven pixel wood) -->
  <rect x="10" y="31" width="56" height="27" fill="#B57A4E" stroke="#7A4C2B" stroke-width="2"/>
  <rect x="18" y="33" width="6" height="23" fill="#9A643D"/>
  <rect x="32" y="33" width="6" height="23" fill="#9A643D"/>
  <rect x="46" y="33" width="6" height="23" fill="#9A643D"/>
  <rect x="12" y="42" width="52" height="4" fill="#D49B6A" opacity="0.7"/>
  <!-- Voxel food blocks peeking out -->
  <g class="basket-loot">
    <rect x="16" y="14" width="11" height="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>
    <rect x="29" y="12" width="12" height="12" fill="#F97316" stroke="#C2410C" stroke-width="1.5"/>
    <rect x="43" y="15" width="11" height="9" fill="#6BAF5D" stroke="#3F7A35" stroke-width="1.5"/>
  </g>
</svg>`;

const VOXEL_CHEST_SVG = `
<svg class="voxel-chest-svg" viewBox="0 0 68 62" fill="none" aria-hidden="true">
  <!-- Chest Lid -->
  <g class="chest-lid">
    <rect x="6" y="10" width="56" height="16" fill="#C98D5B" stroke="#6E4427" stroke-width="2.5"/>
    <rect x="6" y="22" width="56" height="4" fill="#8C5934"/>
  </g>
  <!-- Chest Base -->
  <rect x="6" y="26" width="56" height="30" fill="#B57A4E" stroke="#6E4427" stroke-width="2.5"/>
  <!-- Gold Lock -->
  <rect x="29" y="22" width="10" height="12" fill="#FACC15" stroke="#854D0E" stroke-width="2"/>
  <rect x="32" y="27" width="4" height="4" fill="#854D0E"/>
</svg>`;

export function renderVoxelHeroStage({
  day,
  month,
  year,
  menuHeadline,
  itemCount,
  students,
  targetBudget,
  period,
  periodDocsCount,
  docCode,
  isSaved,
  stageAction,
  speechText,
}) {
  const actionClass = stageAction ? `action-${stageAction}` : '';
  const hasMenu = Boolean(menuHeadline);
  const bubble =
    speechText ||
    (isSaved
      ? `เก็บ บค.${docCode} ลงหีบแล้ว! พร้อมลุยวันถัดไป`
      : hasMenu
        ? `กำลังหยิบวัตถุดิบ "${menuHeadline}" (${itemCount} อย่าง) ใส่ตระกร้า!`
        : 'วันนี้คุณจะทำเมนูอะไรดีครับ? คลิกเลือกเมนูด้านล่างได้เลย!');

  return `
    <section class="voxel-hero ${actionClass}" id="voxel-hero">
      <!-- Sunny Sky + Drifting Pixel Clouds -->
      <div class="voxel-sky-clouds" aria-hidden="true">
        <div class="px-cloud c1"></div>
        <div class="px-cloud c2"></div>
        <div class="px-cloud c3"></div>
      </div>

      <div class="voxel-hero-inner">
        <div class="voxel-hero-copy">
          <div class="voxel-kicker">QUEST ประจำวันที่ ${day} ${month} ${year} · งวดที่ ${period}</div>
          <h1 class="voxel-title">
            วันนี้คุณจะทำ<br/>
            <span class="voxel-title-accent">เมนูอะไรดี?</span>
          </h1>
          <p class="voxel-desc">
            เลือกเมนูอาหารด้านล่าง ให้เชฟบล็อกช่วยหยิบวัตถุดิบใส่ตระกร้า คำนวณงบ <strong>${students} คน</strong> (${targetBudget} บาทถ้วน) แล้วเก็บเอกสาร <strong>บค.${docCode}</strong> ลงหีบอัตโนมัติ
          </p>
          <div class="voxel-hero-pills">
            <span class="quest-pill grass">นักเรียน ${students} คน</span>
            <span class="quest-pill cream">งบ ฿${targetBudget} ถ้วน</span>
            <span class="quest-pill sky">หีบงวด ${period}: ${periodDocsCount}/10 วัน</span>
          </div>
        </div>

        <!-- Interactive Voxel Game Stage -->
        <div class="voxel-stage" aria-label="ฉากเกมเชฟหยิบอาหารใส่ตระกร้า">
          <div class="chef-speech">${bubble}</div>

          <!-- Flying food blocks (animated when picking menu/ingredients) -->
          <div class="flying-food f1" aria-hidden="true"></div>
          <div class="flying-food f2" aria-hidden="true"></div>
          <div class="flying-food f3" aria-hidden="true"></div>
          <!-- Flying document scroll (animated when saving to archive) -->
          <div class="flying-scroll" aria-hidden="true">บค.</div>
          <div class="xp-sparkle s1" aria-hidden="true">✦</div>
          <div class="xp-sparkle s2" aria-hidden="true">★</div>

          <div class="stage-actors">
            <div class="actor-chef" title="เชฟบ้านป่าไผ่">
              ${VOXEL_CHEF_SVG}
              <span class="actor-tag">เชฟน้อย</span>
            </div>

            <div class="actor-basket ${itemCount > 0 ? 'has-items' : ''}" title="ตระกร้าวัตถุดิบ (${itemCount} รายการ)">
              ${VOXEL_BASKET_SVG}
              <span class="actor-tag">ตระกร้า (${itemCount})</span>
            </div>

            <div class="actor-chest ${isSaved ? 'is-saved' : ''}" title="หีบเก็บเอกสาร (${periodDocsCount}/10 วัน)">
              ${VOXEL_CHEST_SVG}
              <span class="actor-tag">หีบเอกสาร</span>
            </div>
          </div>

          <!-- Voxel Grass & Dirt Ground Strip -->
          <div class="voxel-ground" aria-hidden="true">
            <div class="voxel-grass-top"></div>
            <div class="voxel-dirt-base"></div>
          </div>
        </div>
      </div>
    </section>`;
}
