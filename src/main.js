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
} from './lib/money.js';
import { scaleAndBalanceMenu, rebalanceCurrentItems } from './lib/autoBalance.js';
import { generateDocxBytes, buildPeriodZipBytes } from './lib/docxEngine.js';
import { renderDailyPrintHtml, renderPeriodPrintHtml, generatePdfBlob } from './lib/pdfEngine.js';
import { uploadToDrive } from './lib/driveBridge.js';
import { getScaleType } from './data/marketPrices.js';

const store = createStore(FIREBASE_CONFIG);

const state = {
  role: sessionStorage.getItem('banpapai_role') || null, // 'teacher' | 'director'
  view: 'pos', // 'pos' | 'library' | 'history' | 'settings'
  panelTab: 'daily', // 'daily' | 'period'
  config: null,
  menus: [],
  marketPrices: {},
  documents: [],
  search: '',
  category: 'ทั้งหมด',
  // Active document form
  day: 15,
  month: 'พฤษภาคม',
  year: 2569,
  period: 1,
  docCode: '101/2569',
  students: 62,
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
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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

async function handleExportDaily(format) {
  if (!state.items.length) {
    toast('กรุณาเลือกเมนูอาหารก่อนออกเอกสาร');
    return;
  }
  const target = round2(state.students * state.budgetPerStudent);
  const total = calcItemsTotal(state.items);
  if (Math.abs(target - total) >= 0.01) {
    const ok = confirm(`ยอดวัตถุดิบ (${formatMoney(total)} บ.) ไม่เท่ากับงบต่อวัน (${formatMoney(target)} บ.)\nกด OK เพื่อปรับปิดยอดให้เหลือ 0.00 บาทอัตโนมัติก่อนออกไฟล์`);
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

    let filename;
    let bytes;
    let mimeType;
    let blob;

    if (format === 'docx') {
      const tpl = await loadTemplateBytes();
      bytes = await generateDocxBytes(tpl, payload, state.config);
      mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      filename = buildOutputFilename(payload.day, payload.month, payload.year, payload.doc_code, 'docx');
      blob = new Blob([bytes], { type: mimeType });
    } else {
      const html = renderDailyPrintHtml(payload, state.config);
      blob = await generatePdfBlob(html);
      bytes = new Uint8Array(await blob.arrayBuffer());
      mimeType = 'application/pdf';
      filename = buildOutputFilename(payload.day, payload.month, payload.year, payload.doc_code, 'pdf');
    }

    downloadBlob(blob, filename);

    // Upload to Google Drive if configured
    let driveUrl = '';
    if (state.config?.gas_url) {
      toast('กำลังอัปโหลดไฟล์ไปยัง Google Drive...');
      const up = await uploadToDrive(state.config.gas_url, {
        filename,
        mimeType,
        bytes,
        year: payload.year,
        period: payload.period,
      });
      if (up.ok) {
        driveUrl = up.fileUrl;
        toast('บันทึกไฟล์ลง Google Drive เรียบร้อยแล้ว');
      } else {
        toast(`ดาวน์โหลดแล้ว แต่ส่ง Drive ไม่สำเร็จ: ${up.error}`);
      }
    } else {
      toast(`ดาวน์โหลดไฟล์ ${filename} เรียบร้อยแล้ว`);
    }

    const existing = state.documents.find(
      (d) => d.day === payload.day && d.month === payload.month && d.year === payload.year
    );
    await store.saveDocument({
      ...existing,
      ...payload,
      drive_docx_url: format === 'docx' ? driveUrl || existing?.drive_docx_url || '' : existing?.drive_docx_url || '',
      drive_pdf_url: format === 'pdf' ? driveUrl || existing?.drive_pdf_url || '' : existing?.drive_pdf_url || '',
    });
    state.documents = await store.getDocuments();
  } catch (err) {
    console.error(err);
    toast(`เกิดข้อผิดพลาด: ${err.message}`);
  } finally {
    state.busy = false;
    render();
  }
}

async function handleExportPeriod(periodNum, format) {
  const recs = state.documents.filter((d) => Number(d.period || 1) === Number(periodNum));
  if (!recs.length) {
    toast(`ยังไม่มีเอกสารในงวดที่ ${periodNum}`);
    return;
  }
  state.busy = true;
  render();
  try {
    const year = recs[0].year || state.year;
    let filename;
    let blob;
    let bytes;
    let mimeType;

    if (format === 'zip') {
      const tpl = await loadTemplateBytes();
      bytes = await buildPeriodZipBytes(tpl, recs, state.config);
      mimeType = 'application/zip';
      filename = `อาหารกลางวัน_งวดที่${periodNum}_พศ${year}.zip`;
      blob = new Blob([bytes], { type: mimeType });
    } else {
      const html = renderPeriodPrintHtml(periodNum, recs, state.config);
      blob = await generatePdfBlob(html);
      bytes = new Uint8Array(await blob.arrayBuffer());
      mimeType = 'application/pdf';
      filename = `สรุปอาหารกลางวัน_งวดที่${periodNum}_พศ${year}.pdf`;
    }

    downloadBlob(blob, filename);

    if (state.config?.gas_url) {
      const up = await uploadToDrive(state.config.gas_url, {
        filename,
        mimeType,
        bytes,
        year,
        period: periodNum,
      });
      if (up.ok) toast(`อัปโหลดไฟล์รายงวดเข้า Google Drive แล้ว`);
    } else {
      toast(`ดาวน์โหลด ${filename} เรียบร้อยแล้ว`);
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
        <div class="brand-dots" style="margin:0 auto 14px;">🍱</div>
        <h2 style="margin:0 0 6px;">${esc(state.config?.school_name || 'โรงเรียนบ้านป่าไผ่')}</h2>
        <p style="margin:0;color:var(--muted);font-size:13px;">ระบบจัดทำเอกสารอาหารกลางวันออนไลน์</p>
        <input id="pin-input" class="pin-input" type="password" inputmode="numeric" maxlength="6" placeholder="••••" autofocus />
        <button id="pin-submit" class="btn btn-primary" style="width:100%;">เข้าสู่ระบบ</button>
        <p style="margin:14px 0 0;font-size:12px;color:var(--muted);">
          รหัสเริ่มต้น — ครูผู้จัดทำ: <b>1234</b> | ผู้อำนวยการ: <b>0000</b><br/>
          (เปลี่ยนรหัส PIN ได้ในหน้าตั้งค่า)
        </p>
      </div>
    </div>`;
}

function renderPosView() {
  const categories = ['ทั้งหมด', 'ข้าว/ผัด', 'ก๋วยเตี๋ยว/เส้น', 'แกง/ต้ม', 'ยำ/ส้มตำ/อีสาน'];
  const q = state.search.trim().toLowerCase();
  const filtered = state.menus.filter((m) => {
    const catOk = state.category === 'ทั้งหมด' || m.category === state.category;
    const textOk =
      !q ||
      m.name.toLowerCase().includes(q) ||
      m.items.some((it) => it.name.toLowerCase().includes(q));
    return catOk && textOk;
  });

  const target = round2(state.students * state.budgetPerStudent);
  const total = calcItemsTotal(state.items);
  const diff = round2(target - total);
  const avg = state.students > 0 ? round2(total / state.students) : 0;

  const periodDocs = state.documents.filter((d) => Number(d.period || 1) === Number(state.period));
  const periodSum = round2(periodDocs.reduce((s, d) => s + parseNum(d.total), 0));

  return `
    <div class="pos-grid">
      <div class="pos-left">
        <div class="cat-bar">
          ${categories
            .map(
              (c) => `<button class="cat-pill ${state.category === c ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`
            )
            .join('')}
        </div>

        <div class="menu-grid">
          ${filtered
            .map((m) => {
              const parts = m.name.split('|').map((s) => s.trim());
              const mainTitle = parts[0] || m.name;
              const subDesc = parts.slice(1).join(' • ') || `${m.items.length} รายการวัตถุดิบ`;
              const selected = state.selectedMenuId === m.id;
              return `
              <div class="menu-card ${selected ? 'selected' : ''}" data-menu-id="${esc(m.id)}">
                <div class="menu-thumb">
                  <span class="menu-emoji">${m.emoji || '🍛'}</span>
                  <span class="menu-cat-tag">${esc(m.category || 'เมนูอาหาร')}</span>
                </div>
                <div class="menu-body">
                  <div class="menu-title">${esc(mainTitle)}</div>
                  <div class="menu-desc">${esc(subDesc)}</div>
                  <div class="menu-footer">
                    <div class="menu-price">฿${formatMoney(target, false)}<small>${m.items.length} อย่าง</small></div>
                    <button class="cart-btn" title="เลือกเมนูนี้">+</button>
                  </div>
                </div>
              </div>`;
            })
            .join('')}
        </div>
      </div>

      <aside class="pos-right">
        <div class="seg-tabs">
          <button class="seg-tab ${state.panelTab === 'daily' ? 'active' : ''}" data-panel-tab="daily">รายวัน</button>
          <button class="seg-tab ${state.panelTab === 'period' ? 'active' : ''}" data-panel-tab="period">รายงวด (${periodDocs.length} วัน)</button>
        </div>

        ${
          state.panelTab === 'daily'
            ? `
          <div class="doc-meta-grid">
            <div class="field"><label>วันที่</label><input id="f-day" type="number" min="1" max="31" value="${state.day}" /></div>
            <div class="field"><label>เดือน</label>
              <select id="f-month">${THAI_MONTHS.map((m) => `<option value="${m}" ${m === state.month ? 'selected' : ''}>${m}</option>`).join('')}</select>
            </div>
            <div class="field"><label>พ.ศ.</label><input id="f-year" type="number" value="${state.year}" /></div>
            <div class="field"><label>เลข บค.</label><input id="f-doc-code" value="${esc(state.docCode)}" /></div>
            <div class="field"><label>งวดที่</label><input id="f-period" type="number" min="1" value="${state.period}" /></div>
            <div class="field"><label>บาท/คน</label><input id="f-rate" type="number" step="0.5" value="${state.budgetPerStudent}" /></div>
          </div>

          <div class="items-header">
            <span>วัตถุดิบ (${state.items.length} รายการ)</span>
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
                            <span>ราคา/หน่วย:</span>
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
                : `<div style="text-align:center;color:var(--muted);padding:32px 12px;font-size:13px;">กดเลือกเมนูอาหารด้านซ้าย<br/>ระบบจะปรับปริมาณตามจำนวนเด็ก (${state.students} คน) ให้พอดีงบ 0.00 บาททันที</div>`
            }
          </div>

          <div class="summary-box">
            <div class="sum-line"><span>งบต่อวัน (${state.students} คน × ${state.budgetPerStudent} บ.)</span><span>${formatMoney(target)} บ.</span></div>
            <div class="sum-line"><span>เฉลี่ยต่อคน</span><span>${formatMoney(avg)} บ.</span></div>
            <div class="sum-line">
              <span>สถานะงบ (ห้ามเหลือ)</span>
              <span class="badge ${diff === 0 ? 'badge-success' : 'badge-danger'}">
                ${diff === 0 ? '✓ พอดีงบเป๊ะ 0.00 บ.' : diff > 0 ? `เหลืองบ ${formatMoney(diff)} บ.` : `เกินงบ ${formatMoney(Math.abs(diff))} บ.`}
              </span>
            </div>
            <div class="sum-total"><span>ยอดวัตถุดิบรวม</span><span>฿${formatMoney(total)}</span></div>
            <div style="font-size:11px;color:var(--muted);text-align:right;">(${thaiBahtText(total)})</div>
          </div>

          <div class="action-pair">
            <button id="btn-export-pdf" class="btn btn-secondary" ${state.busy ? 'disabled' : ''}>📄 ออก PDF</button>
            <button id="btn-export-docx" class="btn btn-primary" ${state.busy ? 'disabled' : ''}>📝 ออก Word</button>
          </div>`
            : `
          <div class="field"><label>เลือกงวดที่ต้องการออกเล่มรวม</label>
            <input id="f-period" type="number" min="1" value="${state.period}" />
          </div>
          <div class="items-scroll">
            ${
              periodDocs.length
                ? periodDocs
                    .map(
                      (d) => `
                  <div class="item-row">
                    <div>
                      <div class="item-name">${d.day} ${esc(d.month)} ${d.year} (บค.${esc(d.doc_code)})</div>
                      <div class="item-sub">${esc(d.menu.split('|')[0])} • ${d.students} คน</div>
                    </div>
                    <div style="text-align:right;font-weight:600;">฿${formatMoney(d.total)}</div>
                  </div>`
                    )
                    .join('')
                : `<div style="text-align:center;color:var(--muted);padding:32px 12px;font-size:13px;">ยังไม่มีเอกสารในงวดที่ ${state.period}<br/>สร้างเอกสารรายวันก่อน แล้วระบบจะรวมงวดให้อัตโนมัติ</div>`
            }
          </div>
          <div class="summary-box">
            <div class="sum-line"><span>จำนวนวันในงวดที่ ${state.period}</span><span>${periodDocs.length} วัน</span></div>
            <div class="sum-total"><span>ยอดรวมทั้งงวด</span><span>฿${formatMoney(periodSum)}</span></div>
          </div>
          <div class="action-pair">
            <button id="btn-period-pdf" class="btn btn-secondary" ${state.busy ? 'disabled' : ''}>📚 PDF รวมเล่ม</button>
            <button id="btn-period-zip" class="btn btn-primary" ${state.busy ? 'disabled' : ''}>📦 Word (.ZIP)</button>
          </div>`
        }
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
    <div class="page-wrap">
      <div class="panel">
        <div class="panel-header">
          <div>
            <h2 style="margin:0;">ประวัติเอกสารรายงวด ${isDirector ? '(มุมมองผู้อำนวยการ)' : ''}</h2>
            <p style="margin:4px 0 0;color:var(--muted);font-size:13px;">เปิดดูไฟล์จาก Google Drive, ดาวน์โหลด Word/PDF รายวัน-รายงวด และบันทึกสถานะตรวจเอกสาร</p>
          </div>
          <span class="badge ${store.mode === 'firestore' ? 'badge-success' : 'badge-accent'}">
            ${store.mode === 'firestore' ? '☁️ ซิงก์ออนไลน์ (Firebase)' : '💾 โหมดทดสอบบนเครื่อง (Local)'}
          </span>
        </div>

        ${
          periods.length === 0
            ? `<p style="color:var(--muted);text-align:center;padding:30px;">ยังไม่มีประวัติเอกสารที่สร้าง</p>`
            : periods
                .map((p) => {
                  const recs = groups.get(p);
                  const sum = round2(recs.reduce((s, r) => s + parseNum(r.total), 0));
                  return `
                  <div style="margin-bottom:18px;border:1px solid var(--border);border-radius:14px;padding:14px;">
                    <div class="panel-header" style="margin-bottom:10px;">
                      <div>
                        <b>งวดที่ ${p}</b> • ${recs.length} วัน • รวม <b>฿${formatMoney(sum)}</b>
                      </div>
                      <div style="display:flex;gap:8px;">
                        <button class="btn btn-secondary btn-sm" data-hist-period-pdf="${p}">📚 PDF รวมเล่มงวด ${p}</button>
                        <button class="btn btn-primary btn-sm" data-hist-period-zip="${p}">📦 Word ZIP งวด ${p}</button>
                      </div>
                    </div>
                    <table class="data-table">
                      <thead>
                        <tr><th>วันที่</th><th>เลข บค.</th><th>เมนูอาหาร</th><th>นักเรียน</th><th>ยอดเงิน</th><th>สถานะ ผอ.</th><th>ไฟล์ / จัดการ</th></tr>
                      </thead>
                      <tbody>
                        ${recs
                          .map(
                            (r) => `
                          <tr>
                            <td>${r.day} ${esc(r.month)} ${r.year}</td>
                            <td>บค.${esc(r.doc_code)}</td>
                            <td>${esc(r.menu.split('|')[0])}</td>
                            <td>${r.students} คน</td>
                            <td><b>${formatMoney(r.total)}</b></td>
                            <td>
                              ${
                                r.director_checked
                                  ? `<span class="badge badge-success">✓ ผอ. ตรวจแล้ว</span>`
                                  : `<span class="badge badge-accent">รอตรวจ</span>`
                              }
                            </td>
                            <td style="display:flex;gap:6px;flex-wrap:wrap;">
                              ${r.drive_pdf_url ? `<a class="btn btn-secondary btn-sm" href="${esc(r.drive_pdf_url)}" target="_blank">Drive PDF</a>` : ''}
                              ${r.drive_docx_url ? `<a class="btn btn-secondary btn-sm" href="${esc(r.drive_docx_url)}" target="_blank">Drive Word</a>` : ''}
                              <button class="btn btn-secondary btn-sm" data-redownload-pdf="${esc(r.id)}">PDF</button>
                              <button class="btn btn-secondary btn-sm" data-redownload-docx="${esc(r.id)}">Word</button>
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
      </div>
    </div>`;
}

function renderLibraryView() {
  const priceEntries = Object.entries(state.marketPrices).slice(0, 60);
  return `
    <div class="page-wrap">
      <div class="panel">
        <div class="panel-header">
          <div>
            <h2 style="margin:0;">ตารางราคากลางตลาดประเทศไทย (${Object.keys(state.marketPrices).length} วัตถุดิบ)</h2>
            <p style="margin:4px 0 0;color:var(--muted);font-size:13px;">ระบบ Auto-Balance จะอ้างอิงช่วงราคา [ต่ำสุด–สูงสุด] จากตารางนี้เพื่อปิดยอด 0.00 บาทให้สมจริง</p>
          </div>
          <button id="btn-save-prices" class="btn btn-primary btn-sm">💾 บันทึกราคากลาง</button>
        </div>
        <div style="max-height:520px;overflow-y:auto;">
          <table class="data-table">
            <thead><tr><th>วัตถุดิบ</th><th>หน่วย</th><th>ประเภทปรับสัดส่วน</th><th>ราคาต่ำสุด</th><th>ราคากลาง</th><th>ราคาสูงสุด</th></tr></thead>
            <tbody>
              ${priceEntries
                .map(
                  ([name, p]) => `
                <tr>
                  <td>${esc(name)}</td>
                  <td>${esc(p.unit)}</td>
                  <td><span class="badge badge-accent">${p.scaleType === 'weight' ? 'ชั่งน้ำหนัก' : p.scaleType === 'fixed' ? 'คงที่ (ขวด/ห่อ)' : 'นับชิ้น'}</span></td>
                  <td><input class="item-price-input" data-mp-min="${esc(name)}" type="number" step="0.5" value="${p.min}" /></td>
                  <td><input class="item-price-input" data-mp-def="${esc(name)}" type="number" step="0.5" value="${p.default}" /></td>
                  <td><input class="item-price-input" data-mp-max="${esc(name)}" type="number" step="0.5" value="${p.max}" /></td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>`;
}

function renderSettingsView() {
  const c = state.config || {};
  return `
    <div class="page-wrap">
      <div class="panel">
        <div class="panel-header">
          <h2 style="margin:0;">ตั้งค่าโรงเรียน รายชื่อเจ้าหน้าที่ และ Google Drive</h2>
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
          <div class="field"><label>จำนวนนักเรียนเริ่มต้น (50-75)</label><input id="s-students" type="number" min="50" max="75" value="${c.default_students || 62}" /></div>
          <div class="field"><label>ค่าหัวต่อคน (บาท)</label><input id="s-budget" type="number" step="0.5" value="${c.default_budget_per_student || 27}" /></div>
          <div class="field"><label>เปลี่ยน PIN ครู (เว้นว่างถ้าไม่เปลี่ยน)</label><input id="s-pin-teacher" type="password" maxlength="6" placeholder="4-6 หลัก" /></div>
          <div class="field"><label>เปลี่ยน PIN ผอ. (เว้นว่างถ้าไม่เปลี่ยน)</label><input id="s-pin-director" type="password" maxlength="6" placeholder="4-6 หลัก" /></div>
        </div>
        <div class="field" style="margin-top:14px;">
          <label>Google Apps Script Web App URL (สำหรับเก็บไฟล์ Word/PDF ลง Google Drive อัตโนมัติ)</label>
          <input id="s-gas-url" value="${esc(c.gas_url || '')}" placeholder="https://script.google.com/macros/s/.../exec" />
        </div>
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
    <div class="shell">
      <nav class="sidebar">
        <div class="brand-dots" title="โรงเรียนบ้านป่าไผ่">🍱</div>
        ${
          !isDirector
            ? `
          <button class="nav-btn ${currentView === 'pos' ? 'active' : ''}" data-nav="pos" title="จัดทำเอกสาร (POS)">⊞</button>
          <button class="nav-btn ${currentView === 'library' ? 'active' : ''}" data-nav="library" title="ราคากลางตลาดไทย">🏷️</button>`
            : ''
        }
        <button class="nav-btn ${currentView === 'history' ? 'active' : ''}" data-nav="history" title="ประวัติรายงวด / ตรวจเอกสาร">📋</button>
        <div class="nav-spacer"></div>
        ${!isDirector ? `<button class="nav-btn ${currentView === 'settings' ? 'active' : ''}" data-nav="settings" title="ตั้งค่า">⚙️</button>` : ''}
        <button class="nav-btn" id="btn-logout" title="ออกจากระบบ">🚪</button>
      </nav>

      <div class="main-area">
        <header class="topbar">
          <div class="profile-chip">
            <div class="avatar">${isDirector ? 'ผอ' : 'ครู'}</div>
            <div>
              <div class="profile-name">${esc(state.config?.school_name || 'โรงเรียนบ้านป่าไผ่')}</div>
              <div class="profile-sub">${isDirector ? `ผู้อำนวยการ (${esc(state.config?.director_name)})` : `ครูผู้จัดทำ (${esc(state.config?.creator_name)})`}</div>
            </div>
          </div>

          ${
            currentView === 'pos'
              ? `
            <div class="search-wrap">
              <span>🔍</span>
              <input id="search-input" placeholder="ค้นหาเมนูอาหารหรือวัตถุดิบ..." value="${esc(state.search)}" />
            </div>
            <div class="student-pill">
              <span>👧 นักเรียน</span>
              <input id="student-range" type="range" min="50" max="75" value="${state.students}" />
              <b>${state.students} คน</b>
              <span class="badge badge-accent">฿${formatMoney(state.students * state.budgetPerStudent, false)}</span>
            </div>`
              : ''
          }
        </header>

        ${
          currentView === 'pos'
            ? renderPosView()
            : currentView === 'library'
              ? renderLibraryView()
              : currentView === 'settings'
                ? renderSettingsView()
                : renderHistoryView()
        }
      </div>
    </div>`;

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
    state.view = role === 'director' ? 'history' : 'pos';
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

  document.getElementById('search-input')?.addEventListener('input', (e) => {
    state.search = e.target.value;
    render();
    const inp = document.getElementById('search-input');
    inp?.focus();
    inp?.setSelectionRange(inp.value.length, inp.value.length);
  });

  document.getElementById('student-range')?.addEventListener('input', (e) => {
    onStudentsOrRateChange(Number(e.target.value), state.budgetPerStudent);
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

  document.querySelectorAll('[data-panel-tab]').forEach((tab) =>
    tab.addEventListener('click', () => {
      state.panelTab = tab.dataset.panelTab;
      render();
    })
  );

  document.getElementById('f-day')?.addEventListener('change', (e) => (state.day = Number(e.target.value) || 1));
  document.getElementById('f-month')?.addEventListener('change', (e) => (state.month = e.target.value));
  document.getElementById('f-year')?.addEventListener('change', (e) => (state.year = Number(e.target.value) || 2569));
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

  document.getElementById('btn-export-pdf')?.addEventListener('click', () => handleExportDaily('pdf'));
  document.getElementById('btn-export-docx')?.addEventListener('click', () => handleExportDaily('docx'));
  document.getElementById('btn-period-pdf')?.addEventListener('click', () => handleExportPeriod(state.period, 'pdf'));
  document.getElementById('btn-period-zip')?.addEventListener('click', () => handleExportPeriod(state.period, 'zip'));

  // History actions
  document.querySelectorAll('[data-hist-period-pdf]').forEach((b) =>
    b.addEventListener('click', () => handleExportPeriod(Number(b.dataset.histPeriodPdf), 'pdf'))
  );
  document.querySelectorAll('[data-hist-period-zip]').forEach((b) =>
    b.addEventListener('click', () => handleExportPeriod(Number(b.dataset.histPeriodZip), 'zip'))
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
      if (!confirm('ต้องการลบประวัติเอกสารวันนี้หรือไม่?')) return;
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
    document.querySelectorAll('[data-mp-min]').forEach((el) => {
      const k = el.dataset.mpMin;
      updated[k] = { ...updated[k], min: parseNum(el.value) };
    });
    document.querySelectorAll('[data-mp-def]').forEach((el) => {
      const k = el.dataset.mpDef;
      updated[k] = { ...updated[k], default: parseNum(el.value) };
    });
    document.querySelectorAll('[data-mp-max]').forEach((el) => {
      const k = el.dataset.mpMax;
      updated[k] = { ...updated[k], max: parseNum(el.value) };
    });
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
  state.docCode = state.config.default_doc_code || '101/2569';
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
