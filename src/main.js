import './styles/main.css';
import { FIREBASE_CONFIG } from './firebase-config.js';
import { createStore, hashPin } from './lib/storage.js';
import {
  THAI_MONTHS,
  parseNum,
  round2,
  formatMoney,
  trimNumber,
  thaiBahtText,
  buildOutputFilename,
  calcItemsTotal,
  nextDocCode,
} from './lib/money.js';
import { scaleAndBalanceMenu, rebalanceCurrentItems } from './lib/autoBalance.js';
import { generateDocxBytes, buildPeriodZipBytes, buildMergedPeriodDocxBytes } from './lib/docxEngine.js';
import { uploadToDrive } from './lib/driveBridge.js';
import { mountVoxelSky } from './lib/shaderBg.js';
import { renderVoxelHeroStage, VOXEL_GRASS_LOGO } from './lib/voxelStage.js';
import { ICONS } from './lib/icons.js';
import { getScaleType } from './data/marketPrices.js';

const store = createStore(FIREBASE_CONFIG);
const PERIOD_TARGET_DAYS = 10;

const NOW = new Date();
const TODAY_DAY = NOW.getDate();
const TODAY_MONTH = THAI_MONTHS[NOW.getMonth()];
const TODAY_YEAR_BE = NOW.getFullYear() + 543;

const state = {
  role: sessionStorage.getItem('banpapai_role') || null,
  view: 'workspace',
  config: null,
  menus: [],
  marketPrices: {},
  documents: [],
  search: '',
  category: 'ทั้งหมด',
  day: TODAY_DAY,
  month: TODAY_MONTH,
  year: TODAY_YEAR_BE,
  period: 1,
  docCode: '001/2570',
  students: 64,
  budgetPerStudent: 27,
  selectedMenuId: null,
  menuName: '',
  items: [],
  relaxedWarning: false,
  busy: false,
  academicYear: '2569',
  historyAcademicYear: 'ทั้งหมด',
  stageAction: null, // 'pick' | 'save' | null
  speechText: '',
};

let templateCache = null;
let wallpaperMounted = false;
let hasMountedCanvas = false;
let lastRenderedView = null;
let stageTimer = null;

function ensureWallpaperCanvas() {
  if (!wallpaperMounted) {
    const bgUrl = new URL('./bg-voxel-world.jpg', window.location.href).href;
    const heroUrl = new URL('./hero-voxel-kitchen.jpg', window.location.href).href;
    document.documentElement.style.setProperty('--voxel-bg-url', `url("${bgUrl}")`);
    document.documentElement.style.setProperty('--voxel-hero-url', `url("${heroUrl}")`);
  }
  let canvas = document.getElementById('voxel-sky-canvas');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'voxel-sky-canvas';
    canvas.className = 'wallpaper-canvas';
    document.body.prepend(canvas);
  }
  if (!wallpaperMounted) {
    wallpaperMounted = true;
    mountVoxelSky(canvas);
  }
}

function triggerStageAction(action, speech) {
  if (stageTimer) clearTimeout(stageTimer);
  state.stageAction = action;
  state.speechText = speech;
  stageTimer = setTimeout(() => {
    state.stageAction = null;
    const hero = document.getElementById('voxel-hero');
    if (hero) hero.classList.remove('action-pick', 'action-save');
  }, 1100);
}

async function loadTemplateBytes() {
  if (templateCache) return templateCache;
  const res = await fetch('./template.docx');
  if (!res.ok) throw new Error('ไม่พบไฟล์ template.docx');
  templateCache = await res.arrayBuffer();
  return templateCache;
}

function toast(msg, ms = 3200) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => el.remove(), ms);
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatMenuDisplayLines(fullName) {
  const parts = String(fullName || '')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length >= 2 && parts[0] === 'ข้าวสวยขาว') {
    return { headline: parts[1], subLines: [parts[0], ...parts.slice(2)] };
  }
  return { headline: parts[0] || fullName, subLines: parts.slice(1) };
}

function parseDocCodeOrder(docCode) {
  const m = String(docCode || '').replace(/^บค\./, '').trim().match(/^(\d+)\s*\/\s*(\d{4})$/);
  if (!m) return [9999, 999999];
  return [Number(m[2]), Number(m[1])];
}

function getDocAcademicYear(doc) {
  return String(doc?.academic_year || doc?.year || state.config?.active_academic_year || '2569');
}

function getAcademicYears() {
  const set = new Set((state.config?.academic_years || ['2569', '2570']).map(String));
  if (state.config?.active_academic_year) set.add(String(state.config.active_academic_year));
  for (const d of state.documents) set.add(getDocAcademicYear(d));
  return Array.from(set).sort((a, b) => Number(a) - Number(b));
}

async function handleAddAcademicYear(rawVal, switchHistoryFilter = false) {
  const yr = String(rawVal || '').trim();
  if (!/^\d{4}$/.test(yr)) {
    toast('กรุณากรอกปีการศึกษาเป็นตัวเลข 4 หลัก เช่น 2571');
    return;
  }
  const years = getAcademicYears();
  if (!years.includes(yr)) {
    years.push(yr);
    years.sort((a, b) => Number(a) - Number(b));
    state.config = await store.saveConfig({ academic_years: years });
    toast(`เพิ่มปีการศึกษา ${yr} เรียบร้อยแล้ว`);
  } else {
    toast(`มีปีการศึกษา ${yr} อยู่ในระบบแล้ว`);
  }
  if (switchHistoryFilter) state.historyAcademicYear = yr;
  render();
}

function findDocByDate(day, month, year) {
  return state.documents.find(
    (d) => Number(d.day) === Number(day) && String(d.month) === String(month) && Number(d.year) === Number(year)
  );
}

function selectCalendarDate(day, month = state.month, year = state.year) {
  state.day = Number(day);
  state.month = month;
  state.year = Number(year);
  state.speechText = '';

  const existing = findDocByDate(state.day, state.month, state.year);
  if (existing) {
    state.docCode = existing.doc_code;
    state.period = Number(existing.period || 1);
    state.academicYear = getDocAcademicYear(existing);
    state.students = Number(existing.students || 64);
    state.budgetPerStudent = parseNum(existing.budget_per_student || 27);
    state.menuName = existing.menu;
    state.items = (existing.ingredients || []).map((it) => ({ ...it }));
    const matched = state.menus.find((m) => m.name === existing.menu);
    state.selectedMenuId = matched ? matched.id : null;
    state.relaxedWarning = false;
  } else {
    state.docCode = nextDocCode(state.documents, state.config?.default_year || 2570);
    const yearDocs = state.documents.filter((d) => Number(d.year) === Number(state.year));
    state.period = Math.floor(yearDocs.length / PERIOD_TARGET_DAYS) + 1;
  }
  render();
}

function applyMenu(menuId, animateChef = true) {
  const menu = state.menus.find((m) => m.id === menuId);
  if (!menu) return;
  state.selectedMenuId = menu.id;
  state.menuName = menu.name;
  const res = scaleAndBalanceMenu(menu.items, state.students, state.budgetPerStudent, state.marketPrices, menu.baseStudents || 64);
  state.items = res.items;
  state.relaxedWarning = res.relaxedPriceWarning;
  if (animateChef) {
    const { headline } = formatMenuDisplayLines(menu.name);
    triggerStageAction('pick', `หยิบวัตถุดิบ "${headline}" (${res.items.length} อย่าง) ลงตระกร้าแล้ว!`);
  }
  render();
}

function onStudentsOrRateChange(newStudents, newRate) {
  state.students = Math.min(75, Math.max(50, Number(newStudents) || 64));
  state.budgetPerStudent = Math.max(1, parseNum(newRate) || 27);
  if (state.selectedMenuId) {
    applyMenu(state.selectedMenuId, false);
  } else if (state.items.length) {
    const res = rebalanceCurrentItems(state.items, state.students * state.budgetPerStudent, state.marketPrices);
    state.items = res.items;
    state.relaxedWarning = res.relaxedPriceWarning;
    render();
  } else {
    render();
  }
}

function buildCurrentPayload() {
  return {
    day: state.day,
    month: state.month,
    year: state.year,
    academic_year: state.academicYear,
    period: state.period,
    doc_code: state.docCode,
    students: state.students,
    budget_per_student: state.budgetPerStudent,
    menu: state.menuName || 'อาหารกลางวัน',
    ingredients: state.items,
    total: calcItemsTotal(state.items),
  };
}

function ensureBalancedBeforeSave() {
  if (!state.items.length) {
    toast('เลือกเมนูอาหารใส่ตระกร้าก่อนเก็บเอกสารครับ');
    return false;
  }
  const target = round2(state.students * state.budgetPerStudent);
  const total = calcItemsTotal(state.items);
  if (Math.abs(target - total) >= 0.01) {
    const ok = confirm(
      `ยอดวัตถุดิบ ${formatMoney(total)} บาท ไม่เท่ากับงบต่อวัน ${formatMoney(target)} บาท\nกดตกลงเพื่อปรับยอดให้เหลือ 0.00 บาทก่อนบันทึก`
    );
    if (!ok) return false;
    const res = rebalanceCurrentItems(state.items, target, state.marketPrices);
    state.items = res.items;
    state.relaxedWarning = res.relaxedPriceWarning;
  }
  return true;
}

async function handleSaveToArchive() {
  if (!ensureBalancedBeforeSave()) return;
  state.busy = true;
  render();
  try {
    const payload = buildCurrentPayload();
    const existing = findDocByDate(payload.day, payload.month, payload.year);
    let driveDocxUrl = existing?.drive_docx_url || '';

    if (state.config?.gas_url) {
      toast('กำลังบันทึกเอกสารเข้าคลังและ Google Drive...');
      const tpl = await loadTemplateBytes();
      const docxBytes = await generateDocxBytes(tpl, payload, state.config);
      const docxName = buildOutputFilename(payload.day, payload.month, payload.year, payload.doc_code, 'docx');
      const upDocx = await uploadToDrive(state.config.gas_url, {
        filename: docxName,
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        bytes: docxBytes,
        year: payload.year,
        period: payload.period,
      });
      if (upDocx.ok) driveDocxUrl = upDocx.fileUrl;
    }

    await store.saveDocument({ ...existing, ...payload, drive_docx_url: driveDocxUrl });
    state.documents = await store.getDocuments();
    const periodCount = state.documents.filter((d) => Number(d.period || 1) === Number(payload.period)).length;
    triggerStageAction('save', `บันทึก บค.${payload.doc_code} เข้าคลังเอกสารเรียบร้อย! (งวด ${payload.period}: ${periodCount}/10 วัน)`);
    toast(`บันทึก บค.${payload.doc_code} เข้าคลังเอกสารแล้ว (งวด ${payload.period}: ${periodCount}/${PERIOD_TARGET_DAYS} วัน)`);
  } catch (err) {
    console.error(err);
    toast(`บันทึกไม่สำเร็จ: ${err.message}`);
  } finally {
    state.busy = false;
    render();
  }
}

async function handleDownloadTodayDocx() {
  if (!ensureBalancedBeforeSave()) return;
  const payload = buildCurrentPayload();
  state.busy = true;
  render();
  try {
    const tpl = await loadTemplateBytes();
    const bytes = await generateDocxBytes(tpl, payload, state.config);
    const name = buildOutputFilename(payload.day, payload.month, payload.year, payload.doc_code, 'docx');
    downloadBlob(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), name);
    toast(`ดาวน์โหลด ${name} แล้ว`);
  } catch (err) {
    toast(`สร้างไฟล์ไม่สำเร็จ: ${err.message}`);
  } finally {
    state.busy = false;
    render();
  }
}

async function handlePeriodAction(periodNum, action, academicYearFilter = null) {
  const recs = state.documents.filter((d) => {
    const periodMatch = Number(d.period || 1) === Number(periodNum);
    const yearMatch = !academicYearFilter || academicYearFilter === 'ทั้งหมด' || getDocAcademicYear(d) === String(academicYearFilter);
    return periodMatch && yearMatch;
  });
  if (!recs.length) {
    toast(`ยังไม่มีเอกสารในงวดที่ ${periodNum}`);
    return;
  }
  state.busy = true;
  render();
  try {
    const year = recs[0].year || state.year;
    const tpl = await loadTemplateBytes();
    if (action === 'merged-docx') {
      const bytes = await buildMergedPeriodDocxBytes(tpl, recs, state.config);
      const filename = `รวมเล่มอาหารกลางวัน_งวดที่${periodNum}_${recs.length}วัน_พศ${year}.docx`;
      const mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      downloadBlob(new Blob([bytes], { type: mimeType }), filename);
      if (state.config?.gas_url) {
        await uploadToDrive(state.config.gas_url, { filename, mimeType, bytes, year, period: periodNum });
      }
      toast(`ดาวน์โหลด Word รวมงวดที่ ${periodNum} (${recs.length} วัน) แล้ว`);
    } else if (action === 'zip') {
      const bytes = await buildPeriodZipBytes(tpl, recs, state.config);
      downloadBlob(new Blob([bytes], { type: 'application/zip' }), `เอกสารWord_งวดที่${periodNum}_${recs.length}วัน_พศ${year}.zip`);
      toast(`ดาวน์โหลด Word แยกวันงวดที่ ${periodNum} แล้ว`);
    }
  } catch (err) {
    toast(`สร้างไฟล์รายงวดไม่สำเร็จ: ${err.message}`);
  } finally {
    state.busy = false;
    render();
  }
}

function renderPinGate() {
  return `
    <div class="pin-overlay">
      <div class="pin-card">
        <div style="display:grid;place-items:center;margin-bottom:10px;">${VOXEL_GRASS_LOGO}</div>
        <h2 style="margin:0 0 4px;font-family:'Chakra Petch',sans-serif;font-size:19px;font-weight:700;">
          ระบบจัดเก็บเอกสารอาหารกลางวัน
        </h2>
        <p style="margin:0;color:var(--ink-muted);font-size:13px;">${esc(state.config?.school_name || 'โรงเรียนบ้านป่าไผ่')}</p>
        <input id="pin-input" class="pin-input" type="password" inputmode="numeric" maxlength="6" placeholder="••••" autofocus />
        <button id="pin-submit" class="btn btn-primary" style="width:100%;">เข้าสู่ระบบ →</button>
        <p style="margin:12px 0 0;font-size:12px;color:var(--ink-muted);">
          ครูผู้จัดทำ <span class="mono">1234</span> · ผู้อำนวยการ <span class="mono">0000</span>
        </p>
      </div>
    </div>`;
}

function renderCalendarStrip() {
  const monthIndex = THAI_MONTHS.indexOf(state.month);
  const gregorianYear = state.year - 543;
  const daysInMonth = new Date(gregorianYear, monthIndex + 1, 0).getDate();
  const dows = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

  const chips = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(gregorianYear, monthIndex, d).getDay();
    const isWeekend = dow === 0 || dow === 6;
    const doc = findDocByDate(d, state.month, state.year);
    const isSelected = d === state.day;
    chips.push(`
      <button class="cal-chip ${isWeekend ? 'weekend' : ''} ${doc ? 'saved' : ''} ${isSelected ? 'selected' : ''}" data-cal-day="${d}" title="${doc ? `บค.${esc(doc.doc_code)}` : `${d} ${state.month}`}">
        <span class="cal-chip-dow">${dows[dow]}</span>
        <span>${d}</span>
        ${doc ? `<span class="cal-chip-dot"></span>` : ''}
      </button>`);
  }

  return `
    <div class="cal-strip">
      <div class="cal-strip-head">
        <span class="cal-strip-title">ปฏิทินทำอาหาร: ${esc(state.month)} ${state.year}</span>
        <div style="display:flex;gap:4px;align-items:center;">
          <button id="cal-today" class="btn btn-ghost">วันนี้</button>
          <button id="cal-prev" class="btn btn-secondary btn-sm" style="padding:0 9px;">${ICONS.chevronLeft(14)}</button>
          <button id="cal-next" class="btn btn-secondary btn-sm" style="padding:0 9px;">${ICONS.chevronRight(14)}</button>
        </div>
      </div>
      <div class="cal-days-row">${chips.join('')}</div>
    </div>`;
}

function renderWorkspaceContent() {
  const categories = ['ทั้งหมด', 'ข้าว/ผัด', 'ก๋วยเตี๋ยว/เส้น', 'แกง/ต้ม', 'ยำ/ส้มตำ/อีสาน'];
  const q = state.search.trim().toLowerCase();
  const filtered = state.menus.filter((m) => {
    const catOk = state.category === 'ทั้งหมด' || m.category === state.category;
    const textOk = !q || m.name.toLowerCase().includes(q) || m.items.some((it) => it.name.toLowerCase().includes(q));
    return catOk && textOk;
  });

  const target = round2(state.students * state.budgetPerStudent);
  const total = calcItemsTotal(state.items);
  const diff = round2(target - total);
  const avg = state.students > 0 ? round2(total / state.students) : 0;
  const existingDoc = findDocByDate(state.day, state.month, state.year);
  const periodDocs = state.documents.filter((d) => Number(d.period || 1) === Number(state.period));
  const currentMenuHeadline = state.menuName ? formatMenuDisplayLines(state.menuName).headline : '';

  return `
    ${renderVoxelHeroStage({
      day: state.day,
      month: state.month,
      year: state.year,
      menuHeadline: currentMenuHeadline,
      itemCount: state.items.length,
      students: state.students,
      targetBudget: formatMoney(target, false),
      period: state.period,
      periodDocsCount: periodDocs.length,
      docCode: state.docCode,
      isSaved: Boolean(existingDoc),
      stageAction: state.stageAction,
      speechText: state.speechText,
    })}

    <div class="voxel-body ${lastRenderedView && lastRenderedView !== 'workspace' ? 'anim-view-enter' : ''}">
      ${renderCalendarStrip()}

      <div class="workspace-bar">
        <div class="voxel-tabs">
          ${categories.map((c) => `<button class="vtab-btn ${state.category === c ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
        </div>
        <div class="voxel-search">
          ${ICONS.search(14)}
          <input id="search-input" placeholder="ค้นหาเมนูหรือวัตถุดิบ..." value="${esc(state.search)}" />
        </div>
      </div>

      <div class="workspace-split">
        <div class="menu-grid">
          ${filtered
            .map((m) => {
              const { headline, subLines } = formatMenuDisplayLines(m.name);
              const selected = state.selectedMenuId === m.id;
              return `
              <article class="menu-card ${selected ? 'selected' : ''}" data-menu-id="${esc(m.id)}">
                <div class="menu-photo-wrap">
                  <img class="menu-photo" src="${esc(m.photo)}" alt="${esc(headline)}" loading="lazy" onerror="this.style.display='none'" />
                  ${selected ? `<span class="menu-picked-badge">อยู่ในตระกร้า</span>` : ''}
                </div>
                <div class="menu-body">
                  <div class="menu-headline">${esc(headline)}</div>
                  ${
                    subLines.length
                      ? `<ul class="menu-sub-list">${subLines.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>`
                      : ''
                  }
                  <div class="menu-foot">
                    <span>${m.items.length} วัตถุดิบ · <span class="num">${formatMoney(target, false)}</span> บ.</span>
                    <span class="pick-cta">${selected ? 'หยิบแล้ว ✓' : '+ หยิบใส่ตระกร้า'}</span>
                  </div>
                </div>
              </article>`;
            })
            .join('')}
        </div>

        <aside class="basket-panel">
          <div class="basket-head">
            <div>
              <div class="basket-title">ตระกร้าวัตถุดิบวันนี้</div>
              <div style="font-size:11.5px;color:var(--ink-muted);">${existingDoc ? 'บันทึกในคลังเอกสารแล้ว' : 'พร้อมบันทึกเข้าคลังเอกสาร'}</div>
            </div>
            <span class="doc-stamp ${existingDoc ? 'saved' : ''}">บค.${esc(state.docCode)}</span>
          </div>

          <div class="student-bar">
            <span style="font-size:12.5px;font-weight:700;white-space:nowrap;">${state.students} คน</span>
            <input id="student-range" type="range" min="50" max="75" value="${state.students}" />
            <span class="num" style="font-size:12.5px;font-weight:700;color:var(--grass-dark);white-space:nowrap;">฿${formatMoney(target, false)}</span>
          </div>

          <div class="meta-grid meta-grid-4">
            <div class="field">
              <label>ปีการศึกษา</label>
              <select id="f-academic-year">
                ${getAcademicYears().map((yr) => `<option value="${esc(yr)}" ${String(state.academicYear) === String(yr) ? 'selected' : ''}>${esc(yr)}</option>`).join('')}
              </select>
            </div>
            <div class="field"><label>เลข บค.</label><input id="f-doc-code" class="mono" value="${esc(state.docCode)}" /></div>
            <div class="field"><label>งวดที่</label><input id="f-period" class="num" type="number" min="1" value="${state.period}" /></div>
            <div class="field"><label>บาท/คน</label><input id="f-rate" class="num" type="number" step="1" value="${state.budgetPerStudent}" /></div>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;color:var(--ink-sec);">
            <span>ของในตระกร้า (${state.items.length} รายการ)</span>
            <div style="display:flex;gap:4px;">
              <button class="btn btn-ghost" id="btn-auto-balance">${ICONS.scale(13)} ปรับ 0.00</button>
              <button class="btn btn-ghost" id="btn-clear-items" style="color:var(--danger);">เทออก</button>
            </div>
          </div>

          <div class="items-scroll">
            ${
              state.items.length
                ? state.items
                    .map((it, idx) => {
                      const amt = round2(parseNum(it.qty) * parseNum(it.price));
                      return `
                      <div class="item-row">
                        <div style="min-width:0;">
                          <div class="item-name">${esc(it.name)}</div>
                          <div class="item-sub">
                            <span>ราคา</span>
                            <input class="price-input" data-price-idx="${idx}" type="number" step="1" value="${it.price}" />
                            <span class="num">= ${formatMoney(amt, false)}</span>
                          </div>
                        </div>
                        <div class="qty-ctrl">
                          <button class="qty-btn" data-qty-dec="${idx}">−</button>
                          <span class="qty-val">${esc(trimNumber(it.qty))} ${esc(it.unit)}</span>
                          <button class="qty-btn" data-qty-inc="${idx}">+</button>
                        </div>
                      </div>`;
                    })
                    .join('')
                : `<div style="text-align:center;color:var(--ink-muted);padding:20px;font-size:12.5px;">ตระกร้าว่างอยู่ กดเลือกเมนูด้านซ้ายให้เชฟหยิบเลย!</div>`
            }
          </div>

          <div class="ledger-summary">
            <div class="sum-row"><span>งบต่อวัน (${state.students} × ${state.budgetPerStudent})</span><span class="num">${formatMoney(target)} บ.</span></div>
            <div class="sum-row"><span>เฉลี่ยต่อคน</span><span class="num">${formatMoney(avg)} บ.</span></div>
            <div class="sum-row">
              <span>ส่วนต่าง</span>
              <span class="status-text ${diff === 0 ? 'ok' : 'err'}">
                ${diff === 0 ? 'พอดีงบ 0.00 บ.' : diff > 0 ? `เหลืองบ ${formatMoney(diff)} บ.` : `เกินงบ ${formatMoney(Math.abs(diff))} บ.`}
              </span>
            </div>
            <div class="sum-total"><span>ยอดรวม</span><span class="num">฿${formatMoney(total)}</span></div>
            <div style="font-size:11px;color:var(--ink-muted);text-align:right;">(${thaiBahtText(total)})</div>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px;">
            <button id="btn-save-archive" class="btn btn-primary" style="width:100%;" ${state.busy ? 'disabled' : ''}>
              ${ICONS.save(15)} ${state.busy ? 'กำลังบันทึก...' : 'บันทึกเข้าคลังเอกสาร & Drive'}
            </button>
            <button id="btn-dl-docx" class="btn btn-secondary" style="width:100%;" ${state.busy ? 'disabled' : ''}>
              ${ICONS.download(15)} ดาวน์โหลด Word วันนี้ (.docx)
            </button>
          </div>
        </aside>
      </div>
    </div>`;
}

function renderHistoryContent() {
  const academicYears = getAcademicYears();
  const visibleDocs = state.documents.filter(
    (d) => state.historyAcademicYear === 'ทั้งหมด' || getDocAcademicYear(d) === String(state.historyAcademicYear)
  );
  const groups = new Map();
  for (const d of visibleDocs) {
    const p = Number(d.period || 1);
    if (!groups.has(p)) groups.set(p, []);
    groups.get(p).push(d);
  }
  const periods = Array.from(groups.keys()).sort((a, b) => a - b);
  for (const p of periods) {
    groups.get(p).sort((a, b) => {
      const [ya, na] = parseDocCodeOrder(a.doc_code);
      const [yb, nb] = parseDocCodeOrder(b.doc_code);
      if (ya !== yb) return ya - yb;
      if (na !== nb) return na - nb;
      return a.day - b.day;
    });
  }
  const isDirector = state.role === 'director';

  return `
    <div class="voxel-body anim-view-enter">
      <div class="workspace-bar">
        <div>
          <h2 style="margin:0;font-family:'Chakra Petch',sans-serif;font-size:21px;font-weight:700;">
            คลังหลักฐานเอกสารรายงวด${isDirector ? ' (ผู้อำนวยการ)' : ''}
          </h2>
          <div style="font-size:12.5px;color:var(--ink-muted);">เรียงตามเลข บค. จากน้อยไปมาก แบ่งชุดละ 10 วันทำการ</div>
        </div>
        <span class="doc-stamp saved">${visibleDocs.length} เอกสาร</span>
      </div>

      <div class="academic-bar">
        <div class="voxel-tabs">
          <button class="vtab-btn ${state.historyAcademicYear === 'ทั้งหมด' ? 'active' : ''}" data-hist-year="ทั้งหมด">ทุกปีการศึกษา</button>
          ${academicYears
            .map(
              (yr) =>
                `<button class="vtab-btn ${String(state.historyAcademicYear) === String(yr) ? 'active' : ''}" data-hist-year="${esc(yr)}">ปีการศึกษา ${esc(yr)}</button>`
            )
            .join('')}
        </div>
        ${
          !isDirector
            ? `<div class="add-year-form">
                <input id="hist-new-year" class="year-input mono" type="text" inputmode="numeric" maxlength="4" placeholder="เช่น 2571" />
                <button id="btn-hist-add-year" class="btn btn-secondary btn-sm">+ เพิ่มปีการศึกษา</button>
              </div>`
            : ''
        }
      </div>

      ${
        periods.length === 0
          ? `<p style="color:var(--ink-muted);text-align:center;padding:36px;">ยังไม่มีเอกสารในคลัง${state.historyAcademicYear !== 'ทั้งหมด' ? `สำหรับปีการศึกษา ${esc(state.historyAcademicYear)}` : ''}</p>`
          : periods
              .map((p) => {
                const recs = groups.get(p);
                const sum = round2(recs.reduce((s, r) => s + parseNum(r.total), 0));
                return `
                <div class="period-block">
                  <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
                    <div>
                      <span style="font-family:'Chakra Petch',sans-serif;font-weight:700;font-size:16px;color:var(--wood-dark);">งวดที่ ${p}</span>
                      <span style="color:var(--ink-muted);margin-left:8px;font-size:12.5px;">${recs.length}/${PERIOD_TARGET_DAYS} วัน · รวม <span class="num" style="color:var(--ink);font-weight:700;">฿${formatMoney(sum)}</span></span>
                    </div>
                    <div style="display:flex;gap:7px;flex-wrap:wrap;">
                      <button class="btn btn-primary btn-sm" data-hist-period-merged="${p}">${ICONS.download(14)} โหลด Word รวมงวด ${p} (ไฟล์เดียว)</button>
                      <button class="btn btn-secondary btn-sm" data-hist-period-zip="${p}">${ICONS.archive(14)} แยกวัน (.zip)</button>
                    </div>
                  </div>
                  <div class="table-scroll">
                    <table class="data-table">
                      <thead>
                        <tr><th>เลข บค.</th><th>ปีการศึกษา</th><th>วันที่</th><th>รายการอาหาร</th><th class="num-col">นักเรียน</th><th class="num-col">ยอดเงิน</th><th>สถานะ</th><th>จัดการ</th></tr>
                      </thead>
                      <tbody>
                        ${recs
                          .map((r) => {
                            const { headline, subLines } = formatMenuDisplayLines(r.menu);
                            return `
                          <tr>
                            <td style="white-space:nowrap;"><span class="doc-stamp">บค.${esc(r.doc_code)}</span></td>
                            <td style="white-space:nowrap;"><span class="mono">${esc(getDocAcademicYear(r))}</span></td>
                            <td style="white-space:nowrap;">${r.day} ${esc(r.month)} ${r.year}</td>
                            <td>
                              <div style="font-weight:600;">${esc(headline)}</div>
                              ${subLines.length ? `<div style="font-size:11.5px;color:var(--ink-muted);">${subLines.map(esc).join(' · ')}</div>` : ''}
                            </td>
                            <td class="num-col">${r.students}</td>
                            <td class="num-col" style="font-weight:600;">${formatMoney(r.total)}</td>
                            <td style="white-space:nowrap;">
                              <span class="status-text ${r.director_checked ? 'ok' : ''}" style="${r.director_checked ? '' : 'color:var(--ink-muted);'}">
                                ${r.director_checked ? 'ผอ. ตรวจแล้ว' : 'รอตรวจ'}
                              </span>
                            </td>
                            <td>
                              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                                ${r.drive_docx_url ? `<a class="btn btn-secondary btn-sm" href="${esc(r.drive_docx_url)}" target="_blank">${ICONS.externalLink(13)} Drive</a>` : ''}
                                <button class="btn btn-secondary btn-sm" data-redownload-docx="${esc(r.id)}">${ICONS.download(13)} Word</button>
                                ${
                                  isDirector
                                    ? `<button class="btn btn-primary btn-sm" data-toggle-check="${esc(r.id)}">${ICONS.check(13)} ${r.director_checked ? 'ยกเลิก' : 'ตรวจแล้ว'}</button>`
                                    : `<button class="btn btn-ghost" data-delete-doc="${esc(r.id)}" style="color:var(--danger);">${ICONS.trash(14)}</button>`
                                }
                              </div>
                            </td>
                          </tr>`;
                          })
                          .join('')}
                      </tbody>
                    </table>
                  </div>
                </div>`;
              })
              .join('')
      }
    </div>`;
}

function renderLibraryContent() {
  const entries = Object.entries(state.marketPrices);
  return `
    <div class="voxel-body anim-view-enter">
      <div class="workspace-bar">
        <h2 style="margin:0;font-family:'Chakra Petch',sans-serif;font-size:21px;font-weight:700;">ราคากลางตลาดประเทศไทย (${entries.length} รายการ)</h2>
        <button id="btn-save-prices" class="btn btn-primary btn-sm">${ICONS.save(14)} บันทึกราคากลาง</button>
      </div>
      <div class="period-block" style="padding:0;overflow:hidden;">
        <table class="data-table">
          <thead><tr><th>วัตถุดิบ</th><th>หน่วย</th><th>ประเภท</th><th class="num-col">ต่ำสุด</th><th class="num-col">ราคากลาง</th><th class="num-col">สูงสุด</th></tr></thead>
          <tbody>
            ${entries
              .map(
                ([name, p]) => `
              <tr>
                <td>${esc(name)}</td>
                <td>${esc(p.unit)}</td>
                <td style="color:var(--ink-muted);">${p.scaleType === 'weight' ? 'ชั่งน้ำหนัก' : p.scaleType === 'fixed' ? 'ขวด/ห่อ' : 'นับชิ้น'}</td>
                <td class="num-col"><input class="price-input" data-mp-min="${esc(name)}" type="number" step="1" value="${Math.round(p.min)}" /></td>
                <td class="num-col"><input class="price-input" data-mp-def="${esc(name)}" type="number" step="1" value="${Math.round(p.default)}" /></td>
                <td class="num-col"><input class="price-input" data-mp-max="${esc(name)}" type="number" step="1" value="${Math.round(p.max)}" /></td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>`;
}

function renderSettingsContent() {
  const c = state.config || {};
  const academicYears = getAcademicYears();
  const activeYear = String(c.active_academic_year || state.academicYear || '2569');
  return `
    <div class="voxel-body anim-view-enter">
      <div class="workspace-bar">
        <h2 style="margin:0;font-family:'Chakra Petch',sans-serif;font-size:21px;font-weight:700;">ตั้งค่าโรงเรียน ปีการศึกษา และ Google Drive</h2>
        <button id="btn-save-settings" class="btn btn-primary btn-sm">${ICONS.save(14)} บันทึกการตั้งค่า</button>
      </div>

      <div class="period-block">
        <div style="font-family:'Chakra Petch',sans-serif;font-size:15px;font-weight:700;color:var(--wood-dark);margin-bottom:10px;">จัดการปีการศึกษา</div>
        <div class="academic-bar" style="margin-bottom:0;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <label for="s-active-year" style="font-size:12.5px;font-weight:600;color:var(--ink-sec);">ปีการศึกษาใช้งานปัจจุบัน:</label>
            <select id="s-active-year" class="year-select">
              ${academicYears.map((yr) => `<option value="${esc(yr)}" ${activeYear === String(yr) ? 'selected' : ''}>ปีการศึกษา ${esc(yr)}</option>`).join('')}
            </select>
          </div>
          <div class="add-year-form">
            <input id="settings-new-year" class="year-input mono" type="text" inputmode="numeric" maxlength="4" placeholder="เช่น 2571" />
            <button id="btn-settings-add-year" class="btn btn-secondary btn-sm">+ เพิ่มปีการศึกษา</button>
          </div>
        </div>
      </div>

      <div class="period-block">
        <div class="form-grid">
          <div class="field"><label>ชื่อโรงเรียน</label><input id="s-school" value="${esc(c.school_name)}" /></div>
          <div class="field"><label>เขตพื้นที่การศึกษา</label><input id="s-area" value="${esc(c.area_name)}" /></div>
          <div class="field"><label>ผู้จัดทำรายการ / ผู้จ่ายเงิน</label><input id="s-creator" value="${esc(c.creator_name)}" /></div>
          <div class="field"><label>เจ้าหน้าที่พัสดุ</label><input id="s-officer" value="${esc(c.officer_name)}" /></div>
          <div class="field"><label>หัวหน้าเจ้าหน้าที่</label><input id="s-head-officer" value="${esc(c.head_officer_name)}" /></div>
          <div class="field"><label>เจ้าหน้าที่การเงิน</label><input id="s-finance" value="${esc(c.finance_officer_name)}" /></div>
          <div class="field"><label>ผู้อำนวยการโรงเรียน</label><input id="s-director" value="${esc(c.director_name)}" /></div>
          <div class="field"><label>ประธานกรรมการตรวจรับพัสดุ</label><input id="s-inspector" value="${esc(c.inspector_chairman)}" /></div>
          <div class="field"><label>จำนวนนักเรียนเริ่มต้น (50–75)</label><input id="s-students" class="num" type="number" min="50" max="75" value="${c.default_students || 64}" /></div>
          <div class="field"><label>งบอาหารกลางวัน (บาท/คน/วัน)</label><input id="s-budget" class="num" type="number" step="1" value="${c.default_budget_per_student || 27}" /></div>
          <div class="field"><label>เปลี่ยน PIN ครู</label><input id="s-pin-teacher" type="password" maxlength="6" placeholder="เว้นว่างถ้าไม่เปลี่ยน" /></div>
          <div class="field"><label>เปลี่ยน PIN ผู้อำนวยการ</label><input id="s-pin-director" type="password" maxlength="6" placeholder="เว้นว่างถ้าไม่เปลี่ยน" /></div>
        </div>
        <div class="field" style="margin-top:14px;">
          <label>Google Apps Script Web App URL (Google Drive)</label>
          <input id="s-gas-url" class="mono" value="${esc(c.gas_url || '')}" placeholder="https://script.google.com/macros/s/.../exec" />
        </div>
      </div>
    </div>`;
}

function render() {
  ensureWallpaperCanvas();
  const root = document.getElementById('app');
  if (!state.role) {
    hasMountedCanvas = false;
    lastRenderedView = null;
    root.innerHTML = renderPinGate();
    bindPinEvents();
    return;
  }

  const prevWinScroll = window.scrollY;
  const prevItemsScroll = document.querySelector('.items-scroll')?.scrollTop ?? 0;

  const isDirector = state.role === 'director';
  const currentView = isDirector ? 'history' : state.view;
  const canvasAnim = !hasMountedCanvas ? 'anim-window-open' : '';
  const viewChanged = Boolean(lastRenderedView && lastRenderedView !== currentView);
  hasMountedCanvas = true;

  root.innerHTML = `
    <div class="voxel-shell">
      <div class="voxel-canvas ${canvasAnim}">
        <header class="voxel-nav">
          <div class="voxel-brand">
            ${VOXEL_GRASS_LOGO}
            <div class="brand-stack">
              <span class="brand-main">ระบบจัดเก็บเอกสารอาหารกลางวัน</span>
              <span class="brand-sub">${esc(state.config?.school_name || 'โรงเรียนบ้านป่าไผ่')}</span>
            </div>
          </div>

          <nav class="voxel-nav-links">
            ${!isDirector ? `<button class="vnav-btn ${currentView === 'workspace' ? 'active' : ''}" data-nav="workspace">${ICONS.fileText(15)} จัดทำเอกสาร</button>` : ''}
            <button class="vnav-btn ${currentView === 'history' ? 'active' : ''}" data-nav="history">
              ${ICONS.folder(15)} คลังเอกสาร <span class="vnav-badge">${state.documents.length}</span>
            </button>
            ${!isDirector ? `<button class="vnav-btn ${currentView === 'library' ? 'active' : ''}" data-nav="library">${ICONS.tag(15)} ราคากลาง</button>` : ''}
            ${!isDirector ? `<button class="vnav-btn ${currentView === 'settings' ? 'active' : ''}" data-nav="settings">${ICONS.settings(15)} ตั้งค่า</button>` : ''}
          </nav>

          <div class="voxel-nav-right">
            ${state.config?.gas_url ? `<span class="drive-pill" title="เชื่อมต่อ Google Drive แล้ว"><span class="drive-dot"></span>Drive</span>` : ''}
            <button id="nav-merged-word" class="btn btn-primary btn-sm">รวมเล่ม Word งวด ${state.period} ↗</button>
            <button id="btn-logout" class="btn btn-ghost">ออก</button>
          </div>
        </header>

        <main>
          ${
            currentView === 'workspace'
              ? renderWorkspaceContent()
              : currentView === 'library'
                ? renderLibraryContent()
                : currentView === 'settings'
                  ? renderSettingsContent()
                  : renderHistoryContent()
          }
        </main>
      </div>
    </div>`;

  lastRenderedView = currentView;

  if (!viewChanged) {
    window.scrollTo(0, prevWinScroll);
    const itemsScroll = document.querySelector('.items-scroll');
    if (itemsScroll) itemsScroll.scrollTop = prevItemsScroll;
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  bindAppEvents();
}

function bindPinEvents() {
  const input = document.getElementById('pin-input');
  const submit = async () => {
    const role = await store.verifyPin(input.value);
    if (!role) {
      toast('รหัสผ่านไม่ถูกต้อง');
      input.value = '';
      input.focus();
      return;
    }
    state.role = role;
    state.view = role === 'director' ? 'history' : 'workspace';
    sessionStorage.setItem('banpapai_role', role);
    render();
  };
  document.getElementById('pin-submit')?.addEventListener('click', submit);
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit();
  });
}

function bindAppEvents() {
  document.querySelectorAll('[data-nav]').forEach((btn) =>
    btn.addEventListener('click', () => {
      state.view = btn.dataset.nav;
      render();
    })
  );

  document.getElementById('nav-merged-word')?.addEventListener('click', () => handlePeriodAction(state.period, 'merged-docx'));

  document.getElementById('btn-logout')?.addEventListener('click', () => {
    state.role = null;
    sessionStorage.removeItem('banpapai_role');
    render();
  });

  document.querySelectorAll('[data-cal-day]').forEach((btn) =>
    btn.addEventListener('click', () => selectCalendarDate(Number(btn.dataset.calDay)))
  );
  document.getElementById('cal-today')?.addEventListener('click', () => {
    selectCalendarDate(TODAY_DAY, TODAY_MONTH, TODAY_YEAR_BE);
  });
  document.getElementById('cal-prev')?.addEventListener('click', () => {
    const idx = THAI_MONTHS.indexOf(state.month);
    if (idx === 0) selectCalendarDate(1, THAI_MONTHS[11], state.year - 1);
    else selectCalendarDate(1, THAI_MONTHS[idx - 1], state.year);
  });
  document.getElementById('cal-next')?.addEventListener('click', () => {
    const idx = THAI_MONTHS.indexOf(state.month);
    if (idx === 11) selectCalendarDate(1, THAI_MONTHS[0], state.year + 1);
    else selectCalendarDate(1, THAI_MONTHS[idx + 1], state.year);
  });

  document.getElementById('search-input')?.addEventListener('input', (e) => {
    state.search = e.target.value;
    render();
    const inp = document.getElementById('search-input');
    inp?.focus();
    inp?.setSelectionRange(inp.value.length, inp.value.length);
  });

  document.querySelectorAll('[data-cat]').forEach((btn) =>
    btn.addEventListener('click', () => {
      state.category = btn.dataset.cat;
      render();
    })
  );

  document.querySelectorAll('[data-menu-id]').forEach((card) =>
    card.addEventListener('click', () => applyMenu(card.dataset.menuId, true))
  );

  document.getElementById('student-range')?.addEventListener('input', (e) => {
    onStudentsOrRateChange(Number(e.target.value), state.budgetPerStudent);
  });
  document.getElementById('f-academic-year')?.addEventListener('change', (e) => {
    state.academicYear = e.target.value;
  });
  document.getElementById('f-doc-code')?.addEventListener('change', (e) => (state.docCode = e.target.value.trim()));
  document.getElementById('f-period')?.addEventListener('change', (e) => {
    state.period = Math.max(1, Number(e.target.value) || 1);
    render();
  });
  document.getElementById('f-rate')?.addEventListener('change', (e) => {
    onStudentsOrRateChange(state.students, e.target.value);
  });

  document.querySelectorAll('[data-qty-dec]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.qtyDec);
      const it = state.items[idx];
      const step = getScaleType(it.unit) === 'weight' ? 0.25 : 1;
      it.qty = trimNumber(Math.max(step, round2(parseNum(it.qty) - step)));
      render();
    })
  );

  document.querySelectorAll('[data-qty-inc]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.qtyInc);
      const it = state.items[idx];
      const step = getScaleType(it.unit) === 'weight' ? 0.25 : 1;
      it.qty = trimNumber(round2(parseNum(it.qty) + step));
      triggerStageAction('pick', `เพิ่ม "${it.name}" ลงตระกร้าแล้ว!`);
      render();
    })
  );

  document.querySelectorAll('[data-price-idx]').forEach((inp) =>
    inp.addEventListener('change', () => {
      const idx = Number(inp.dataset.priceIdx);
      state.items[idx].price = Math.max(1, Math.round(parseNum(inp.value)));
      render();
    })
  );

  document.getElementById('btn-auto-balance')?.addEventListener('click', () => {
    if (!state.items.length) return;
    const res = rebalanceCurrentItems(state.items, state.students * state.budgetPerStudent, state.marketPrices);
    state.items = res.items;
    state.relaxedWarning = res.relaxedPriceWarning;
    triggerStageAction('pick', 'จัดงบในตระกร้าพอดี 0.00 บาทแล้ว!');
    toast('ปรับยอดวัตถุดิบเป็น 0.00 บาทแล้ว');
    render();
  });

  document.getElementById('btn-clear-items')?.addEventListener('click', () => {
    state.selectedMenuId = null;
    state.menuName = '';
    state.items = [];
    state.speechText = 'เทตระกร้าแล้วครับ วันนี้จะทำเมนูอะไรดี?';
    render();
  });

  document.getElementById('btn-save-archive')?.addEventListener('click', handleSaveToArchive);
  document.getElementById('btn-dl-docx')?.addEventListener('click', handleDownloadTodayDocx);

  document.querySelectorAll('[data-hist-year]').forEach((b) =>
    b.addEventListener('click', () => {
      state.historyAcademicYear = b.dataset.histYear;
      render();
    })
  );
  document.getElementById('btn-hist-add-year')?.addEventListener('click', () => {
    const inp = document.getElementById('hist-new-year');
    handleAddAcademicYear(inp?.value, true);
  });
  document.getElementById('btn-settings-add-year')?.addEventListener('click', () => {
    const inp = document.getElementById('settings-new-year');
    handleAddAcademicYear(inp?.value, false);
  });

  document.querySelectorAll('[data-hist-period-merged]').forEach((b) =>
    b.addEventListener('click', () => handlePeriodAction(Number(b.dataset.histPeriodMerged), 'merged-docx', state.historyAcademicYear))
  );
  document.querySelectorAll('[data-hist-period-zip]').forEach((b) =>
    b.addEventListener('click', () => handlePeriodAction(Number(b.dataset.histPeriodZip), 'zip', state.historyAcademicYear))
  );
  document.querySelectorAll('[data-toggle-check]').forEach((b) =>
    b.addEventListener('click', async () => {
      const rec = state.documents.find((d) => d.id === b.dataset.toggleCheck);
      if (!rec) return;
      await store.markDirectorChecked(rec.id, !rec.director_checked);
      state.documents = await store.getDocuments();
      toast(rec.director_checked ? 'ยกเลิกสถานะตรวจแล้ว' : 'บันทึกสถานะตรวจแล้ว');
      render();
    })
  );
  document.querySelectorAll('[data-delete-doc]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (!confirm('ยืนยันลบหลักฐานเอกสารวันนี้')) return;
      await store.deleteDocument(b.dataset.deleteDoc);
      state.documents = await store.getDocuments();
      toast('ลบรายการแล้ว');
      render();
    })
  );
  document.querySelectorAll('[data-redownload-docx]').forEach((b) =>
    b.addEventListener('click', async () => {
      const rec = state.documents.find((d) => d.id === b.dataset.redownloadDocx);
      if (!rec) return;
      const bytes = await generateDocxBytes(await loadTemplateBytes(), rec, state.config);
      downloadBlob(
        new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
        buildOutputFilename(rec.day, rec.month, rec.year, rec.doc_code, 'docx')
      );
    })
  );

  document.getElementById('btn-save-prices')?.addEventListener('click', async () => {
    const updated = { ...state.marketPrices };
    document.querySelectorAll('[data-mp-min]').forEach((el) => (updated[el.dataset.mpMin] = { ...updated[el.dataset.mpMin], min: Math.round(parseNum(el.value)) }));
    document.querySelectorAll('[data-mp-def]').forEach((el) => (updated[el.dataset.mpDef] = { ...updated[el.dataset.mpDef], default: Math.round(parseNum(el.value)) }));
    document.querySelectorAll('[data-mp-max]').forEach((el) => (updated[el.dataset.mpMax] = { ...updated[el.dataset.mpMax], max: Math.round(parseNum(el.value)) }));
    state.marketPrices = await store.saveMarketPrices(updated);
    toast('บันทึกราคากลางแล้ว');
  });

  document.getElementById('btn-save-settings')?.addEventListener('click', async () => {
    const patch = {
      school_name: document.getElementById('s-school').value.trim(),
      area_name: document.getElementById('s-area').value.trim(),
      creator_name: document.getElementById('s-creator').value.trim(),
      officer_name: document.getElementById('s-officer').value.trim(),
      head_officer_name: document.getElementById('s-head-officer').value.trim(),
      finance_officer_name: document.getElementById('s-finance').value.trim(),
      director_name: document.getElementById('s-director').value.trim(),
      inspector_chairman: document.getElementById('s-inspector').value.trim(),
      default_students: Math.min(75, Math.max(50, Number(document.getElementById('s-students').value) || 64)),
      default_budget_per_student: Math.round(parseNum(document.getElementById('s-budget').value)) || 27,
      active_academic_year: document.getElementById('s-active-year')?.value || state.academicYear,
      gas_url: document.getElementById('s-gas-url').value.trim(),
    };
    const newTPin = document.getElementById('s-pin-teacher').value.trim();
    const newDPin = document.getElementById('s-pin-director').value.trim();
    if (newTPin.length >= 4) patch.teacher_pin_hash = await hashPin(newTPin);
    if (newDPin.length >= 4) patch.director_pin_hash = await hashPin(newDPin);

    state.config = await store.saveConfig(patch);
    state.students = state.config.default_students;
    state.budgetPerStudent = state.config.default_budget_per_student;
    state.academicYear = state.config.active_academic_year || state.academicYear;
    toast('บันทึกการตั้งค่าแล้ว');
    render();
  });
}

async function init() {
  state.config = await store.getConfig();
  state.menus = await store.getMenus();
  state.marketPrices = await store.getMarketPrices();
  state.documents = await store.getDocuments();
  state.students = state.config.default_students || 64;
  state.budgetPerStudent = state.config.default_budget_per_student || 27;
  state.academicYear = String(state.config.active_academic_year || '2569');
  state.day = TODAY_DAY;
  state.month = TODAY_MONTH;
  state.year = TODAY_YEAR_BE;
  state.docCode = nextDocCode(state.documents, state.config.default_year || 2570);

  const todayExisting = findDocByDate(TODAY_DAY, TODAY_MONTH, TODAY_YEAR_BE);
  if (todayExisting) {
    selectCalendarDate(TODAY_DAY, TODAY_MONTH, TODAY_YEAR_BE);
    return;
  }

  if (state.menus.length) {
    const first = state.menus[0];
    state.selectedMenuId = first.id;
    state.menuName = first.name;
    const res = scaleAndBalanceMenu(first.items, state.students, state.budgetPerStudent, state.marketPrices, first.baseStudents || 64);
    state.items = res.items;
  }
  render();
}

init();
