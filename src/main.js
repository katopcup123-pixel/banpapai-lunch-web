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
import { generateDocxBytes, buildPeriodZipBytes } from './lib/docxEngine.js';
import { renderDailyPrintHtml, renderPeriodPrintHtml, generatePdfBlob } from './lib/pdfEngine.js';
import { uploadToDrive } from './lib/driveBridge.js';
import { mountLightShader } from './lib/shaderBg.js';
import { getScaleType } from './data/marketPrices.js';

const store = createStore(FIREBASE_CONFIG);
const PERIOD_TARGET_DAYS = 10;

const state = {
  role: sessionStorage.getItem('banpapai_role') || null,
  view: 'calendar', // 'calendar' | 'history' | 'library' | 'settings'
  config: null,
  menus: [],
  marketPrices: {},
  documents: [],
  search: '',
  category: 'ทั้งหมด',
  // Selected calendar date & form
  day: 1,
  month: 'พฤษภาคม',
  year: 2570,
  period: 1,
  docCode: '001/2570',
  students: 62,
  budgetPerStudent: 27,
  selectedMenuId: null,
  menuName: '',
  items: [],
  relaxedWarning: false,
  busy: false,
};

let templateCache = null;
let shaderInstance = null;

async function loadTemplateBytes() {
  if (templateCache) return templateCache;
  const res = await fetch('./template.docx');
  if (!res.ok) throw new Error('ไม่พบไฟล์ template.docx');
  templateCache = await res.arrayBuffer();
  return templateCache;
}

function toast(msg, ms = 3500) {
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

function openPrintWindow(htmlContent, title = 'พิมพ์เอกสารอาหารกลางวัน') {
  const win = window.open('', '_blank', 'width=960,height=800');
  if (!win) {
    toast('เบราว์เซอร์บล็อกหน้าต่างพิมพ์ กรุณาอนุญาต Pop-up หรือกดดาวน์โหลด PDF แทน');
    return;
  }
  win.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8"/><title>${esc(title)}</title>
    <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;700&display=swap" rel="stylesheet"/>
    <style>@media print { @page { size: A4 portrait; margin: 0; } body { margin: 0; } }</style>
  </head><body>${htmlContent}<script>window.onload=()=>setTimeout(()=>window.print(),450);</script></body></html>`);
  win.document.close();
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
    state.students = Number(existing.students || 62);
    state.budgetPerStudent = parseNum(existing.budget_per_student || 27);
    state.menuName = existing.menu;
    state.items = (existing.ingredients || []).map((it) => ({ ...it }));
    const matched = state.menus.find((m) => m.name === existing.menu);
    state.selectedMenuId = matched ? matched.id : null;
    state.relaxedWarning = false;
  } else {
    state.docCode = nextDocCode(state.documents, state.year);
    // Suggest period based on every 10 saved docs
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
  const res = scaleAndBalanceMenu(menu.items, state.students, state.budgetPerStudent, state.marketPrices, menu.baseStudents || 62);
  state.items = res.items;
  state.relaxedWarning = res.relaxedPriceWarning;
  render();
}

function onStudentsOrRateChange(newStudents, newRate) {
  state.students = Math.min(75, Math.max(50, Number(newStudents) || 62));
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

// ONE-CLICK SAVE -> SAVES EVIDENCE + DOWNLOADS BOTH WORD (.docx) & PDF (.pdf) + UPLOADS TO DRIVE
async function handleSaveBothFiles() {
  if (!state.items.length) {
    toast('กรุณาเลือกเมนูอาหารก่อนบันทึก');
    return;
  }

  const target = round2(state.students * state.budgetPerStudent);
  const total = calcItemsTotal(state.items);
  if (Math.abs(target - total) >= 0.01) {
    const ok = confirm(
      `ยอดวัตถุดิบ (${formatMoney(total)} บ.) ไม่เท่ากับงบต่อวัน (${formatMoney(target)} บ.)\nกด OK เพื่อปรับปิดยอดให้เหลือ 0.00 บาทอัตโนมัติแล้วบันทึกทันที`
    );
    if (!ok) return;
    const res = rebalanceCurrentItems(state.items, target, state.marketPrices);
    state.items = res.items;
    state.relaxedWarning = res.relaxedPriceWarning;
  }

  state.busy = true;
  render();

  try {
    const payload = {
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

    // 1. Generate Word (.docx)
    const tpl = await loadTemplateBytes();
    const docxBytes = await generateDocxBytes(tpl, payload, state.config);
    const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    const docxName = buildOutputFilename(payload.day, payload.month, payload.year, payload.doc_code, 'docx');
    downloadBlob(new Blob([docxBytes], { type: docxMime }), docxName);

    // 2. Generate PDF (.pdf)
    const html = renderDailyPrintHtml(payload, state.config);
    const pdfBlob = await generatePdfBlob(html);
    const pdfBytes = new Uint8Array(await pdfBlob.arrayBuffer());
    const pdfName = buildOutputFilename(payload.day, payload.month, payload.year, payload.doc_code, 'pdf');
    setTimeout(() => downloadBlob(pdfBlob, pdfName), 350);

    // 3. Upload both to Google Drive if configured
    let driveDocxUrl = '';
    let drivePdfUrl = '';
    if (state.config?.gas_url) {
      toast('กำลังเก็บไฟล์ Word และ PDF ลง Google Drive...');
      const [upDocx, upPdf] = await Promise.all([
        uploadToDrive(state.config.gas_url, { filename: docxName, mimeType: docxMime, bytes: docxBytes, year: payload.year, period: payload.period }),
        uploadToDrive(state.config.gas_url, { filename: pdfName, mimeType: 'application/pdf', bytes: pdfBytes, year: payload.year, period: payload.period }),
      ]);
      if (upDocx.ok) driveDocxUrl = upDocx.fileUrl;
      if (upPdf.ok) drivePdfUrl = upPdf.fileUrl;
    }

    // 4. Save evidence record
    const existing = findDocByDate(payload.day, payload.month, payload.year);
    await store.saveDocument({
      ...existing,
      ...payload,
      drive_docx_url: driveDocxUrl || existing?.drive_docx_url || '',
      drive_pdf_url: drivePdfUrl || existing?.drive_pdf_url || '',
    });
    state.documents = await store.getDocuments();

    const periodCount = state.documents.filter((d) => Number(d.period || 1) === Number(payload.period)).length;
    if (periodCount >= PERIOD_TARGET_DAYS) {
      toast(`บันทึกครบ ${periodCount}/${PERIOD_TARGET_DAYS} วันแล้ว! กดพิมพ์รวมเล่มทั้งงวดในไฟล์เดียวได้เลย`, 5000);
    } else {
      toast(`บันทึกสำเร็จ! ออกไฟล์ Word + PDF (${payload.doc_code}) เรียบร้อยแล้ว`);
    }
  } catch (err) {
    console.error(err);
    toast(`เกิดข้อผิดพลาด: ${err.message}`);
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

  if (action === 'print') {
    const html = renderPeriodPrintHtml(periodNum, recs, state.config);
    openPrintWindow(html, `พิมพ์เอกสารอาหารกลางวัน งวดที่ ${periodNum} (${recs.length} วัน)`);
    return;
  }

  state.busy = true;
  render();
  try {
    const year = recs[0].year || state.year;
    if (action === 'pdf') {
      const html = renderPeriodPrintHtml(periodNum, recs, state.config);
      const blob = await generatePdfBlob(html);
      const filename = `รวมเล่มอาหารกลางวัน_งวดที่${periodNum}_${recs.length}วัน_พศ${year}.pdf`;
      downloadBlob(blob, filename);
      if (state.config?.gas_url) {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        await uploadToDrive(state.config.gas_url, { filename, mimeType: 'application/pdf', bytes, year, period: periodNum });
      }
      toast(`ดาวน์โหลด PDF รวมเล่มงวดที่ ${periodNum} (${recs.length} วัน) เรียบร้อย`);
    } else if (action === 'zip') {
      const tpl = await loadTemplateBytes();
      const bytes = await buildPeriodZipBytes(tpl, recs, state.config);
      const filename = `เอกสารWord_งวดที่${periodNum}_${recs.length}วัน_พศ${year}.zip`;
      downloadBlob(new Blob([bytes], { type: 'application/zip' }), filename);
      toast(`ดาวน์โหลดไฟล์ Word รวมงวดที่ ${periodNum} (.ZIP) เรียบร้อย`);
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
        <div class="brand-icon" style="margin:0 auto 14px;">🍱</div>
        <h2 style="margin:0 0 6px;">${esc(state.config?.school_name || 'โรงเรียนบ้านป่าไผ่')}</h2>
        <p style="margin:0;color:var(--muted);font-size:13px;">ระบบจัดทำและจัดเก็บหลักฐานเอกสารอาหารกลางวัน</p>
        <input id="pin-input" class="pin-input" type="password" inputmode="numeric" maxlength="6" placeholder="••••" autofocus />
        <button id="pin-submit" class="btn btn-primary" style="width:100%;">เข้าสู่ระบบ</button>
        <p style="margin:14px 0 0;font-size:12px;color:var(--muted);">
          รหัสเริ่มต้น — ครูผู้จัดทำ: <b>1234</b> | ผู้อำนวยการ: <b>0000</b>
        </p>
      </div>
    </div>`;
}

function renderCalendarSection() {
  const monthIndex = THAI_MONTHS.indexOf(state.month);
  const gregorianYear = state.year - 543;
  const firstDow = new Date(gregorianYear, monthIndex, 1).getDay();
  const daysInMonth = new Date(gregorianYear, monthIndex + 1, 0).getDate();
  const dows = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

  const periodDocs = state.documents.filter((d) => Number(d.period || 1) === Number(state.period));
  const pct = Math.min(100, Math.round((periodDocs.length / PERIOD_TARGET_DAYS) * 100));
  const isReady10 = periodDocs.length >= PERIOD_TARGET_DAYS;

  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push(`<div class="cal-cell empty"></div>`);
  for (let d = 1; d <= daysInMonth; d++) {
    const dow = (firstDow + d - 1) % 7;
    const isWeekend = dow === 0 || dow === 6;
    const doc = findDocByDate(d, state.month, state.year);
    const isSelected = d === state.day;
    cells.push(`
      <button class="cal-cell ${isWeekend ? 'weekend' : ''} ${doc ? 'saved' : ''} ${isSelected ? 'selected' : ''}" data-cal-day="${d}">
        <div class="cal-day-num">
          <span>${d}</span>
          ${doc ? `<span class="cal-doc-tag">✓ บค.${esc(String(doc.doc_code).split('/')[0])}</span>` : ''}
        </div>
        ${doc ? `<div class="cal-menu-mini">${esc(doc.menu.replace(/\|/g, ' • '))}</div>` : ''}
      </button>`);
  }

  return `
    <!-- 10-Day Period Progress & One-Click Print All-in-One -->
    <div class="period-banner ${isReady10 ? 'ready' : ''}">
      <div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <b style="font-size:15px;">📅 งวดที่ ${state.period}</b>
          <span class="badge ${isReady10 ? 'badge-success' : 'badge-primary'}">
            บันทึกหลักฐานแล้ว ${periodDocs.length} / ${PERIOD_TARGET_DAYS} วัน ${isReady10 ? '— ครบพร้อมพิมพ์!' : ''}
          </span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <button id="btn-period-print" class="btn ${isReady10 ? 'btn-success' : 'btn-outline'} btn-sm" ${!periodDocs.length ? 'disabled' : ''}>
          🖨️ พิมพ์ทั้งงวด (${periodDocs.length} วัน) ในไฟล์เดียว
        </button>
        <button id="btn-period-pdf" class="btn btn-primary btn-sm" ${!periodDocs.length || state.busy ? 'disabled' : ''}>
          📥 โหลด PDF รวมเล่ม
        </button>
        <button id="btn-period-zip" class="btn btn-outline btn-sm" ${!periodDocs.length || state.busy ? 'disabled' : ''}>
          📦 โหลด Word (.ZIP)
        </button>
      </div>
    </div>

    <!-- Front Calendar Card -->
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">ปฏิทินจัดทำเอกสารอาหารกลางวัน — ${esc(state.month)} พ.ศ. ${state.year}</h2>
          <p class="card-sub">คลิกเลือกวันที่ในปฏิทินเพื่อสร้างเอกสารหรือดูหลักฐานย้อนหลัง (วันสีเขียว = บันทึกแล้ว)</p>
        </div>
        <div class="cal-controls">
          <button id="cal-prev" class="btn btn-outline btn-sm">◀ เดือนก่อน</button>
          <select id="cal-month-select" style="padding:6px 10px;border-radius:999px;border:1px solid var(--border);background:#fff;font-size:13px;">
            ${THAI_MONTHS.map((m) => `<option value="${m}" ${m === state.month ? 'selected' : ''}>${m}</option>`).join('')}
          </select>
          <input id="cal-year-input" type="number" value="${state.year}" style="width:76px;padding:6px 10px;border-radius:999px;border:1px solid var(--border);text-align:center;font-size:13px;" />
          <button id="cal-next" class="btn btn-outline btn-sm">เดือนถัดไป ▶</button>
        </div>
      </div>
      <div class="cal-grid">
        ${dows.map((d) => `<div class="cal-dow">${d}</div>`).join('')}
        ${cells.join('')}
      </div>
    </div>`;
}

function renderMainWorkspace() {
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
    ${renderCalendarSection()}

    <div class="work-grid">
      <!-- Left: Full Menu Selection with Real Food Photos -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">เลือกเมนูอาหารสำหรับวันที่ ${state.day} ${esc(state.month)} ${state.year}</h2>
            <p class="card-sub">แสดงชื่อเมนูเต็มทุกรายการ พร้อมภาพประกอบจริงและคำนวณงบตามจำนวนเด็ก (${state.students} คน)</p>
          </div>
          <span class="badge badge-primary">งบต่อวัน ฿${formatMoney(target, false)}</span>
        </div>

        <div class="toolbar-row">
          <div class="search-box">
            <span>🔍</span>
            <input id="search-input" placeholder="ค้นหาชื่อเมนูหรือวัตถุดิบ..." value="${esc(state.search)}" />
          </div>
        </div>

        <div class="cat-bar">
          ${categories.map((c) => `<button class="cat-pill ${state.category === c ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
        </div>

        <div class="menu-grid">
          ${filtered
            .map((m) => {
              const parts = m.name.split('|').map((s) => s.trim()).filter(Boolean);
              const selected = state.selectedMenuId === m.id;
              return `
              <div class="menu-card ${selected ? 'selected' : ''}" data-menu-id="${esc(m.id)}">
                <div class="menu-photo-wrap">
                  <img class="menu-photo" src="${esc(m.photo)}" alt="${esc(parts[0])}" loading="lazy" onerror="this.style.display='none'" />
                  <span class="menu-photo-badge">${m.emoji || '🍛'} ${esc(m.category)}</span>
                  <span class="menu-photo-price">฿${formatMoney(target, false)}</span>
                </div>
                <div class="menu-body">
                  <ul class="menu-full-list">
                    ${parts.map((p) => `<li>${esc(p)}</li>`).join('')}
                  </ul>
                  <div class="menu-meta">
                    <span>วัตถุดิบ ${m.items.length} รายการ</span>
                    <span style="color:var(--primary);font-weight:600;">${selected ? '✓ เลือกอยู่' : '+ เลือกเมนูนี้'}</span>
                  </div>
                </div>
              </div>`;
            })
            .join('')}
        </div>
      </div>

      <!-- Right: Selected Day Document Panel (1-Click Save = Word + PDF) -->
      <aside class="card doc-panel">
        <div class="card-header" style="margin-bottom:4px;">
          <div>
            <h3 class="card-title">เอกสารวันที่ ${state.day} ${esc(state.month)} ${state.year}</h3>
            <p class="card-sub">${existingDoc ? '✓ มีหลักฐานบันทึกไว้แล้ว (กดบันทึกซ้ำเพื่ออัปเดต)' : 'เอกสารใหม่ — รันเลข บค. อัตโนมัติ'}</p>
          </div>
          <span class="badge ${existingDoc ? 'badge-success' : 'badge-accent'}">บค.${esc(state.docCode)}</span>
        </div>

        <div class="student-box">
          <span style="font-size:13px;font-weight:600;">👧 นักเรียน ${state.students} คน</span>
          <input id="student-range" type="range" min="50" max="75" value="${state.students}" />
          <span style="font-size:12px;color:var(--primary);font-weight:700;">฿${formatMoney(target, false)}</span>
        </div>

        <div class="meta-grid">
          <div class="field"><label>เลข บค.</label><input id="f-doc-code" value="${esc(state.docCode)}" /></div>
          <div class="field"><label>งวดที่ (10 วัน)</label><input id="f-period" type="number" min="1" value="${state.period}" /></div>
          <div class="field"><label>ค่าหัว (บ./คน)</label><input id="f-rate" type="number" step="0.5" value="${state.budgetPerStudent}" /></div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;font-size:13px;font-weight:600;">
          <span>รายการวัตถุดิบ (${state.items.length} อย่าง)</span>
          <div>
            <button class="text-btn" id="btn-auto-balance">⚖️ ปิดยอด 0.00 บ.</button>
            <button class="text-btn danger" id="btn-clear-items">ล้าง</button>
          </div>
        </div>

        ${
          state.relaxedWarning
            ? `<div class="badge badge-accent" style="font-size:11px;">⚠️ ปรับราคาเกินช่วงตลาดกลางเล็กน้อยเพื่อให้ยอดลง 0.00 บาทเป๊ะ</div>`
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
                      <div>
                        <div class="item-name">${esc(it.name)}</div>
                        <div class="item-sub">
                          <span>ราคา:</span>
                          <input class="item-price-input" data-price-idx="${idx}" type="number" step="0.5" value="${it.price}" />
                          <span>= <b>${formatMoney(amt)}</b> บ.</span>
                        </div>
                      </div>
                      <div class="qty-ctrl">
                        <button class="qty-btn" data-qty-dec="${idx}">−</button>
                        <span class="qty-val">${esc(trimNumber(it.qty))} ${esc(it.unit)}</span>
                        <button class="qty-btn plus" data-qty-inc="${idx}">+</button>
                      </div>
                    </div>`;
                  })
                  .join('')
              : `<div style="text-align:center;color:var(--muted);padding:28px 12px;font-size:13px;">เลือกเมนูอาหารด้านซ้าย<br/>ระบบจะปรับวัตถุดิบให้พอดีงบ 0.00 บาทอัตโนมัติ</div>`
          }
        </div>

        <div class="summary-box">
          <div class="sum-line"><span>งบต่อวัน (${state.students} × ${state.budgetPerStudent})</span><span>${formatMoney(target)} บ.</span></div>
          <div class="sum-line"><span>เฉลี่ยต่อคน</span><span>${formatMoney(avg)} บ.</span></div>
          <div class="sum-line">
            <span>สถานะงบ (ห้ามเหลือ)</span>
            <span class="badge ${diff === 0 ? 'badge-success' : 'badge-danger'}">
              ${diff === 0 ? '✓ พอดีงบเป๊ะ 0.00 บ.' : diff > 0 ? `เหลืองบ ${formatMoney(diff)} บ.` : `เกินงบ ${formatMoney(Math.abs(diff))} บ.`}
            </span>
          </div>
          <div class="sum-total"><span>ยอดรวมทั้งสิ้น</span><span>฿${formatMoney(total)}</span></div>
          <div style="font-size:11.5px;color:var(--muted);text-align:right;">(${thaiBahtText(total)})</div>
        </div>

        <button id="btn-save-both" class="btn btn-primary" style="width:100%;padding:13px;" ${state.busy ? 'disabled' : ''}>
          ${state.busy ? '⏳ กำลังสร้างไฟล์ Word + PDF...' : '💾 บันทึกหลักฐาน & ออก 2 ไฟล์ (Word + PDF)'}
        </button>
      </aside>
    </div>`;
}

function renderHistoryView() {
  const groups = new Map();
  for (const d of state.documents) {
    const p = Number(d.period || 1);
    if (!groups.has(p)) groups.set(p, []);
    groups.get(p).push(d);
  }
  const periods = Array.from(groups.keys()).sort((a, b) => b - a);
  const isDirector = state.role === 'director';

  return `
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">คลังหลักฐานเอกสารรายงวด ${isDirector ? '(มุมมองผู้อำนวยการ)' : ''}</h2>
          <p class="card-sub">ครบ 10 วันสามารถกดพิมพ์ทั้งหมดในไฟล์เดียว หรือเปิดตรวจไฟล์จาก Google Drive ได้ทันที</p>
        </div>
        <span class="badge ${store.mode === 'firestore' ? 'badge-success' : 'badge-primary'}">
          ${store.mode === 'firestore' ? '☁️ ซิงก์ออนไลน์ (Firebase)' : '💾 โหมดบนเครื่อง (Local)'}
        </span>
      </div>

      ${
        periods.length === 0
          ? `<p style="color:var(--muted);text-align:center;padding:30px;">ยังไม่มีประวัติเอกสารที่บันทึก</p>`
          : periods
              .map((p) => {
                const recs = groups.get(p);
                const sum = round2(recs.reduce((s, r) => s + parseNum(r.total), 0));
                return `
                <div style="margin-bottom:18px;border:1px solid var(--border);border-radius:14px;padding:14px;">
                  <div class="card-header" style="margin-bottom:10px;">
                    <div>
                      <b>งวดที่ ${p}</b> • ${recs.length} / ${PERIOD_TARGET_DAYS} วัน • รวม <b>฿${formatMoney(sum)}</b>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                      <button class="btn btn-success btn-sm" data-hist-period-print="${p}">🖨️ พิมพ์ทั้งงวดในไฟล์เดียว</button>
                      <button class="btn btn-primary btn-sm" data-hist-period-pdf="${p}">📥 PDF รวมเล่ม</button>
                      <button class="btn btn-outline btn-sm" data-hist-period-zip="${p}">📦 Word ZIP</button>
                    </div>
                  </div>
                  <table class="data-table">
                    <thead>
                      <tr><th>วันที่</th><th>เลข บค.</th><th>ชื่อเมนูอาหาร (เต็ม)</th><th>นักเรียน</th><th>ยอดเงิน</th><th>สถานะ ผอ.</th><th>ไฟล์ / จัดการ</th></tr>
                    </thead>
                    <tbody>
                      ${recs
                        .map(
                          (r) => `
                        <tr>
                          <td style="white-space:nowrap;">${r.day} ${esc(r.month)} ${r.year}</td>
                          <td style="white-space:nowrap;"><b>บค.${esc(r.doc_code)}</b></td>
                          <td>${esc(r.menu).replace(/\|/g, '<br/>')}</td>
                          <td style="white-space:nowrap;">${r.students} คน</td>
                          <td style="white-space:nowrap;"><b>${formatMoney(r.total)}</b></td>
                          <td>
                            ${
                              r.director_checked
                                ? `<span class="badge badge-success">✓ ผอ. ตรวจแล้ว</span>`
                                : `<span class="badge badge-accent">รอตรวจ</span>`
                            }
                          </td>
                          <td style="display:flex;gap:6px;flex-wrap:wrap;">
                            ${r.drive_pdf_url ? `<a class="btn btn-outline btn-sm" href="${esc(r.drive_pdf_url)}" target="_blank">Drive PDF</a>` : ''}
                            ${r.drive_docx_url ? `<a class="btn btn-outline btn-sm" href="${esc(r.drive_docx_url)}" target="_blank">Drive Word</a>` : ''}
                            <button class="btn btn-outline btn-sm" data-redownload-pdf="${esc(r.id)}">PDF</button>
                            <button class="btn btn-outline btn-sm" data-redownload-docx="${esc(r.id)}">Word</button>
                            ${
                              isDirector
                                ? `<button class="btn btn-success btn-sm" data-toggle-check="${esc(r.id)}">${r.director_checked ? 'ยกเลิกตรวจ' : '✓ ตรวจแล้ว'}</button>`
                                : `<button class="btn btn-danger btn-sm" data-delete-doc="${esc(r.id)}">ลบ</button>`
                            }
                          </td>
                        </tr>`
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>`;
              })
              .join('')
      }
    </div>`;
}

function renderLibraryView() {
  const entries = Object.entries(state.marketPrices);
  return `
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">ราคากลางตลาดประเทศไทย (${entries.length} วัตถุดิบ)</h2>
          <p class="card-sub">ใช้อ้างอิงช่วงราคาเมื่อปรับจำนวนนักเรียน 50–75 คนให้ยอดลงตัว 0.00 บาท</p>
        </div>
        <button id="btn-save-prices" class="btn btn-primary btn-sm">💾 บันทึกราคากลาง</button>
      </div>
      <div style="max-height:540px;overflow-y:auto;">
        <table class="data-table">
          <thead><tr><th>วัตถุดิบ</th><th>หน่วย</th><th>ประเภท</th><th>ต่ำสุด</th><th>ราคากลาง</th><th>สูงสุด</th></tr></thead>
          <tbody>
            ${entries
              .map(
                ([name, p]) => `
              <tr>
                <td>${esc(name)}</td>
                <td>${esc(p.unit)}</td>
                <td><span class="badge badge-primary">${p.scaleType === 'weight' ? 'ชั่งน้ำหนัก' : p.scaleType === 'fixed' ? 'ขวด/ห่อ' : 'นับชิ้น'}</span></td>
                <td><input class="item-price-input" data-mp-min="${esc(name)}" type="number" step="0.5" value="${p.min}" /></td>
                <td><input class="item-price-input" data-mp-def="${esc(name)}" type="number" step="0.5" value="${p.default}" /></td>
                <td><input class="item-price-input" data-mp-max="${esc(name)}" type="number" step="0.5" value="${p.max}" /></td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>`;
}

function renderSettingsView() {
  const c = state.config || {};
  return `
    <div class="card">
      <div class="card-header">
        <h2 class="card-title">ตั้งค่าโรงเรียน รายชื่อเจ้าหน้าที่ และ Google Drive</h2>
        <button id="btn-save-settings" class="btn btn-primary">💾 บันทึกการตั้งค่า</button>
      </div>
      <div class="form-grid">
        <div class="field"><label>ชื่อโรงเรียน</label><input id="s-school" value="${esc(c.school_name)}" /></div>
        <div class="field"><label>เขตพื้นที่การศึกษา</label><input id="s-area" value="${esc(c.area_name)}" /></div>
        <div class="field"><label>ผู้จัดทำรายการ/ผู้จ่ายเงิน (ครู)</label><input id="s-creator" value="${esc(c.creator_name)}" /></div>
        <div class="field"><label>เจ้าหน้าที่พัสดุ</label><input id="s-officer" value="${esc(c.officer_name)}" /></div>
        <div class="field"><label>หัวหน้าเจ้าหน้าที่</label><input id="s-head-officer" value="${esc(c.head_officer_name)}" /></div>
        <div class="field"><label>เจ้าหน้าที่การเงิน</label><input id="s-finance" value="${esc(c.finance_officer_name)}" /></div>
        <div class="field"><label>ผู้อำนวยการโรงเรียน</label><input id="s-director" value="${esc(c.director_name)}" /></div>
        <div class="field"><label>ประธานกรรมการตรวจรับพัสดุ</label><input id="s-inspector" value="${esc(c.inspector_chairman)}" /></div>
        <div class="field"><label>จำนวนนักเรียนเริ่มต้น (50–75)</label><input id="s-students" type="number" min="50" max="75" value="${c.default_students || 62}" /></div>
        <div class="field"><label>ค่าหัวต่อคน (บาท)</label><input id="s-budget" type="number" step="0.5" value="${c.default_budget_per_student || 27}" /></div>
        <div class="field"><label>เปลี่ยน PIN ครู (เว้นว่างถ้าไม่เปลี่ยน)</label><input id="s-pin-teacher" type="password" maxlength="6" placeholder="4-6 หลัก" /></div>
        <div class="field"><label>เปลี่ยน PIN ผอ. (เว้นว่างถ้าไม่เปลี่ยน)</label><input id="s-pin-director" type="password" maxlength="6" placeholder="4-6 หลัก" /></div>
      </div>
      <div class="field" style="margin-top:14px;">
        <label>Google Apps Script Web App URL (เก็บไฟล์ Word + PDF ลง Google Drive อัตโนมัติ)</label>
        <input id="s-gas-url" value="${esc(c.gas_url || '')}" placeholder="https://script.google.com/macros/s/.../exec" />
      </div>
    </div>`;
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

  root.innerHTML = `
    <div class="app-shell">
      <header class="hero-header">
        <canvas id="shader-bg" class="shader-canvas"></canvas>
        <div class="topbar">
          <div class="brand-wrap">
            <div class="brand-icon">🍱</div>
            <div>
              <div class="brand-title">${esc(state.config?.school_name || 'โรงเรียนบ้านป่าไผ่')} — ระบบเอกสารอาหารกลางวัน</div>
              <div class="brand-sub">${isDirector ? `ผู้อำนวยการ: ${esc(state.config?.director_name)}` : `ผู้จัดทำ: ${esc(state.config?.creator_name)}`}</div>
            </div>
          </div>

          <nav class="nav-tabs">
            ${!isDirector ? `<button class="nav-tab ${currentView === 'calendar' ? 'active' : ''}" data-nav="calendar">📅 ปฏิทิน & ทำเอกสาร</button>` : ''}
            <button class="nav-tab ${currentView === 'history' ? 'active' : ''}" data-nav="history">📁 หลักฐานรายงวด (${state.documents.length})</button>
            ${!isDirector ? `<button class="nav-tab ${currentView === 'library' ? 'active' : ''}" data-nav="library">🏷️ ราคากลาง</button>` : ''}
            ${!isDirector ? `<button class="nav-tab ${currentView === 'settings' ? 'active' : ''}" data-nav="settings">⚙️ ตั้งค่า</button>` : ''}
          </nav>

          <button id="btn-logout" class="btn btn-outline btn-sm">ออกจากระบบ</button>
        </div>
      </header>

      <main class="page-container">
        ${
          currentView === 'calendar'
            ? renderMainWorkspace()
            : currentView === 'library'
              ? renderLibraryView()
              : currentView === 'settings'
                ? renderSettingsView()
                : renderHistoryView()
        }
      </main>
    </div>`;

  const canvas = document.getElementById('shader-bg');
  if (canvas) {
    if (shaderInstance?.destroy) shaderInstance.destroy();
    mountLightShader(canvas).then((inst) => (shaderInstance = inst));
  }

  bindAppEvents();
}

function bindPinEvents() {
  const input = document.getElementById('pin-input');
  const submit = async () => {
    const role = await store.verifyPin(input.value);
    if (!role) {
      toast('รหัส PIN ไม่ถูกต้อง');
      input.value = '';
      input.focus();
      return;
    }
    state.role = role;
    state.view = role === 'director' ? 'history' : 'calendar';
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

  document.getElementById('btn-logout')?.addEventListener('click', () => {
    state.role = null;
    sessionStorage.removeItem('banpapai_role');
    render();
  });

  // Calendar controls
  document.querySelectorAll('[data-cal-day]').forEach((btn) =>
    btn.addEventListener('click', () => selectCalendarDate(Number(btn.dataset.calDay)))
  );
  document.getElementById('cal-month-select')?.addEventListener('change', (e) => {
    selectCalendarDate(1, e.target.value, state.year);
  });
  document.getElementById('cal-year-input')?.addEventListener('change', (e) => {
    selectCalendarDate(1, state.month, Number(e.target.value) || 2570);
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

  // Period 10-day bar actions
  document.getElementById('btn-period-print')?.addEventListener('click', () => handlePeriodAction(state.period, 'print'));
  document.getElementById('btn-period-pdf')?.addEventListener('click', () => handlePeriodAction(state.period, 'pdf'));
  document.getElementById('btn-period-zip')?.addEventListener('click', () => handlePeriodAction(state.period, 'zip'));

  // Search, categories, menus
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

  // Document form controls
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
      state.items[idx].price = Math.max(0.5, round2(parseNum(inp.value)));
      render();
    })
  );

  document.getElementById('btn-auto-balance')?.addEventListener('click', () => {
    if (!state.items.length) return;
    const res = rebalanceCurrentItems(state.items, state.students * state.budgetPerStudent, state.marketPrices);
    state.items = res.items;
    state.relaxedWarning = res.relaxedPriceWarning;
    toast('ปิดยอดให้พอดีงบ 0.00 บาทเรียบร้อยแล้ว');
    render();
  });

  document.getElementById('btn-clear-items')?.addEventListener('click', () => {
    state.selectedMenuId = null;
    state.menuName = '';
    state.items = [];
    render();
  });

  // 1-Click Save = Word + PDF
  document.getElementById('btn-save-both')?.addEventListener('click', handleSaveBothFiles);

  // History actions
  document.querySelectorAll('[data-hist-period-print]').forEach((b) =>
    b.addEventListener('click', () => handlePeriodAction(Number(b.dataset.histPeriodPrint), 'print'))
  );
  document.querySelectorAll('[data-hist-period-pdf]').forEach((b) =>
    b.addEventListener('click', () => handlePeriodAction(Number(b.dataset.histPeriodPdf), 'pdf'))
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
      toast(rec.director_checked ? 'ยกเลิกสถานะตรวจแล้ว' : 'บันทึก "ผอ. ตรวจแล้ว" เรียบร้อย');
      render();
    })
  );
  document.querySelectorAll('[data-delete-doc]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (!confirm('ต้องการลบหลักฐานเอกสารวันนี้หรือไม่?')) return;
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
  document.querySelectorAll('[data-redownload-pdf]').forEach((b) =>
    b.addEventListener('click', async () => {
      const rec = state.documents.find((d) => d.id === b.dataset.redownloadPdf);
      if (!rec) return;
      const blob = await generatePdfBlob(renderDailyPrintHtml(rec, state.config));
      downloadBlob(blob, buildOutputFilename(rec.day, rec.month, rec.year, rec.doc_code, 'pdf'));
    })
  );

  // Market Prices save
  document.getElementById('btn-save-prices')?.addEventListener('click', async () => {
    const updated = { ...state.marketPrices };
    document.querySelectorAll('[data-mp-min]').forEach((el) => (updated[el.dataset.mpMin] = { ...updated[el.dataset.mpMin], min: parseNum(el.value) }));
    document.querySelectorAll('[data-mp-def]').forEach((el) => (updated[el.dataset.mpDef] = { ...updated[el.dataset.mpDef], default: parseNum(el.value) }));
    document.querySelectorAll('[data-mp-max]').forEach((el) => (updated[el.dataset.mpMax] = { ...updated[el.dataset.mpMax], max: parseNum(el.value) }));
    state.marketPrices = await store.saveMarketPrices(updated);
    toast('บันทึกราคากลางตลาดไทยแล้ว');
  });

  // Settings save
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
      default_students: Math.min(75, Math.max(50, Number(document.getElementById('s-students').value) || 62)),
      default_budget_per_student: parseNum(document.getElementById('s-budget').value) || 27,
      gas_url: document.getElementById('s-gas-url').value.trim(),
    };
    const newTPin = document.getElementById('s-pin-teacher').value.trim();
    const newDPin = document.getElementById('s-pin-director').value.trim();
    if (newTPin.length >= 4) patch.teacher_pin_hash = await hashPin(newTPin);
    if (newDPin.length >= 4) patch.director_pin_hash = await hashPin(newDPin);

    state.config = await store.saveConfig(patch);
    state.students = state.config.default_students;
    state.budgetPerStudent = state.config.default_budget_per_student;
    toast('บันทึกการตั้งค่าเรียบร้อยแล้ว');
    render();
  });
}

async function init() {
  state.config = await store.getConfig();
  state.menus = await store.getMenus();
  state.marketPrices = await store.getMarketPrices();
  state.documents = await store.getDocuments();
  state.students = state.config.default_students || 62;
  state.budgetPerStudent = state.config.default_budget_per_student || 27;
  state.year = state.config.default_year || 2570;
  state.docCode = nextDocCode(state.documents, state.year);
  if (state.menus.length) {
    const first = state.menus[0];
    state.selectedMenuId = first.id;
    state.menuName = first.name;
    const res = scaleAndBalanceMenu(first.items, state.students, state.budgetPerStudent, state.marketPrices);
    state.items = res.items;
  }
  render();
}

init();
