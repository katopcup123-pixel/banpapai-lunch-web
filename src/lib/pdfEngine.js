import { THAI_MONTHS, parseNum, round2, formatMoney, trimNumber, thaiBahtText, calcItemsTotal } from './money.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const PRINT_STYLES = `
  <style>
    .a4-doc { font-family: 'TH Sarabun New', 'Sarabun', sans-serif; color: #111; font-size: 14pt; line-height: 1.35; }
    .a4-page { width: 210mm; min-height: 290mm; padding: 14mm 15mm; box-sizing: border-box; background: #fff; page-break-after: always; }
    .a4-page:last-child { page-break-after: auto; }
    .a4-center { text-align: center; }
    .a4-right { text-align: right; }
    .a4-bold { font-weight: 700; }
    .a4-title { font-size: 16pt; font-weight: 700; text-align: center; margin: 0 0 2px; }
    .a4-sub { font-size: 14pt; text-align: center; margin: 0 0 8px; }
    table.a4-tbl { width: 100%; border-collapse: collapse; margin: 6px 0 10px; font-size: 13pt; }
    table.a4-tbl th, table.a4-tbl td { border: 1px solid #222; padding: 3px 6px; vertical-align: top; }
    table.a4-tbl th { background: #f3f4f6; text-align: center; font-weight: 700; }
    .a4-sign { margin-top: 14px; text-align: center; line-height: 1.5; }
    .a4-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .a4-box { border: 1px solid #222; padding: 8px 10px; }
  </style>
`;

export function renderDailyPrintHtml(payload, config = {}) {
  const day = Number(payload.day);
  const month = String(payload.month || '').trim();
  const year = Number(payload.year);
  const students = Number(payload.students || 62);
  const docCode = String(payload.doc_code || '101/2569').replace(/^บค\./, '').trim();
  const fullDate = `วันที่ ${day} ${month} พ.ศ. ${year}`;
  const menuLines = String(payload.menu || 'อาหารกลางวัน')
    .replace(/\|/g, '\n')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const items = (payload.ingredients || []).map((it) => {
    const qty = trimNumber(it.qty);
    const price = round2(parseNum(it.price));
    const amount = round2(parseNum(qty) * price);
    return { ...it, qty, price, amount };
  });

  const total = calcItemsTotal(items);
  const avg = students > 0 ? round2(total / students) : 0;
  const isWhole = Math.abs(total - Math.round(total)) < 1e-6;
  const totalDisplay = formatMoney(total, !isWhole);
  const bahtWords = thaiBahtText(total);

  const school = esc(config.school_name || 'โรงเรียนบ้านป่าไผ่');
  const area = esc(config.area_name || 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษานครราชสีมา เขต 4');
  const creator = esc(config.creator_name || 'นายธานครินทร์ สุเมธาลังการ');
  const officer = esc(config.officer_name || 'นายพชรศรันย์ ทับชม');
  const headOfficer = esc(config.head_officer_name || 'นางโนราห์ ดีสันเทียะ');
  const finance = esc(config.finance_officer_name || 'นางสาวน้ำเพชร ชมประเสริฐ');
  const director = esc(config.director_name || 'นางสาวนภาพร คงแสนคำ');
  const inspector = esc(config.inspector_chairman || 'นางสาวนริศรา พืชผักหวาน');

  const itemRowsNoPrice = items
    .map((it) => `<div>${esc(it.name)}</div>`)
    .join('');
  const qtyRows = items
    .map((it) => `<div>${esc(it.qty)} ${esc(it.unit)}</div>`)
    .join('');
  const priceRows = items
    .map((it) => `<div class="a4-right">${formatMoney(it.price)}</div>`)
    .join('');
  const amountRows = items
    .map((it) => `<div class="a4-right">${formatMoney(it.amount)}</div>`)
    .join('');

  const table4Rows = items
    .map(
      (it, idx) => `
      <tr>
        <td class="a4-center">${idx + 1}</td>
        <td>${esc(it.name)}</td>
        <td>${esc(it.qty)} ${esc(it.unit)}</td>
        <td class="a4-right">${formatMoney(it.price)}</td>
        <td class="a4-right">${formatMoney(it.amount)}</td>
        <td class="a4-center">${esc(it.note)}</td>
      </tr>`
    )
    .join('');

  return `${PRINT_STYLES}
  <div class="a4-doc">
    <!-- หน้า 1: ใบจัดซื้อวัสดุเครื่องบริโภค (ส่วนที่ 1-4) -->
    <div class="a4-page">
      <div class="a4-title">ใบจัดซื้อวัสดุเครื่องบริโภค วงเงินไม่เกิน 500,000 บาท</div>
      <div class="a4-sub">${area} &nbsp; ${school}</div>
      <div class="a4-grid2">
        <div class="a4-box">
          <div class="a4-bold a4-center">ส่วนที่ 1 รายงานขอซื้อ</div>
          <p>ด้วย${school} ขอจัดซื้อวัสดุเครื่องบริโภคเพื่อประกอบอาหารให้แก่นักเรียนรับประทาน ${esc(fullDate)} โดยวิธีเฉพาะเจาะจง ตามรายละเอียดแนบท้าย</p>
          <div class="a4-sign">
            (ลงชื่อ)........................................ผู้จัดทำรายการ<br/>(${creator})<br/>${esc(fullDate)}
          </div>
          <hr/>
          <div class="a4-bold a4-center">ส่วนที่ 2 การอนุมัติการจัดซื้อ</div>
          <p>เรียน ผู้อำนวยการ${school}<br/>เห็นชอบตามรายงานขอซื้อ แต่งตั้งคณะกรรมการตรวจการประกอบอาหาร:<br/>
          2.1 ${creator}<br/>2.2 ${officer}<br/>2.3 ${finance}<br/>
          3.1 ${inspector} (ประธานกรรมการตรวจรับพัสดุ)</p>
          <div class="a4-sign">
            (ลงชื่อ)........................................เจ้าหน้าที่ (${officer})<br/>
            (ลงชื่อ)........................................หัวหน้าเจ้าหน้าที่ (${headOfficer})<br/>
            <b>อนุมัติตามเสนอ</b><br/>
            (ลงชื่อ)........................................ผู้อำนวยการโรงเรียน<br/>(${director})
          </div>
        </div>
        <div class="a4-box">
          <div class="a4-bold a4-center">ส่วนที่ 3 ใบรับรองการจ่ายเงิน (บค.${esc(docCode)})</div>
          <p>ข้าพเจ้า ${creator} ตำแหน่ง ครู ได้จ่ายเงินจำนวน <b>${totalDisplay} บาท</b> (${esc(bahtWords)}) โดยไม่อาจเรียกใบเสร็จรับเงินจากผู้รับเงินได้ ตามรายการแนบท้าย</p>
          <div class="a4-sign">
            (ลงชื่อ)........................................ผู้จ่ายเงิน<br/>(${creator})<br/>${esc(fullDate)}
          </div>
          <hr/>
          <div class="a4-bold a4-center">ส่วนที่ 4 ผลการตรวจรับและอนุมัติ</div>
          <p>พัสดุตามรายการข้างต้นได้ทำการตรวจรับไว้เป็นการถูกต้อง ครบถ้วนแล้ว จึงขออนุมัติเบิกจ่ายเงินอุดหนุนอาหารกลางวัน จำนวน <b>${totalDisplay} บาท</b></p>
          <div class="a4-sign">
            (ลงชื่อ)........................................กรรมการตรวจรับ (${inspector})<br/>
            (ลงชื่อ)........................................เจ้าหน้าที่การเงิน (${finance})<br/>
            <b>อนุมัติ</b><br/>
            (ลงชื่อ)........................................ผู้อำนวยการโรงเรียน<br/>(${director})
          </div>
        </div>
      </div>
    </div>

    <!-- หน้า 2: รายละเอียดแนบท้าย ส่วนที่ 1 -->
    <div class="a4-page">
      <div class="a4-title">รายละเอียดแนบท้าย ส่วนที่ 1 รายงานขอซื้อวัสดุเครื่องบริโภค</div>
      <div class="a4-sub">${area} &nbsp; ${school} &nbsp; ${esc(fullDate)}</div>
      <table class="a4-tbl">
        <thead><tr><th style="width:6%">ที่</th><th style="width:32%">รายการอาหาร</th><th style="width:38%">วัสดุเครื่องบริโภค</th><th style="width:24%">จำนวน/หน่วยนับ</th></tr></thead>
        <tbody>
          <tr>
            <td class="a4-center">1</td>
            <td>${menuLines.map(esc).join('<br/>')}</td>
            <td>${itemRowsNoPrice}</td>
            <td>${qtyRows}</td>
          </tr>
        </tbody>
      </table>
      <div class="a4-sign">(ลงชื่อ)........................................ผู้จัดทำรายการ<br/>(${creator})<br/>${esc(fullDate)}</div>
    </div>

    <!-- หน้า 3: รายละเอียดแนบท้าย ส่วนที่ 3 -->
    <div class="a4-page">
      <div class="a4-title">รายละเอียดแนบท้าย ส่วนที่ 3 ใบรับรองการจ่ายเงิน (บค.${esc(docCode)})</div>
      <div class="a4-sub">${area} &nbsp; ${school} &nbsp; ${esc(fullDate)}</div>
      <table class="a4-tbl">
        <thead><tr><th style="width:5%">ที่</th><th style="width:24%">รายการอาหาร</th><th style="width:28%">วัสดุเครื่องบริโภค</th><th style="width:17%">จำนวน/หน่วย</th><th style="width:12%">ราคา/หน่วย</th><th style="width:14%">จำนวนเงิน</th></tr></thead>
        <tbody>
          <tr>
            <td class="a4-center">1</td>
            <td>${menuLines.map(esc).join('<br/>')}</td>
            <td>${itemRowsNoPrice}</td>
            <td>${qtyRows}</td>
            <td>${priceRows}</td>
            <td>${amountRows}</td>
          </tr>
          <tr class="a4-bold"><td colspan="5" class="a4-center">รวม</td><td class="a4-right">${formatMoney(total)}</td></tr>
        </tbody>
      </table>
      <div class="a4-sign">(ลงชื่อ)........................................ผู้จ่ายเงิน<br/>(${creator})<br/>${esc(fullDate)}</div>
    </div>

    <!-- หน้า 4: ใบรับรายงานวัตถุดิบและปริมาณการจัดซื้อ -->
    <div class="a4-page">
      <div class="a4-title">ใบรับรายงานวัตถุดิบและปริมาณการจัดซื้อ</div>
      <div class="a4-sub">${school} &nbsp;|&nbsp; ช่วงชั้น อนุบาล 2 - ประถมศึกษาปีที่ 6 จำนวน <b>${students}</b> คน &nbsp;|&nbsp; ${esc(fullDate)}</div>
      <table class="a4-tbl">
        <thead><tr><th>วันที่</th><th>เมนูอาหาร</th><th>ส่วนประกอบ</th><th>จำนวน</th><th>หน่วย</th><th>ราคา/หน่วย</th><th>จำนวนเงิน(บาท)</th></tr></thead>
        <tbody>
          <tr>
            <td class="a4-center">${day}</td>
            <td>${menuLines.map(esc).join('<br/>')}</td>
            <td>${itemRowsNoPrice}</td>
            <td class="a4-center">${items.map((i) => `<div>${esc(i.qty)}</div>`).join('')}</td>
            <td class="a4-center">${items.map((i) => `<div>${esc(i.unit)}</div>`).join('')}</td>
            <td>${priceRows}</td>
            <td>${amountRows}</td>
          </tr>
          <tr class="a4-bold"><td colspan="6" class="a4-right">จำนวนเงินรวม</td><td class="a4-right">${formatMoney(total)}</td></tr>
          <tr class="a4-bold"><td colspan="6" class="a4-right">งบเฉลี่ยต่อคนต่อวัน (${students} คน)</td><td class="a4-right">${formatMoney(avg)}</td></tr>
        </tbody>
      </table>
      <div class="a4-sign">(ลงชื่อ)........................................ผู้จัดทำรายงาน<br/>(${creator})</div>
    </div>

    <!-- หน้า 5: ใบรับรองการจ่ายเงินรายบรรทัด -->
    <div class="a4-page">
      <div class="a4-title">ใบรับรองการจ่ายเงิน (บค.${esc(docCode)})</div>
      <div class="a4-sub">${school} &nbsp; ${esc(fullDate)}</div>
      <table class="a4-tbl">
        <thead><tr><th style="width:7%">ที่</th><th style="width:34%">รายการ</th><th style="width:19%">จำนวน/หน่วยนับ</th><th style="width:14%">ราคาต่อหน่วย</th><th style="width:15%">จำนวนเงิน(บาท)</th><th style="width:11%">หมายเหตุ</th></tr></thead>
        <tbody>
          ${table4Rows}
          <tr class="a4-bold"><td colspan="4" class="a4-center">รวมเงิน</td><td class="a4-right">${formatMoney(total)}</td><td></td></tr>
        </tbody>
      </table>
      <p class="a4-bold a4-center">รวมทั้งสิ้น (${esc(bahtWords)})</p>
      <p>ข้าพเจ้า ${creator} ตำแหน่ง ครู ${school} ขอรับรองว่ารายจ่ายข้างต้นนี้ ไม่อาจเรียกใบเสร็จรับเงินจากผู้ขายได้และข้าพเจ้าได้จ่ายไปในงานของราชการโดยแท้</p>
      <div class="a4-sign">ลงชื่อ........................................................<br/>(${creator})<br/>${esc(fullDate)}</div>
    </div>
  </div>`;
}

export function renderPeriodPrintHtml(periodNumber, records, config = {}) {
  const monthIdx = Object.fromEntries(THAI_MONTHS.map((m, i) => [m, i + 1]));
  const sorted = [...records].sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    if ((monthIdx[a.month] || 0) !== (monthIdx[b.month] || 0)) return (monthIdx[a.month] || 0) - (monthIdx[b.month] || 0);
    return a.day - b.day;
  });

  const periodTotal = round2(sorted.reduce((s, r) => s + calcItemsTotal(r.ingredients), 0));
  const school = esc(config.school_name || 'โรงเรียนบ้านป่าไผ่');
  const creator = esc(config.creator_name || 'นายธานครินทร์ สุเมธาลังการ');
  const director = esc(config.director_name || 'นางสาวนภาพร คงแสนคำ');

  const summaryRows = sorted
    .map((r, i) => {
      const t = calcItemsTotal(r.ingredients);
      return `<tr>
        <td class="a4-center">${i + 1}</td>
        <td class="a4-center">${r.day} ${esc(r.month)} ${r.year}</td>
        <td class="a4-center">บค.${esc(String(r.doc_code || '').replace(/^บค\./, ''))}</td>
        <td>${esc(String(r.menu || '').replace(/\|/g, ', '))}</td>
        <td class="a4-center">${r.students}</td>
        <td class="a4-right">${formatMoney(t)}</td>
      </tr>`;
    })
    .join('');

  const coverHtml = `
  ${PRINT_STYLES}
  <div class="a4-doc">
    <div class="a4-page">
      <div class="a4-title">สรุปรายงานการจัดซื้ออาหารกลางวัน ประจำงวดที่ ${Number(periodNumber)}</div>
      <div class="a4-sub">${school} &nbsp;|&nbsp; จำนวนทั้งหมด ${sorted.length} วันทำการ</div>
      <table class="a4-tbl">
        <thead>
          <tr><th style="width:7%">ที่</th><th style="width:18%">วันที่</th><th style="width:13%">เลข บค.</th><th style="width:38%">เมนูอาหาร</th><th style="width:10%">นักเรียน</th><th style="width:14%">ยอดเงิน(บาท)</th></tr>
        </thead>
        <tbody>
          ${summaryRows}
          <tr class="a4-bold">
            <td colspan="5" class="a4-right">รวมงบประมาณทั้งงวด (${esc(thaiBahtText(periodTotal))})</td>
            <td class="a4-right">${formatMoney(periodTotal)}</td>
          </tr>
        </tbody>
      </table>
      <div class="a4-grid2" style="margin-top:36px;">
        <div class="a4-sign">(ลงชื่อ)........................................ผู้จัดทำรายงาน<br/>(${creator})</div>
        <div class="a4-sign">(ลงชื่อ)........................................ผู้อำนวยการโรงเรียน<br/>(${director})</div>
      </div>
    </div>
  </div>`;

  const dailyPages = sorted.map((rec) => renderDailyPrintHtml(rec, config)).join('');
  return coverHtml + dailyPages;
}

export async function generatePdfBlob(htmlString) {
  const html2pdfModule = await import('html2pdf.js');
  const html2pdf = html2pdfModule.default || html2pdfModule;

  // Keep container in viewport (never left:-99999px which causes html2canvas to render blank pages)
  const backdrop = document.createElement('div');
  backdrop.style.cssText =
    'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.45);overflow:auto;display:flex;justify-content:center;align-items:flex-start;padding:16px;';

  const container = document.createElement('div');
  container.style.cssText = 'width:794px;background:#ffffff;color:#111111;box-shadow:0 8px 30px rgba(0,0,0,0.25);';
  container.innerHTML = htmlString;
  backdrop.appendChild(container);
  document.body.appendChild(backdrop);

  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    const blob = await html2pdf()
      .set({
        margin: [0, 0, 0, 0],
        image: { type: 'jpeg', quality: 0.96 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          backgroundColor: '#ffffff',
          scrollX: 0,
          scrollY: 0,
          windowWidth: 794,
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'] },
      })
      .from(container)
      .outputPdf('blob');
    return blob;
  } finally {
    backdrop.remove();
  }
}
