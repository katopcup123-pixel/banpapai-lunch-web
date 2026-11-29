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
};

let templateCache = null;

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

function findDocByDate(day, month, year) {
  return state.documents.find(
    (d) => Number(d.day) === Number(day) && String(d.month) === String(month) && Number(d.year) === Number(year)
  );
}

function selectCalendarDate(day, month = state.month, year = state.year) {
  state.day = Number(day);
  state.month = month;
  state.year = Number(year);

  const existing = findDocByDate(state.day, state.month, state.year);
  if (existing) {
    state.docCode = existing.doc_code;
    state.period = Number(existing.period || 1);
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

function applyMenu(menuId) {
  const menu = state.menus.find((m) => m.id === menuId);
  if (!menu) return;
  state.selectedMenuId = menu.id;
  state.menuName = menu.name;
  const res = scaleAndBalanceMenu(menu.items, state.students, state.budgetPerStudent, state.marketPrices, menu.baseStudents || 64);
  state.items = res.items;
  state.relaxedWarning = res.relaxedPriceWarning;
  render();
}

function onStudentsOrRateChange(newStudents, newRate) {
  state.students = Math.min(75, Math.max(50, Number(newStudents) || 64));
  state.budgetPerStudent = Math.max(1, parseNum(newRate) || 27);
  if (state.selectedMenuId) {
    applyMenu(state.selectedMenuId);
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
    toast('เลือกเมนูอาหารก่อนบันทึก');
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
      toast('กำลังบันทึกและส่งไฟล์เข้า Google Drive');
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

    await store.saveDocument({
      ...existing,
      ...payload,
      drive_docx_url: driveDocxUrl,
    });
    state.documents = await store.getDocuments();

    const periodCount = state.documents.filter((d) => Number(d.period || 1) === Number(payload.period)).length;
    toast(`บันทึก บค.${payload.doc_code} เข้าคลังแล้ว (งวดที่ ${payload.period}: ${periodCount}/${PERIOD_TARGET_DAYS} วัน)`);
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

async function handlePeriodAction(periodNum, action) {
  const recs = state.documents.filter((d) => Number(d.period || 1) === Number(periodNum));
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
      toast(`ดาวน์โหลดไฟล์ Word รวมงวดที่ ${periodNum} (${recs.length} วัน) แล้ว`);
    } else if (action === 'zip') {
      const bytes = await buildPeriodZipBytes(tpl, recs, state.config);
      downloadBlob(new Blob([bytes], { type: 'application/zip' }), `เอกสารWord_งวดที่${periodNum}_${recs.length}วัน_พศ${year}.zip`);
      toast(`ดาวน์โหลดไฟล์ Word แยกวันงวดที่ ${periodNum} แล้ว`);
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
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:20px;">
          <div class="brand-mark">${ICONS.bamboo(18)}</div>
          <div>
            <div class="brand-name">${esc(state.config?.school_name || 'โรงเรียนบ้านป่าไผ่')}</div>
            <div class="brand-sub">ระบบเอกสารอาหารกลางวัน (บค.)</div>
          </div>
        </div>
        <label for="pin-input" style="font-size:13px;color:var(--text-secondary);">กรอกรหัสผ่าน 4–6 หลักเพื่อเข้าใช้งาน</label>
        <input id="pin-input" class="pin-input" type="password" inputmode="numeric" maxlength="6" placeholder="••••" autofocus />
        <button id="pin-submit" class="btn btn-primary" style="width:100%;">เข้าสู่ระบบ</button>
        <p style="margin:16px 0 0;font-size:12px;color:var(--text-muted);">
          รหัสเริ่มต้น: ครูผู้จัดทำ <span class="mono">1234</span> · ผู้อำนวยการ <span class="mono">0000</span>
        </p>
      </div>
    </div>`;
}

function renderMiniCalendar() {
  const monthIndex = THAI_MONTHS.indexOf(state.month);
  const gregorianYear = state.year - 543;
  const firstDow = new Date(gregorianYear, monthIndex, 1).getDay();
  const daysInMonth = new Date(gregorianYear, monthIndex + 1, 0).getDate();
  const dows = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push(`<div class="mini-day empty"></div>`);
  for (let d = 1; d <= daysInMonth; d++) {
    const dow = (firstDow + d - 1) % 7;
    const isWeekend = dow === 0 || dow === 6;
    const isToday = d === TODAY_DAY && state.month === TODAY_MONTH && state.year === TODAY_YEAR_BE;
    const doc = findDocByDate(d, state.month, state.year);
    const isSelected = d === state.day;
    cells.push(`
      <button class="mini-day ${isWeekend ? 'weekend' : ''} ${isToday ? 'today' : ''} ${doc ? 'saved' : ''} ${isSelected ? 'selected' : ''}" data-cal-day="${d}" title="${doc ? `บค.${esc(doc.doc_code)}` : `${d} ${state.month} ${state.year}`}">
        <span>${d}</span>
        ${doc ? `<span class="mini-dot"></span>` : ''}
      </button>`);
  }

  return `
    <div class="mini-cal">
      <div class="mini-cal-head">
        <div class="mini-cal-title">${esc(state.month)} ${state.year}</div>
        <div class="mini-cal-nav">
          <button id="cal-today" class="btn btn-ghost" style="height:28px;font-size:12px;">วันนี้</button>
          <button id="cal-prev" class="icon-btn" title="เดือนก่อน">${ICONS.chevronLeft(16)}</button>
          <button id="cal-next" class="icon-btn" title="เดือนถัดไป">${ICONS.chevronRight(16)}</button>
        </div>
      </div>
      <div class="mini-cal-grid">
        ${dows.map((d) => `<div class="mini-dow">${d}</div>`).join('')}
        ${cells.join('')}
      </div>
    </div>`;
}

function renderWorkspace() {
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

  return `
    <div class="work-grid">
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">รายการอาหารสำหรับวันที่ ${state.day} ${esc(state.month)} ${state.year}</h2>
            <p class="panel-sub">เลือกเมนูเพื่อปรับปริมาณวัตถุดิบให้พอดีงบ ${formatMoney(target, false)} บาท (${state.students} คน)</p>
          </div>
          <span class="doc-stamp">${filtered.length} เมนู</span>
        </div>

        <div class="filter-row">
          <div class="search-field">
            ${ICONS.search(16)}
            <input id="search-input" placeholder="ค้นหาเมนูหรือวัตถุดิบ" value="${esc(state.search)}" />
          </div>
        </div>

        <div class="cat-bar">
          ${categories.map((c) => `<button class="cat-btn ${state.category === c ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
        </div>

        <div class="menu-grid">
          ${filtered
            .map((m) => {
              const { headline, subLines } = formatMenuDisplayLines(m.name);
              const selected = state.selectedMenuId === m.id;
              return `
              <article class="menu-card ${selected ? 'selected' : ''}" data-menu-id="${esc(m.id)}">
                <div class="menu-photo-wrap">
                  <img class="menu-photo" src="${esc(m.photo)}" alt="${esc(headline)}" loading="lazy" onerror="this.style.display='none'" />
                </div>
                <div class="menu-body">
                  <div class="menu-headline">${esc(headline)}</div>
                  ${
                    subLines.length
                      ? `<ul class="menu-sub-list">${subLines.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>`
                      : ''
                  }
                  <div class="menu-foot">
                    <span>${m.items.length} รายการ · <span class="num">${formatMoney(target, false)}</span> บาท</span>
                    <span class="menu-select-label">${selected ? 'เลือกอยู่' : 'เลือกเมนู'}</span>
                  </div>
                </div>
              </article>`;
            })
            .join('')}
        </div>
      </section>

      <div class="right-col">
        ${renderMiniCalendar()}

        <aside class="panel ledger-panel">
          <div class="panel-head" style="margin-bottom:0;">
            <div>
              <h3 class="panel-title">ใบงานวันที่ ${state.day} ${esc(state.month)} ${state.year}</h3>
              <p class="panel-sub">${existingDoc ? 'มีหลักฐานบันทึกในคลังแล้ว' : 'เอกสารใหม่ รันเลข บค. อัตโนมัติ'}</p>
            </div>
            <span class="doc-stamp ${existingDoc ? 'saved' : ''}">บค.${esc(state.docCode)}</span>
          </div>

          <div class="student-bar">
            <span style="font-size:13px;font-weight:500;white-space:nowrap;">นักเรียน <span class="num">${state.students}</span> คน</span>
            <input id="student-range" type="range" min="50" max="75" value="${state.students}" />
            <span class="num" style="font-size:13px;font-weight:500;color:var(--accent);white-space:nowrap;">${formatMoney(target, false)} บ.</span>
          </div>

          <div class="meta-grid">
            <div class="field"><label>เลข บค.</label><input id="f-doc-code" class="mono" value="${esc(state.docCode)}" /></div>
            <div class="field"><label>งวดที่</label><input id="f-period" class="num" type="number" min="1" value="${state.period}" /></div>
            <div class="field"><label>บาท/คน</label><input id="f-rate" class="num" type="number" step="1" value="${state.budgetPerStudent}" /></div>
          </div>

          <div class="section-bar">
            <span>วัตถุดิบ (${state.items.length} รายการ)</span>
            <div style="display:flex;gap:8px;align-items:center;">
              <button class="btn btn-ghost" id="btn-auto-balance">${ICONS.scale(14)} ปรับพอดีงบ</button>
              <button class="btn-link" id="btn-clear-items" style="color:var(--negative);">ล้าง</button>
            </div>
          </div>

          ${
            state.relaxedWarning
              ? `<div style="font-size:12px;color:var(--text-secondary);background:var(--raised);padding:8px 12px;border-radius:var(--r-md);">ปรับราคาเครื่องปรุงเกินช่วงราคากลางเล็กน้อยเพื่อให้ยอดลงตัว 0.00 บาท</div>`
              : ''
          }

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
                            <span class="num">= ${formatMoney(amt, false)} บ.</span>
                          </div>
                        </div>
                        <div class="qty-ctrl">
                          <button class="qty-btn" data-qty-dec="${idx}" aria-label="ลดจำนวน">−</button>
                          <span class="qty-val">${esc(trimNumber(it.qty))} ${esc(it.unit)}</span>
                          <button class="qty-btn" data-qty-inc="${idx}" aria-label="เพิ่มจำนวน">+</button>
                        </div>
                      </div>`;
                    })
                    .join('')
                : `<div style="text-align:center;color:var(--text-muted);padding:24px 12px;font-size:13px;">เลือกเมนูอาหารจากฝั่งซ้าย</div>`
            }
          </div>

          <div class="ledger-summary">
            <div class="sum-row"><span>งบต่อวัน (${state.students} × ${state.budgetPerStudent})</span><span class="num">${formatMoney(target)} บาท</span></div>
            <div class="sum-row"><span>เฉลี่ยต่อคน</span><span class="num">${formatMoney(avg)} บาท</span></div>
            <div class="sum-row">
              <span>ส่วนต่างงบ</span>
              <span class="status-text ${diff === 0 ? 'ok' : 'err'}">
                ${diff === 0 ? 'พอดีงบ 0.00 บาท' : diff > 0 ? `เหลืองบ ${formatMoney(diff)} บาท` : `เกินงบ ${formatMoney(Math.abs(diff))} บาท`}
              </span>
            </div>
            <div class="sum-total"><span>ยอดรวมทั้งสิ้น</span><span class="num">${formatMoney(total)} บาท</span></div>
            <div style="font-size:12px;color:var(--text-muted);text-align:right;">(${thaiBahtText(total)})</div>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px;">
            <button id="btn-save-archive" class="btn btn-primary" style="width:100%;" ${state.busy ? 'disabled' : ''}>
              ${ICONS.save(16)} ${state.busy ? 'กำลังบันทึก' : 'บันทึกเข้าคลังเอกสาร'}
            </button>
            <button id="btn-dl-docx" class="btn btn-secondary" style="width:100%;" ${state.busy ? 'disabled' : ''}>
              ${ICONS.download(16)} ดาวน์โหลด Word วันนี้ (.docx)
            </button>
          </div>
        </aside>
      </div>
    </div>`;
}

function renderHistoryView() {
  const groups = new Map();
  for (const d of state.documents) {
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
    <section class="panel">
      <div class="panel-head">
        <div>
          <h2 class="panel-title">คลังหลักฐานเอกสารรายงวด${isDirector ? ' — มุมมองผู้อำนวยการ' : ''}</h2>
          <p class="panel-sub">เรียงตามเลข บค. จากน้อยไปมาก แบ่งงวดละ 10 วันทำการ</p>
        </div>
        <span class="doc-stamp">${store.mode === 'firestore' ? 'ซิงก์ออนไลน์' : 'จัดเก็บในเครื่อง'}</span>
      </div>

      ${
        periods.length === 0
          ? `<p style="color:var(--text-muted);text-align:center;padding:32px;">ยังไม่มีเอกสารในคลัง</p>`
          : periods
              .map((p) => {
                const recs = groups.get(p);
                const sum = round2(recs.reduce((s, r) => s + parseNum(r.total), 0));
                return `
                <div class="period-block">
                  <div class="panel-head" style="margin-bottom:12px;">
                    <div>
                      <span style="font-weight:600;">งวดที่ ${p}</span>
                      <span style="color:var(--text-muted);margin-left:8px;">${recs.length} / ${PERIOD_TARGET_DAYS} วัน · รวม <span class="num" style="color:var(--text-primary);font-weight:500;">${formatMoney(sum)}</span> บาท</span>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                      <button class="btn btn-primary btn-sm" data-hist-period-merged="${p}">${ICONS.download(14)} โหลด Word รวมงวด ${p} (ไฟล์เดียว)</button>
                      <button class="btn btn-secondary btn-sm" data-hist-period-zip="${p}">${ICONS.archive(14)} แยกวัน (.zip)</button>
                    </div>
                  </div>
                  <div style="overflow-x:auto;">
                    <table class="data-table">
                      <thead>
                        <tr>
                          <th>เลข บค.</th>
                          <th>วันที่</th>
                          <th>รายการอาหาร</th>
                          <th class="num-col">นักเรียน</th>
                          <th class="num-col">ยอดเงิน (บาท)</th>
                          <th>สถานะตรวจ</th>
                          <th>จัดการ</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${recs
                          .map((r) => {
                            const { headline, subLines } = formatMenuDisplayLines(r.menu);
                            return `
                          <tr>
                            <td style="white-space:nowrap;"><span class="doc-stamp">บค.${esc(r.doc_code)}</span></td>
                            <td style="white-space:nowrap;">${r.day} ${esc(r.month)} ${r.year}</td>
                            <td>
                              <div style="font-weight:500;">${esc(headline)}</div>
                              ${subLines.length ? `<div style="font-size:12px;color:var(--text-muted);">${subLines.map(esc).join(' · ')}</div>` : ''}
                            </td>
                            <td class="num-col" style="white-space:nowrap;">${r.students}</td>
                            <td class="num-col" style="white-space:nowrap;font-weight:500;">${formatMoney(r.total)}</td>
                            <td style="white-space:nowrap;">
                              <span class="status-text ${r.director_checked ? 'ok' : ''}" style="${r.director_checked ? '' : 'color:var(--text-muted);'}">
                                ${r.director_checked ? 'ผอ. ตรวจแล้ว' : 'รอตรวจ'}
                              </span>
                            </td>
                            <td>
                              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                                ${r.drive_docx_url ? `<a class="btn btn-secondary btn-sm" href="${esc(r.drive_docx_url)}" target="_blank">${ICONS.externalLink(14)} Drive</a>` : ''}
                                <button class="btn btn-secondary btn-sm" data-redownload-docx="${esc(r.id)}">${ICONS.download(14)} Word</button>
                                ${
                                  isDirector
                                    ? `<button class="btn btn-primary btn-sm" data-toggle-check="${esc(r.id)}">${ICONS.check(14)} ${r.director_checked ? 'ยกเลิก' : 'ตรวจแล้ว'}</button>`
                                    : `<button class="btn btn-ghost" data-delete-doc="${esc(r.id)}" title="ลบ" style="color:var(--negative);">${ICONS.trash(14)}</button>`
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
    </section>`;
}

function renderLibraryView() {
  const entries = Object.entries(state.marketPrices);
  return `
    <section class="panel">
      <div class="panel-head">
        <div>
          <h2 class="panel-title">ราคากลางตลาดประเทศไทย</h2>
          <p class="panel-sub">${entries.length} รายการวัตถุดิบ สำหรับคำนวณสัดส่วนเมื่อปรับจำนวนนักเรียน 50–75 คน</p>
        </div>
        <button id="btn-save-prices" class="btn btn-primary btn-sm">${ICONS.save(14)} บันทึกราคากลาง</button>
      </div>
      <div style="max-height:540px;overflow-y:auto;">
        <table class="data-table">
          <thead><tr><th>วัตถุดิบ</th><th>หน่วย</th><th>ประเภท</th><th class="num-col">ต่ำสุด</th><th class="num-col">ราคากลาง</th><th class="num-col">สูงสุด</th></tr></thead>
          <tbody>
            ${entries
              .map(
                ([name, p]) => `
              <tr>
                <td>${esc(name)}</td>
                <td>${esc(p.unit)}</td>
                <td style="color:var(--text-muted);">${p.scaleType === 'weight' ? 'ชั่งน้ำหนัก' : p.scaleType === 'fixed' ? 'ขวด/ห่อ' : 'นับชิ้น'}</td>
                <td class="num-col"><input class="price-input" data-mp-min="${esc(name)}" type="number" step="1" value="${Math.round(p.min)}" /></td>
                <td class="num-col"><input class="price-input" data-mp-def="${esc(name)}" type="number" step="1" value="${Math.round(p.default)}" /></td>
                <td class="num-col"><input class="price-input" data-mp-max="${esc(name)}" type="number" step="1" value="${Math.round(p.max)}" /></td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>`;
}

function renderSettingsView() {
  const c = state.config || {};
  return `
    <section class="panel">
      <div class="panel-head">
        <div>
          <h2 class="panel-title">ตั้งค่าโรงเรียนและรายชื่อเจ้าหน้าที่</h2>
          <p class="panel-sub">ข้อมูลนี้จะถูกเติมลงในแบบฟอร์ม Word ทุกฉบับโดยอัตโนมัติ</p>
        </div>
        <button id="btn-save-settings" class="btn btn-primary btn-sm">${ICONS.save(14)} บันทึกการตั้งค่า</button>
      </div>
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
        <div class="field"><label>ค่าหัวต่อคน (บาท)</label><input id="s-budget" class="num" type="number" step="1" value="${c.default_budget_per_student || 27}" /></div>
        <div class="field"><label>เปลี่ยน PIN ครู (เว้นว่างถ้าไม่เปลี่ยน)</label><input id="s-pin-teacher" type="password" maxlength="6" placeholder="4–6 หลัก" /></div>
        <div class="field"><label>เปลี่ยน PIN ผู้อำนวยการ (เว้นว่างถ้าไม่เปลี่ยน)</label><input id="s-pin-director" type="password" maxlength="6" placeholder="4–6 หลัก" /></div>
      </div>
      <div class="field" style="margin-top:16px;">
        <label>Google Apps Script Web App URL (เชื่อม Google Drive)</label>
        <input id="s-gas-url" class="mono" value="${esc(c.gas_url || '')}" placeholder="https://script.google.com/macros/s/.../exec" />
      </div>
    </section>`;
}

function render() {
  const root = document.getElementById('app');
  if (!state.role) {
    root.innerHTML = renderPinGate();
    bindPinEvents();
    return;
  }

  const isDirector = state.role === 'director';
  const currentView = isDirector ? 'history' : state.view;
  const target = round2(state.students * state.budgetPerStudent);
  const periodDocs = state.documents.filter((d) => Number(d.period || 1) === Number(state.period));

  root.innerHTML = `
    <div class="app-shell">
      <header class="site-header">
        <div class="topbar">
          <div class="brand">
            <div class="brand-mark">${ICONS.bamboo(18)}</div>
            <div>
              <div class="brand-name">${esc(state.config?.school_name || 'โรงเรียนบ้านป่าไผ่')}</div>
              <div class="brand-sub">เอกสารอาหารกลางวัน · ${TODAY_DAY} ${TODAY_MONTH} ${TODAY_YEAR_BE}</div>
            </div>
          </div>

          <nav class="nav-links" aria-label="เมนูหลัก">
            ${
              !isDirector
                ? `<button class="nav-link ${currentView === 'workspace' ? 'active' : ''}" data-nav="workspace">${ICONS.fileText(16)} จัดทำเอกสาร</button>`
                : ''
            }
            <button class="nav-link ${currentView === 'history' ? 'active' : ''}" data-nav="history">${ICONS.folder(16)} คลังหลักฐาน <span class="nav-count">${state.documents.length}</span></button>
            ${
              !isDirector
                ? `<button class="nav-link ${currentView === 'library' ? 'active' : ''}" data-nav="library">${ICONS.tag(16)} ราคากลาง</button>
                   <button class="nav-link ${currentView === 'settings' ? 'active' : ''}" data-nav="settings">${ICONS.settings(16)} ตั้งค่า</button>`
                : ''
            }
          </nav>

          <div class="header-actions">
            <button id="btn-top-merged" class="btn btn-primary btn-sm" ${state.busy ? 'disabled' : ''}>
              ${ICONS.download(14)} รวมงวด ${state.period} (.docx)
            </button>
            <div class="user-meta">
              <div class="user-name">${isDirector ? esc(state.config?.director_name) : esc(state.config?.creator_name)}</div>
              <div class="user-role">${isDirector ? 'ผู้อำนวยการ' : 'ครูผู้จัดทำ'} · <button id="btn-logout" class="btn-link">ออก</button></div>
            </div>
          </div>
        </div>
      </header>

      <main class="page">
        <section class="stat-strip" aria-label="สรุปสถานะปัจจุบัน">
          <div class="stat-card">
            <span class="stat-label">จำนวนนักเรียน</span>
            <span class="stat-value">${state.students} คน</span>
            <span class="stat-note">ปรับได้ 50–75 คน</span>
          </div>
          <div class="stat-card">
            <span class="stat-label">งบอาหารกลางวันต่อวัน</span>
            <span class="stat-value accent">${formatMoney(target, false)} บาท</span>
            <span class="stat-note">${state.budgetPerStudent} บาทต่อคน</span>
          </div>
          <div class="stat-card">
            <span class="stat-label">งวดที่ ${state.period}</span>
            <span class="stat-value">${periodDocs.length} / ${PERIOD_TARGET_DAYS} วัน</span>
            <span class="stat-note">${periodDocs.length >= PERIOD_TARGET_DAYS ? 'ครบพร้อมรวมเล่ม' : `ขาดอีก ${PERIOD_TARGET_DAYS - periodDocs.length} วัน`}</span>
          </div>
          <div class="stat-card">
            <span class="stat-label">เลขที่เอกสารปัจจุบัน</span>
            <span class="stat-value mono">บค.${esc(state.docCode)}</span>
            <span class="stat-note">ในคลังทั้งหมด ${state.documents.length} ฉบับ</span>
          </div>
        </section>

        ${
          currentView === 'workspace'
            ? renderWorkspace()
            : currentView === 'library'
              ? renderLibraryView()
              : currentView === 'settings'
                ? renderSettingsView()
                : renderHistoryView()
        }
      </main>
    </div>`;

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

  document.getElementById('btn-top-merged')?.addEventListener('click', () => handlePeriodAction(state.period, 'merged-docx'));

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
    card.addEventListener('click', () => applyMenu(card.dataset.menuId))
  );

  document.getElementById('student-range')?.addEventListener('input', (e) => {
    onStudentsOrRateChange(Number(e.target.value), state.budgetPerStudent);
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
    toast('ปรับยอดวัตถุดิบเป็น 0.00 บาทแล้ว');
    render();
  });

  document.getElementById('btn-clear-items')?.addEventListener('click', () => {
    state.selectedMenuId = null;
    state.menuName = '';
    state.items = [];
    render();
  });

  document.getElementById('btn-save-archive')?.addEventListener('click', handleSaveToArchive);
  document.getElementById('btn-dl-docx')?.addEventListener('click', handleDownloadTodayDocx);

  document.querySelectorAll('[data-hist-period-merged]').forEach((b) =>
    b.addEventListener('click', () => handlePeriodAction(Number(b.dataset.histPeriodMerged), 'merged-docx'))
  );
  document.querySelectorAll('[data-hist-period-zip]').forEach((b) =>
    b.addEventListener('click', () => handlePeriodAction(Number(b.dataset.histPeriodZip), 'zip'))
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
      gas_url: document.getElementById('s-gas-url').value.trim(),
    };
    const newTPin = document.getElementById('s-pin-teacher').value.trim();
    const newDPin = document.getElementById('s-pin-director').value.trim();
    if (newTPin.length >= 4) patch.teacher_pin_hash = await hashPin(newTPin);
    if (newDPin.length >= 4) patch.director_pin_hash = await hashPin(newDPin);

    state.config = await store.saveConfig(patch);
    state.students = state.config.default_students;
    state.budgetPerStudent = state.config.default_budget_per_student;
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
