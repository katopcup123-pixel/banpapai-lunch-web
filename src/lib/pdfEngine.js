import { THAI_MONTHS, parseNum, round2, formatMoney, trimNumber, thaiBahtText, calcItemsTotal } from './money.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function padArray(arr, minLen) {
  const out = [...arr];
  while (out.length < minLen) out.push('&nbsp;');
  return out;
}

// Exact replica of template.docx A4 margins (top 7.5mm, right 25.4mm, bottom 5mm, left 25.4mm) & TH Sarabun New 16pt
const PRINT_STYLES = `
  <style>
    .a4-doc {
      font-family: 'TH Sarabun New', 'Sarabun', sans-serif;
      color: #000000;
      font-size: 13.5pt;
      line-height: 1.18;
    }
    .a4-page {
      width: 210mm;
      min-height: 292mm;
      padding: 7.5mm 25.4mm 5mm 25.4mm;
      box-sizing: border-box;
      background: #ffffff;
      page-break-after: always;
      position: relative;
    }
    .a4-page:last-child { page-break-after: auto; }
    .a4-center { text-align: center; }
    .a4-right { text-align: right; }
    .a4-left { text-align: left; }
    .a4-bold { font-weight: 700; }
    .a4-h1 { font-size: 15.5pt; font-weight: 700; text-align: center; margin: 0; line-height: 1.2; }
    .a4-h2 { font-size: 14pt; font-weight: 700; text-align: center; margin: 0 0 4px; line-height: 1.2; }
    .a4-sub { font-size: 13.5pt; text-align: center; margin: 0 0 4px; line-height: 1.2; }
    table.w-tbl {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      font-size: 12.5pt;
      line-height: 1.15;
      margin: 4px 0 6px;
    }
    table.w-tbl th, table.w-tbl td {
      border: 1px solid #000000;
      padding: 2px 4px;
      vertical-align: top;
      word-wrap: break-word;
    }
    table.w-tbl th {
      text-align: center;
      font-weight: 700;
      vertical-align: middle;
    }
    table.p1-tbl {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      font-size: 11.5pt;
      line-height: 1.16;
      margin-top: 4px;
    }
    table.p1-tbl td {
      border: 1px solid #000000;
      padding: 3px 5px;
      vertical-align: top;
    }
    .sign-right {
      margin-top: 10px;
      padding-left: 42%;
      text-align: center;
      line-height: 1.3;
    }
    .sign-center {
      margin-top: 8px;
      text-align: center;
      line-height: 1.25;
    }
    .line-item { min-height: 14.5pt; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .line-wrap { min-height: 14.5pt; }
  </style>
`;

export function renderDailyPrintHtml(payload, config = {}) {
  const day = Number(payload.day);
  const month = String(payload.month || '').trim();
  const year = Number(payload.year);
  const students = Number(payload.students || 64);
  const docCode = String(payload.doc_code || '001/2570').replace(/^บค\./, '').trim();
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

  const p2Names = padArray(items.map((it) => esc(it.name)), 22).map((v) => `<div class="line-wrap">${v}</div>`).join('');
  const p2QtyUnits = padArray(items.map((it) => `${esc(it.qty)}&nbsp;${esc(it.unit)}`), 22).map((v) => `<div class="line-item">${v}</div>`).join('');
  const p2Prices = padArray(items.map((it) => formatMoney(it.price)), 22).map((v) => `<div class="line-item a4-right">${v}</div>`).join('');
  const p2Amounts = padArray(items.map((it) => formatMoney(it.amount)), 22).map((v) => `<div class="line-item a4-right">${v}</div>`).join('');

  const p4Names = padArray(items.map((it) => esc(it.name)), 18).map((v) => `<div class="line-wrap">${v}</div>`).join('');
  const p4Qtys = padArray(items.map((it) => esc(it.qty)), 18).map((v) => `<div class="line-item a4-center">${v}</div>`).join('');
  const p4Units = padArray(items.map((it) => esc(it.unit)), 18).map((v) => `<div class="line-item a4-center">${v}</div>`).join('');
  const p4Prices = padArray(items.map((it) => formatMoney(it.price)), 18).map((v) => `<div class="line-item a4-right">${v}</div>`).join('');
  const p4Amounts = padArray(items.map((it) => formatMoney(it.amount)), 18).map((v) => `<div class="line-item a4-right">${v}</div>`).join('');

  const table4Rows = items
    .map(
      (it, idx) => `
      <tr>
        <td class="a4-center">${idx + 1}</td>
        <td class="a4-left">${esc(it.name)}</td>
        <td class="a4-left" style="white-space:nowrap;">${esc(it.qty)}&nbsp;${esc(it.unit)}</td>
        <td class="a4-center">${formatMoney(it.price)}</td>
        <td class="a4-center">${formatMoney(it.amount)}</td>
        <td class="a4-center">${esc(it.note)}</td>
      </tr>`
    )
    .join('');

  return `${PRINT_STYLES}
  <div class="a4-doc">
    <!-- หน้า 1: ใบจัดซื้อวัสดุเครื่องบริโภค (Table 0 — โครงสร้างตรง template.docx 100%) -->
    <div class="a4-page">
      <div class="a4-h1">ใบจัดซื้อวัสดุเครื่องบริโภค วงเงินไม่เกิน 500,000 บาท</div>
      <div class="a4-sub">${area}&nbsp;&nbsp;${school}</div>
      <table class="p1-tbl">
        <colgroup>
          <col style="width:14%"/><col style="width:12%"/><col style="width:14%"/><col style="width:10%"/>
          <col style="width:16%"/><col style="width:17%"/><col style="width:17%"/>
        </colgroup>
        <tr>
          <td colspan="4" class="a4-bold a4-center">ส่วนที่ 1&nbsp;&nbsp;รายงานขอซื้อ</td>
          <td colspan="3" class="a4-bold a4-center">ส่วนที่ 3&nbsp;&nbsp;ใบรับรองการจ่ายเงิน (บค.${esc(docCode)})</td>
        </tr>
        <tr>
          <td colspan="4">
            ด้วย${school} ขอจัดซื้อวัสดุเครื่องบริโภคตามรายการต่อไปนี้เพื่อประกอบอาหารให้แก่นักเรียนรับประทาน
            ${esc(fullDate)} การจัดซื้อครั้งนี้ดำเนินการโดยวิธีเฉพาะเจาะจงตามมาตรา 56 (2) (ข) ประกอบหนังสือกระทรวงการคลัง ด่วนที่สุดที่ กค (กวจ) 0405.2/ ว116 ลงวันที่ 12 มีนาคม 2562
          </td>
          <td colspan="3">
            ข้าพเจ้า&nbsp;&nbsp;${creator}<br/>
            ตำแหน่ง&nbsp;&nbsp;ครู<br/>
            ได้จ่ายเงินจำนวน&nbsp;&nbsp;<b>${totalDisplay}</b>&nbsp;&nbsp;บาท<br/>
            (${esc(bahtWords)})<br/>
            โดยไม่อาจเรียกใบเสร็จรับเงินจากผู้รับเงินได้ ตามรายการต่อไปนี้
          </td>
        </tr>
        <tr class="a4-bold a4-center">
          <td colspan="2">รายการอาหาร</td>
          <td>วัสดุเครื่องบริโภค</td>
          <td>จำนวน/<br/>หน่วยนับ</td>
          <td>ราคาต่อหน่วย</td>
          <td>จำนวนเงิน</td>
          <td>หมายเหตุ</td>
        </tr>
        <tr class="a4-center">
          <td colspan="2">ตามรายละเอียด<br/>แนบท้าย</td>
          <td>..................</td>
          <td>............</td>
          <td>................</td>
          <td>................</td>
          <td>................</td>
        </tr>
        <tr class="a4-center">
          <td colspan="4">
            (ลงชื่อ).......................................ผู้จัดทำรายการ<br/>
            (${creator})<br/>
            ${esc(fullDate)}
          </td>
          <td colspan="3">
            (ลงชื่อ).......................................ผู้จ่ายเงิน<br/>
            (${creator})<br/>
            ${esc(fullDate)}
          </td>
        </tr>
        <tr>
          <td colspan="4" class="a4-bold a4-center">ส่วนที่ 2&nbsp;&nbsp;การอนุมัติการจัดซื้อ</td>
          <td colspan="3" class="a4-bold a4-center">ส่วนที่ 4&nbsp;&nbsp;ผลการตรวจรับและอนุมัติ</td>
        </tr>
        <tr>
          <td colspan="4">เรียน&nbsp;&nbsp;ผู้อำนวยการ${school}</td>
          <td colspan="3">เรียน&nbsp;&nbsp;ผู้อำนวยการ${school}</td>
        </tr>
        <tr>
          <td colspan="4">
            เพื่อโปรดทราบและเห็นชอบตามรายงานขอซื้อ<br/>
            แต่งตั้งผู้ควบคุมและคณะกรรมการตรวจการประกอบอาหาร<br/>
            &nbsp;&nbsp;2.1 ${creator}<br/>
            &nbsp;&nbsp;2.2 ${officer}<br/>
            &nbsp;&nbsp;2.3 ${finance}<br/>
            3. แต่งตั้งผู้ตรวจรับหรือคณะกรรมการตรวจรับพัสดุ<br/>
            &nbsp;&nbsp;3.1 ${inspector}&nbsp;&nbsp;ประธาน
          </td>
          <td colspan="3">
            เพื่อโปรดทราบ พัสดุตามรายการข้างต้นได้ทำการตรวจรับไว้เป็นการถูกต้อง ครบถ้วนแล้ว<br/>
            <div class="sign-center">
              (ลงชื่อ)............................กรรมการตรวจรับพัสดุ<br/>
              (${inspector})<br/>
              (ลงชื่อ).......................................เจ้าหน้าที่<br/>
              (${officer})<br/>
              (ลงชื่อ)...................................ผู้อำนวยการโรงเรียน<br/>
              (${director})
            </div>
          </td>
        </tr>
        <tr>
          <td colspan="4" class="a4-center">
            (ลงชื่อ).......................................เจ้าหน้าที่<br/>
            (${officer})
          </td>
          <td colspan="3">
            ได้ตรวจสอบเอกสารหลักฐานการจัดซื้อจัดจ้างแล้ว จึงขออนุมัติเบิกจ่ายเงิน ประเภท เงินอุดหนุนอาหารกลางวัน จำนวน <b>${totalDisplay}</b> บาท
          </td>
        </tr>
        <tr>
          <td colspan="4" class="a4-center">
            (ลงชื่อ)...................................หัวหน้าเจ้าหน้าที่<br/>
            (${headOfficer})<br/>
            ${esc(fullDate)}<br/><br/>
            <b>อนุมัติตามเสนอข้อ 1 ข้อ 2 และข้อ 3</b><br/><br/>
            (ลงชื่อ)...................................ผู้อำนวยการโรงเรียน<br/>
            (${director})<br/>
            ${esc(fullDate)}
          </td>
          <td colspan="3" class="a4-center">
            (ลงชื่อ)...................................เจ้าหน้าที่การเงิน<br/>
            (${finance})<br/>
            (ลงชื่อ)...............................หัวหน้าเจ้าหน้าที่การเงิน<br/>
            (${finance})<br/>
            ${esc(fullDate)}<br/>
            <b>อนุมัติ</b><br/>
            (ลงชื่อ)...................................ผู้อำนวยการโรงเรียน<br/>
            (${director})<br/>
            ${esc(fullDate)}<br/>
            (ลงชื่อ).......................................ผู้รับเงิน<br/>
            (ลงชื่อ).......................................ผู้จ่ายเงิน
          </td>
        </tr>
      </table>
    </div>

    <!-- หน้า 2: รายละเอียดแนบท้าย ส่วนที่ 1 (Table 1 — พื้นที่สำรอง 22 บรรทัดเหมือน Word) -->
    <div class="a4-page">
      <div class="a4-h2">รายละเอียดแนบท้าย ส่วนที่ 1 รายงานขอซื้อวัสดุเครื่องบริโภค วงเงินไม่เกิน 500,000 บาท</div>
      <div class="a4-sub">${area}&nbsp;&nbsp;${school}</div>
      <div class="a4-sub">${esc(fullDate)}</div>
      <table class="w-tbl">
        <colgroup><col style="width:7%"/><col style="width:30%"/><col style="width:39%"/><col style="width:24%"/></colgroup>
        <thead><tr><th>ที่</th><th>รายการอาหาร</th><th>วัสดุเครื่องบริโภค</th><th>จำนวน/หน่วยนับ</th></tr></thead>
        <tbody>
          <tr>
            <td class="a4-center">1</td>
            <td>${menuLines.map(esc).join('<br/>')}</td>
            <td>${p2Names}</td>
            <td>${p2QtyUnits}</td>
          </tr>
        </tbody>
      </table>
      <div class="sign-right">
        (ลงชื่อ)...................................................ผู้จัดทำรายการ<br/>
        (${creator})<br/>
        ${esc(fullDate)}
      </div>
    </div>

    <!-- หน้า 3: รายละเอียดแนบท้าย ส่วนที่ 3 (Table 2 — 7 คอลัมน์ + 22 บรรทัดเหมือน Word) -->
    <div class="a4-page">
      <div class="a4-h2">รายละเอียดแนบท้าย ส่วนที่ 3 ใบรับรองการจ่ายเงิน (บค.${esc(docCode)})</div>
      <div class="a4-sub">${area}&nbsp;&nbsp;${school}</div>
      <div class="a4-sub">${esc(fullDate)}</div>
      <table class="w-tbl">
        <colgroup>
          <col style="width:5%"/><col style="width:17%"/><col style="width:26%"/><col style="width:17%"/>
          <col style="width:12%"/><col style="width:14%"/><col style="width:9%"/>
        </colgroup>
        <thead>
          <tr><th>ที่</th><th>รายการอาหาร</th><th>วัสดุเครื่องบริโภค</th><th>จำนวน/หน่วยนับ</th><th>ราคาต่อหน่วย</th><th>จำนวนเงิน(บาท)</th><th>หมายเหตุ</th></tr>
        </thead>
        <tbody>
          <tr>
            <td class="a4-center">1</td>
            <td>${menuLines.map(esc).join('<br/>')}</td>
            <td>${p2Names}</td>
            <td>${p2QtyUnits}</td>
            <td>${p2Prices}</td>
            <td>${p2Amounts}</td>
            <td></td>
          </tr>
          <tr class="a4-bold">
            <td colspan="5" class="a4-center">รวม</td>
            <td class="a4-right">${formatMoney(total)}</td>
            <td></td>
          </tr>
        </tbody>
      </table>
      <div class="sign-right">
        (ลงชื่อ)...................................................ผู้จ่ายเงิน<br/>
        (${creator})<br/>
        ${esc(fullDate)}
      </div>
    </div>

    <!-- หน้า 4: ใบรับรายงานวัตถุดิบและปริมาณการจัดซื้อ (Table 3 — 18 บรรทัด + 4 แถวสรุปเหมือน Word) -->
    <div class="a4-page">
      <div class="a4-h1">ใบรับรายงานวัตถุดิบและปริมาณการจัดซื้อ</div>
      <div class="a4-sub">${school}</div>
      <div class="a4-sub">ช่วงชั้น&nbsp;&nbsp;อนุบาล 2 (4 ปี) - ประถมศึกษาปีที่ 6 (12 ปี)&nbsp;&nbsp;&nbsp;&nbsp;จำนวน&nbsp;&nbsp;<b>${students}</b>&nbsp;&nbsp;คน</div>
      <div class="a4-sub">${esc(fullDate)}</div>
      <table class="w-tbl">
        <colgroup>
          <col style="width:7%"/><col style="width:21%"/><col style="width:27%"/>
          <col style="width:9%"/><col style="width:11%"/><col style="width:12%"/><col style="width:13%"/>
        </colgroup>
        <thead>
          <tr>
            <th rowspan="2">วันที่</th>
            <th rowspan="2">เมนูอาหาร</th>
            <th rowspan="2">ส่วนประกอบ</th>
            <th colspan="2">ปริมาณที่ซื้อ</th>
            <th rowspan="2">ราคาต่อหน่วย</th>
            <th rowspan="2">จำนวนเงิน(บาท)</th>
          </tr>
          <tr><th>จำนวน</th><th>หน่วย</th></tr>
        </thead>
        <tbody>
          <tr>
            <td class="a4-center">${day}</td>
            <td>${menuLines.map(esc).join('<br/>')}</td>
            <td>${p4Names}</td>
            <td>${p4Qtys}</td>
            <td>${p4Units}</td>
            <td>${p4Prices}</td>
            <td>${p4Amounts}</td>
          </tr>
          <tr class="a4-bold"><td colspan="6" class="a4-right">จำนวนเงิน</td><td class="a4-right">${formatMoney(total)}</td></tr>
          <tr class="a4-bold"><td colspan="6" class="a4-right">เฉลี่ยต่อคนต่อวัน</td><td class="a4-right">${formatMoney(avg)}</td></tr>
          <tr class="a4-bold"><td colspan="6" class="a4-right">งบรวมทั้งหมด</td><td class="a4-right">${formatMoney(total)}</td></tr>
          <tr class="a4-bold"><td colspan="6" class="a4-right">งบเฉลี่ยต่อคนต่อวัน</td><td class="a4-right">${formatMoney(avg)}</td></tr>
        </tbody>
      </table>
      <div class="sign-right">
        (ลงชื่อ).............................................ผู้จัดทำรายงาน<br/>
        (${creator})
      </div>
    </div>

    <!-- หน้า 5: ใบรับรองการจ่ายเงินรายบรรทัด (Table 4) -->
    <div class="a4-page">
      <div class="a4-h1">ใบรับรองการจ่ายเงิน</div>
      <div class="a4-sub">${school}</div>
      <div class="a4-sub">${esc(fullDate)}</div>
      <table class="w-tbl">
        <colgroup>
          <col style="width:6%"/><col style="width:32%"/><col style="width:21%"/>
          <col style="width:14%"/><col style="width:15%"/><col style="width:12%"/>
        </colgroup>
        <thead>
          <tr><th>ที่</th><th>รายการ</th><th>จำนวน/หน่วยนับ</th><th>ราคาต่อหน่วย</th><th>จำนวนเงิน(บาท)</th><th>หมายเหตุ</th></tr>
        </thead>
        <tbody>
          ${table4Rows}
          <tr class="a4-bold">
            <td colspan="4" class="a4-center">รวมเงิน</td>
            <td class="a4-center">${formatMoney(total)}</td>
            <td></td>
          </tr>
        </tbody>
      </table>
      <p class="a4-bold a4-center" style="margin:8px 0;">รวมทั้งสิ้น&nbsp;&nbsp;(${esc(bahtWords)})</p>
      <p style="text-indent:24px;margin:6px 0;">
        ข้าพเจ้า ${creator} ตำแหน่ง ครู ${school} ขอรับรองว่ารายจ่ายข้างต้นนี้ ไม่อาจเรียกใบเสร็จรับเงินจากผู้ขายได้และข้าพเจ้าได้จ่ายไปในงานของราชการโดยแท้
      </p>
      <div class="sign-right">
        ลงชื่อ.............................................................<br/>
        (${creator})<br/>
        ${esc(fullDate)}
      </div>
      <p style="margin-top:18px;font-size:12pt;line-height:1.3;border-top:1px dashed #999;padding-top:8px;">
        <b>หมายเหตุ</b> กรณีไม่สามารถเรียกใบเสร็จรับเงินจากผู้ขายได้ ให้ใช้ใบรับรองการจ่ายเงินแทน (อ้างอิงระเบียบกระทรวงการคลัง ว่าด้วยการเบิกเงินจากคลัง การรับเงิน การจ่ายเงิน การเก็บรักษาเงิน และการนำเงินส่งคลัง พ.ศ. 2562 ข้อ 48 กรณีข้าราชการ พนักงานราชการ หรือลูกจ้างของส่วนราชการ จ่ายเงินไป โดยได้รับใบเสร็จรับเงินซึ่งมีรายการไม่ครบถ้วนตามข้อ 46 หรือซึ่งตามลักษณะไม่อาจเรียกใบเสร็จรับเงินจากผู้รับเงินได้ ให้ข้าราชการ พนักงานราชการ หรือลูกจ้างนั้น ทำใบรับรองการจ่ายเงิน เพื่อนำมาเป็นเอกสารประกอบการขอเบิกเงินต่อส่วนราชการ)
      </p>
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
      <div class="a4-h1">สรุปรายงานการจัดซื้ออาหารกลางวัน ประจำงวดที่ ${Number(periodNumber)}</div>
      <div class="a4-sub">${school} &nbsp;|&nbsp; จำนวนทั้งหมด ${sorted.length} วันทำการ</div>
      <table class="w-tbl">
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
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:36px;">
        <div class="sign-center">(ลงชื่อ)........................................ผู้จัดทำรายงาน<br/>(${creator})</div>
        <div class="sign-center">(ลงชื่อ)........................................ผู้อำนวยการโรงเรียน<br/>(${director})</div>
      </div>
    </div>
  </div>`;

  const dailyPages = sorted.map((rec) => renderDailyPrintHtml(rec, config)).join('');
  return coverHtml + dailyPages;
}

export async function generatePdfBlob(htmlString) {
  const html2pdfModule = await import('html2pdf.js');
  const html2pdf = html2pdfModule.default || html2pdfModule;

  const backdrop = document.createElement('div');
  backdrop.style.cssText =
    'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.45);overflow:auto;display:flex;justify-content:center;align-items:flex-start;padding:16px;';

  const container = document.createElement('div');
  container.style.cssText = 'width:794px;background:#ffffff;color:#000000;box-shadow:0 8px 30px rgba(0,0,0,0.25);';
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
