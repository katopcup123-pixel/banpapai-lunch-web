import JSZip from 'jszip';
import {
  THAI_MONTHS,
  parseNum,
  round2,
  formatMoney,
  trimNumber,
  thaiBahtText,
  buildOutputFilename,
  calcItemsTotal,
} from './money.js';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const FONT_NAME = 'TH Sarabun New';
const FONT_SIZE_HALF_PT = '32'; // 16pt = 32 half-points
const MIN_PAGE2_LINES = 22;
const MIN_REPORT_LINES = 18;

const DATE_PATTERN = new RegExp(
  `วันที่\\s+\\d{1,2}\\s+(?:${THAI_MONTHS.join('|')})\\s+พ\\.ศ\\.\\s*\\d{4}`,
  'g'
);
const DOC_CODE_PATTERN = /\(บค\.\s*[\d/-]+\)/g;
const AMOUNT_PATTERN = /(จำนวน\s+)[\d,]+(?:\.\d{2})?(\s+บาท)/g;
const BAHT_WORDS_PATTERN = /\([ก-๙\s]+บาท(?:ถ้วน|[ก-๙\s]+สตางค์)\)/g;
const STUDENT_COUNT_PATTERN = /(จำนวน\s+)\d+(\s+คน)/g;

async function getXmlCodec() {
  if (typeof globalThis.DOMParser !== 'undefined' && typeof globalThis.XMLSerializer !== 'undefined') {
    return { DOMParser: globalThis.DOMParser, XMLSerializer: globalThis.XMLSerializer };
  }
  const xmldom = await import('@xmldom/xmldom');
  return { DOMParser: xmldom.DOMParser, XMLSerializer: xmldom.XMLSerializer };
}

function directChildren(el, localName) {
  const out = [];
  for (let n = el.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === 1 && n.localName === localName) out.push(n);
  }
  return out;
}

function descendants(el, localName) {
  const nodes = el.getElementsByTagNameNS(W_NS, localName);
  return Array.from(nodes);
}

function getParagraphText(p) {
  return descendants(p, 't')
    .map((t) => t.textContent || '')
    .join('');
}

function replaceTextSpan(p, regex, replacer) {
  const nodes = descendants(p, 't');
  if (!nodes.length) return 0;
  const texts = nodes.map((n) => n.textContent || '');
  const full = texts.join('');
  const re = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : regex.flags + 'g');
  const matches = [];
  let m;
  while ((m = re.exec(full)) !== null) {
    matches.push({ start: m.index, end: m.index + m[0].length, match: m });
    if (m[0].length === 0) break;
  }
  if (!matches.length) return 0;

  const starts = [];
  let pos = 0;
  for (const t of texts) {
    starts.push(pos);
    pos += t.length;
  }

  const nodeAt = (charIdx) => {
    for (let i = 0; i < starts.length; i++) {
      const end = starts[i] + texts[i].length;
      if ((starts[i] <= charIdx && charIdx < end) || (charIdx === end && i === starts.length - 1)) {
        return i;
      }
    }
    return texts.length - 1;
  };

  for (let i = matches.length - 1; i >= 0; i--) {
    const { start, end, match } = matches[i];
    const replacement = typeof replacer === 'function' ? replacer(...match) : replacer;
    const first = nodeAt(start);
    const last = nodeAt(end - 1);
    const localStart = start - starts[first];
    const localEnd = end - starts[last];
    if (first === last) {
      texts[first] = texts[first].slice(0, localStart) + replacement + texts[first].slice(localEnd);
    } else {
      texts[first] = texts[first].slice(0, localStart) + replacement + texts[last].slice(localEnd);
      for (let k = first + 1; k <= last; k++) texts[k] = '';
    }
  }

  for (let i = 0; i < nodes.length; i++) {
    nodes[i].textContent = texts[i];
    if (texts[i].startsWith(' ') || texts[i].endsWith(' ')) {
      nodes[i].setAttribute('xml:space', 'preserve');
    }
  }
  return matches.length;
}

function getOrCreateChild(xmlDoc, parent, localName, prepend = false) {
  const existing = directChildren(parent, localName)[0];
  if (existing) return existing;
  const el = xmlDoc.createElementNS(W_NS, `w:${localName}`);
  if (prepend && parent.firstChild) parent.insertBefore(el, parent.firstChild);
  else parent.appendChild(el);
  return el;
}

function styleRun(xmlDoc, run, { bold = null, sizeHalfPt = FONT_SIZE_HALF_PT, fontName = FONT_NAME } = {}) {
  const rPr = getOrCreateChild(xmlDoc, run, 'rPr', true);
  const rFonts = getOrCreateChild(xmlDoc, rPr, 'rFonts', true);
  for (const attr of ['ascii', 'hAnsi', 'eastAsia', 'cs']) {
    rFonts.setAttributeNS(W_NS, `w:${attr}`, fontName);
  }
  const sz = getOrCreateChild(xmlDoc, rPr, 'sz');
  sz.setAttributeNS(W_NS, 'w:val', sizeHalfPt);
  const szCs = getOrCreateChild(xmlDoc, rPr, 'szCs');
  szCs.setAttributeNS(W_NS, 'w:val', sizeHalfPt);
  if (bold === true) {
    getOrCreateChild(xmlDoc, rPr, 'b');
  } else if (bold === false) {
    for (const b of directChildren(rPr, 'b')) rPr.removeChild(b);
  }
}

function setCellLines(xmlDoc, cell, lines, opts = {}) {
  const existingPs = directChildren(cell, 'p');
  const firstP = existingPs[0];
  const existingPPr = firstP ? directChildren(firstP, 'pPr')[0] : null;
  const sampleRun = existingPs.flatMap((p) => directChildren(p, 'r')).find((r) => descendants(r, 't').some((t) => (t.textContent || '').trim()));
  const sampleRPr = sampleRun ? directChildren(sampleRun, 'rPr')[0] : null;

  // Keep tcPr, remove all paragraphs
  for (const p of existingPs) cell.removeChild(p);

  const safeLines = lines && lines.length ? lines : [''];
  for (const rawLine of safeLines) {
    const line = String(rawLine) === '\u00a0' ? '\u00a0' : String(rawLine ?? '').trim();
    const p = xmlDoc.createElementNS(W_NS, 'w:p');
    const pPr = existingPPr ? existingPPr.cloneNode(true) : xmlDoc.createElementNS(W_NS, 'w:pPr');
    const spacing = getOrCreateChild(xmlDoc, pPr, 'spacing');
    spacing.setAttributeNS(W_NS, 'w:before', '0');
    spacing.setAttributeNS(W_NS, 'w:after', '0');
    spacing.setAttributeNS(W_NS, 'w:line', '240');
    spacing.setAttributeNS(W_NS, 'w:lineRule', 'auto');
    if (opts.align) {
      const jc = getOrCreateChild(xmlDoc, pPr, 'jc');
      jc.setAttributeNS(W_NS, 'w:val', opts.align);
    }
    p.appendChild(pPr);

    const r = xmlDoc.createElementNS(W_NS, 'w:r');
    if (sampleRPr && opts.bold === undefined && opts.sizeHalfPt === undefined) {
      r.appendChild(sampleRPr.cloneNode(true));
    }
    styleRun(xmlDoc, r, { bold: opts.bold ?? null, sizeHalfPt: opts.sizeHalfPt ?? FONT_SIZE_HALF_PT });

    const t = xmlDoc.createElementNS(W_NS, 'w:t');
    if (line.startsWith(' ') || line.endsWith(' ') || line === '\u00a0') {
      t.setAttribute('xml:space', 'preserve');
    }
    t.textContent = line;
    r.appendChild(t);
    p.appendChild(r);
    cell.appendChild(p);
  }
}

function padLines(lines, minCount) {
  const out = [...lines];
  while (out.length < minCount) out.push('\u00a0');
  return out;
}

function getTableRows(table) {
  return directChildren(table, 'tr');
}

function getRowCells(row) {
  return directChildren(row, 'tc');
}

function setTableColumnWidths(xmlDoc, table, widths) {
  const tblPr = getOrCreateChild(xmlDoc, table, 'tblPr', true);
  const tblW = getOrCreateChild(xmlDoc, tblPr, 'tblW');
  tblW.setAttributeNS(W_NS, 'w:type', 'dxa');
  tblW.setAttributeNS(W_NS, 'w:w', String(widths.reduce((a, b) => a + b, 0)));

  const tblLayout = getOrCreateChild(xmlDoc, tblPr, 'tblLayout');
  tblLayout.setAttributeNS(W_NS, 'w:type', 'fixed');

  let tblGrid = directChildren(table, 'tblGrid')[0];
  if (!tblGrid) {
    tblGrid = xmlDoc.createElementNS(W_NS, 'w:tblGrid');
    const firstTr = directChildren(table, 'tr')[0];
    if (firstTr) table.insertBefore(tblGrid, firstTr);
    else table.appendChild(tblGrid);
  }
  while (tblGrid.firstChild) tblGrid.removeChild(tblGrid.firstChild);
  for (const w of widths) {
    const col = xmlDoc.createElementNS(W_NS, 'w:gridCol');
    col.setAttributeNS(W_NS, 'w:w', String(w));
    tblGrid.appendChild(col);
  }

  for (const row of getTableRows(table)) {
    const cells = getRowCells(row);
    // Only apply per-cell widths on unmerged rows matching column count
    if (cells.length !== widths.length) continue;
    for (let i = 0; i < widths.length; i++) {
      const tcPr = getOrCreateChild(xmlDoc, cells[i], 'tcPr', true);
      const tcW = getOrCreateChild(xmlDoc, tcPr, 'tcW');
      tcW.setAttributeNS(W_NS, 'w:type', 'dxa');
      tcW.setAttributeNS(W_NS, 'w:w', String(widths[i]));
    }
  }
}

export async function generateDocxBytes(templateArrayBuffer, payload, config = {}) {
  const { DOMParser, XMLSerializer } = await getXmlCodec();
  const zip = await JSZip.loadAsync(templateArrayBuffer);
  const xmlStr = await zip.file('word/document.xml').async('string');
  const xmlDoc = new DOMParser().parseFromString(xmlStr, 'application/xml');

  const body = descendants(xmlDoc, 'body')[0];
  const topParagraphs = directChildren(body, 'p');
  const tables = directChildren(body, 'tbl');

  const allParagraphs = [];
  for (const p of topParagraphs) allParagraphs.push(p);
  for (const tbl of tables) {
    for (const row of getTableRows(tbl)) {
      for (const cell of getRowCells(row)) {
        for (const p of directChildren(cell, 'p')) allParagraphs.push(p);
      }
    }
  }

  const day = Number(payload.day);
  const month = String(payload.month || '').trim();
  const year = Number(payload.year);
  const students = Number(payload.students || 62);
  let docCode = String(payload.doc_code || '101/2569').trim();
  if (docCode.startsWith('บค.')) docCode = docCode.slice(3).trim();

  const menuLines = String(payload.menu || 'อาหารกลางวัน')
    .replace(/\|/g, '\n')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const ingredients = (payload.ingredients || []).map((it) => {
    const qty = trimNumber(it.qty);
    const price = round2(parseNum(it.price));
    const amount = round2(parseNum(qty) * price);
    const unit = String(it.unit || '').trim();
    return {
      name: String(it.name || '').trim(),
      qty,
      unit,
      qtyUnit: `${qty}\u00a0${unit}`.trim(),
      price,
      amount,
      note: String(it.note || '').trim(),
    };
  });

  const total = calcItemsTotal(ingredients);
  const avg = students > 0 ? round2(total / students) : 0;
  const isWhole = Math.abs(total - Math.round(total)) < 1e-6;
  const totalDisplay = formatMoney(total, !isWhole);
  const bahtWords = thaiBahtText(total);
  const fullDate = `วันที่ ${day} ${month} พ.ศ. ${year}`;

  // 1. Replace dates, doc code, student count, money text & baht words across all paragraphs
  const forceRunNotBold = (r) => {
    const rPr = getOrCreateChild(xmlDoc, r, 'rPr', true);
    for (const b of directChildren(rPr, 'b')) rPr.removeChild(b);
    for (const bCs of directChildren(rPr, 'bCs')) rPr.removeChild(bCs);
    const bOff = xmlDoc.createElementNS(W_NS, 'w:b');
    bOff.setAttributeNS(W_NS, 'w:val', '0');
    const bCsOff = xmlDoc.createElementNS(W_NS, 'w:bCs');
    bCsOff.setAttributeNS(W_NS, 'w:val', '0');
    rPr.appendChild(bOff);
    rPr.appendChild(bCsOff);
  };

  for (const p of allParagraphs) {
    const dateHits = replaceTextSpan(p, DATE_PATTERN, fullDate);
    if (dateHits > 0) {
      const pIsDate = getParagraphText(p).trim().startsWith('วันที่');
      // Explicitly disable bold on every run containing "วันที่ ..." so Word never inherits bold from style or leading spaces
      for (const r of directChildren(p, 'r')) {
        if (pIsDate || (r.textContent || '').includes('วันที่')) {
          forceRunNotBold(r);
        }
      }
    }
    replaceTextSpan(p, DOC_CODE_PATTERN, `(บค.${docCode})`);
    replaceTextSpan(p, STUDENT_COUNT_PATTERN, (_m, g1, g2) => `${g1}${students}${g2}`);
    replaceTextSpan(p, AMOUNT_PATTERN, (_m, g1, g2) => `${g1}${totalDisplay}${g2}`);
    replaceTextSpan(p, BAHT_WORDS_PATTERN, `(${bahtWords})`);
  }

  // 2. Replace officers & inspector chairman from config
  const officerRules = [
    [/(?:นาย)?(?:ศุภกร|ธานครินทร์)\s+สุเมธาลังการ/g, config.creator_name],
    [/(?:นาย)?(?:พชรศรัณย์|พชรศรันย์|พรชัย)\s+ทับชม/g, config.officer_name],
    [/นางโนราห์\s+ดีสันเทียะ/g, config.head_officer_name],
    [/นางสาวนภาพร\s+คงแสนคำ/g, config.director_name],
    [/นางสาวน้ำเพชร\s+ชมประเสริฐ/g, config.finance_officer_name],
    [/นางสาวนริศรา\s+พืชผักหวาน/g, config.inspector_chairman],
  ];
  for (const p of allParagraphs) {
    for (const [pattern, rep] of officerRules) {
      if (rep && String(rep).trim()) replaceTextSpan(p, pattern, String(rep).trim());
    }
  }

  // 3. Update Menu cells in Tables 1, 2, 3 (15pt in Tables 2 & 3 so Thai menu words never break mid-word)
  const menuTargets = [
    [1, 1, 1, '32'],
    [2, 1, 1, '30'],
    [3, 2, 1, '30'],
  ];
  for (const [tIdx, rIdx, cIdx, sz] of menuTargets) {
    if (tables[tIdx]) {
      const rows = getTableRows(tables[tIdx]);
      if (rows[rIdx]) {
        const cells = getRowCells(rows[rIdx]);
        if (cells[cIdx]) setCellLines(xmlDoc, cells[cIdx], menuLines, { sizeHalfPt: sz });
      }
    }
  }

  // 4. Update Ingredients in Tables 1, 2, 3
  const names = ingredients.map((i) => i.name);
  const qtyUnits = ingredients.map((i) => i.qtyUnit);
  const quantities = ingredients.map((i) => i.qty);
  const units = ingredients.map((i) => i.unit);
  const prices = ingredients.map((i) => formatMoney(i.price));
  const amounts = ingredients.map((i) => formatMoney(i.amount));

  if (tables[1]) {
    const row = getTableRows(tables[1])[1];
    if (row) {
      const cells = getRowCells(row);
      if (cells[2]) setCellLines(xmlDoc, cells[2], padLines(names, MIN_PAGE2_LINES));
      if (cells[3]) setCellLines(xmlDoc, cells[3], padLines(qtyUnits, MIN_PAGE2_LINES));
    }
  }

  if (tables[2]) {
    const rows = getTableRows(tables[2]);
    if (rows[1]) {
      const cells = getRowCells(rows[1]);
      if (cells[2]) setCellLines(xmlDoc, cells[2], padLines(names, MIN_PAGE2_LINES));
      if (cells[3]) setCellLines(xmlDoc, cells[3], padLines(qtyUnits, MIN_PAGE2_LINES));
      if (cells[4]) setCellLines(xmlDoc, cells[4], padLines(prices, MIN_PAGE2_LINES));
      if (cells[5]) setCellLines(xmlDoc, cells[5], padLines(amounts, MIN_PAGE2_LINES));
    }
    if (rows[2]) {
      const totalCells = getRowCells(rows[2]);
      // Total cell in merged row 2 (usually index 1 because cols 0..4 are merged, or index 5 if unmerged)
      const amountCell = totalCells.find((c) => /[\d,]+\.\d{2}/.test(c.textContent || '')) || totalCells[totalCells.length - 2];
      if (amountCell) setCellLines(xmlDoc, amountCell, [formatMoney(total)]);
    }
  }

  if (tables[3]) {
    const rows = getTableRows(tables[3]);
    if (rows[2]) {
      const cells = getRowCells(rows[2]);
      if (cells[0]) setCellLines(xmlDoc, cells[0], [String(day), '', '']);
      if (cells[2]) setCellLines(xmlDoc, cells[2], padLines(names, MIN_REPORT_LINES));
      if (cells[3]) setCellLines(xmlDoc, cells[3], padLines(quantities, MIN_REPORT_LINES));
      if (cells[4]) setCellLines(xmlDoc, cells[4], padLines(units, MIN_REPORT_LINES));
      if (cells[5]) setCellLines(xmlDoc, cells[5], padLines(prices, MIN_REPORT_LINES));
      if (cells[6]) setCellLines(xmlDoc, cells[6], padLines(amounts, MIN_REPORT_LINES));
    }
    // Rows 3..6 summary cells (last cell in each merged row)
    const summaryVals = [formatMoney(total), formatMoney(avg), formatMoney(total), formatMoney(avg)];
    for (let offset = 0; offset < 4; offset++) {
      const r = rows[3 + offset];
      if (!r) continue;
      const cells = getRowCells(r);
      const targetCell = cells[cells.length - 1];
      if (targetCell) setCellLines(xmlDoc, targetCell, [summaryVals[offset]]);
    }
  }

  // 5. Update Table 4 (Payment Certificate dynamic rows)
  if (tables[4]) {
    const tbl = tables[4];
    let rows = getTableRows(tbl);
    const totalRow = rows[rows.length - 1];
    const templateRow = rows[1];
    let available = rows.length - 2;
    while (available < ingredients.length) {
      tbl.insertBefore(templateRow.cloneNode(true), totalRow);
      available++;
    }
    rows = getTableRows(tbl);
    const totalIdx = rows.length - 1;
    const aligns = ['center', 'left', 'left', 'center', 'center', 'center'];

    for (let idx = 1; idx < totalIdx; idx++) {
      const cells = getRowCells(rows[idx]);
      const item = ingredients[idx - 1];
      const vals = item
        ? [String(idx), item.name, item.qtyUnit, formatMoney(item.price), formatMoney(item.amount), item.note]
        : ['', '', '', '', '', ''];
      for (let c = 0; c < Math.min(cells.length, vals.length); c++) {
        setCellLines(xmlDoc, cells[c], [vals[c]], { bold: false, align: aligns[c] });
      }
    }

    const totalCells = getRowCells(rows[totalIdx]);
    if (totalCells[0]) setCellLines(xmlDoc, totalCells[0], ['รวมเงิน'], { bold: true, align: 'center' });
    const sumCell = totalCells.find((c) => /[\d,]+\.\d{2}/.test(c.textContent || '')) || totalCells[totalCells.length - 2];
    if (sumCell) setCellLines(xmlDoc, sumCell, [formatMoney(total)], { bold: true, align: 'center' });
  }

  // 6. Polish spacing, signature alignment, and page break before "หมายเหตุ"
  const centerParagraphClean = (p, { spaceBefore = null, sizeHalfPt = null } = {}) => {
    const tNodes = descendants(p, 't');
    if (tNodes.length) {
      const cleaned = tNodes.map((t) => t.textContent || '').join('').trim();
      tNodes[0].textContent = cleaned;
      for (let i = 1; i < tNodes.length; i++) tNodes[i].textContent = '';
    }
    // Explicitly disable bold on all runs of centered signature/name/date lines, and apply exact pt size if specified
    for (const r of directChildren(p, 'r')) {
      forceRunNotBold(r);
      if (sizeHalfPt) {
        const rPr = getOrCreateChild(xmlDoc, r, 'rPr', true);
        const sz = getOrCreateChild(xmlDoc, rPr, 'sz');
        sz.setAttributeNS(W_NS, 'w:val', sizeHalfPt);
        const szCs = getOrCreateChild(xmlDoc, rPr, 'szCs');
        szCs.setAttributeNS(W_NS, 'w:val', sizeHalfPt);
      }
    }
    const pPr = getOrCreateChild(xmlDoc, p, 'pPr', true);
    const jc = getOrCreateChild(xmlDoc, pPr, 'jc');
    jc.setAttributeNS(W_NS, 'w:val', 'center');
    if (spaceBefore !== null) {
      const sp = getOrCreateChild(xmlDoc, pPr, 'spacing');
      sp.setAttributeNS(W_NS, 'w:before', String(spaceBefore));
    }
  };

  for (const p of topParagraphs) {
    const txt = getParagraphText(p).trim();
    if (txt.includes('หมายเหตุ')) {
      const pPr = getOrCreateChild(xmlDoc, p, 'pPr', true);
      getOrCreateChild(xmlDoc, pPr, 'pageBreakBefore');
    }
    if (/\.{35,}\s*(?:ผู้จัดทำรายการ|ผู้จ่ายเงิน|ผู้จัดทำรายงาน)/.test(txt)) {
      replaceTextSpan(p, /\.{35,}/g, '....................................');
    }
    // Page 5: add 1 blank line after Table 4 before "รวมทั้งสิ้น", and 1 blank line before "ลงชื่อ..."
    if (txt.startsWith('รวมทั้งสิ้น')) {
      const pPr = getOrCreateChild(xmlDoc, p, 'pPr', true);
      const sp = getOrCreateChild(xmlDoc, pPr, 'spacing');
      sp.setAttributeNS(W_NS, 'w:before', '240');
    }
    if (/^ลงชื่อ\.{10,}/.test(txt)) {
      const pPr = getOrCreateChild(xmlDoc, p, 'pPr', true);
      const sp = getOrCreateChild(xmlDoc, pPr, 'spacing');
      sp.setAttributeNS(W_NS, 'w:before', '240');
    }
  }

  // Center-align all signature blocks in Table 0 (Rows 4, 9, 10) at 14pt (28 half-pt) cleanly
  if (tables[0]) {
    const t0Rows = getTableRows(tables[0]);
    for (const rIdx of [4, 9, 10]) {
      if (!t0Rows[rIdx]) continue;
      for (const cell of getRowCells(t0Rows[rIdx])) {
        for (const p of directChildren(cell, 'p')) {
          const txt = getParagraphText(p).trim();
          if (!txt) continue;
          if (
            txt.startsWith('(ลงชื่อ)') ||
            txt.startsWith('ลงชื่อ') ||
            /^\([^)]+\)$/.test(txt) ||
            txt.startsWith('วันที่ ')
          ) {
            centerParagraphClean(p, { sizeHalfPt: '28' });
          }
        }
      }
    }
  }

  // 7. Widen menu & ingredient columns so Thai menu words ("ไข่เจียวทรงเครื่อง", "ผลไม้ตามฤดูกาล") never break mid-word
  if (tables[1]) setTableColumnWidths(xmlDoc, tables[1], [460, 2300, 4200, 2100]);
  if (tables[2]) setTableColumnWidths(xmlDoc, tables[2], [380, 1900, 2950, 1380, 1080, 1220, 590]);
  if (tables[3]) setTableColumnWidths(xmlDoc, tables[3], [480, 1950, 2750, 960, 980, 1130, 1250]);
  if (tables[4]) setTableColumnWidths(xmlDoc, tables[4], [620, 3430, 1850, 1150, 1200, 817]);

  const outXml = new XMLSerializer().serializeToString(xmlDoc);
  zip.file('word/document.xml', outXml);
  return zip.generateAsync({ type: 'uint8array' });
}

export async function buildMergedPeriodDocxBytes(templateArrayBuffer, records, config = {}) {
  const monthIdx = Object.fromEntries(THAI_MONTHS.map((m, i) => [m, i + 1]));
  const sorted = [...records].sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    if ((monthIdx[a.month] || 0) !== (monthIdx[b.month] || 0)) return (monthIdx[a.month] || 0) - (monthIdx[b.month] || 0);
    return a.day - b.day;
  });
  if (!sorted.length) throw new Error('ไม่มีเอกสารในงวดนี้');

  const { DOMParser, XMLSerializer } = await getXmlCodec();

  // Start from the first day's generated .docx so all styles, margins, fonts & relationships are 100% preserved
  const firstBytes = await generateDocxBytes(templateArrayBuffer, sorted[0], config);
  if (sorted.length === 1) return firstBytes;

  const masterZip = await JSZip.loadAsync(firstBytes);
  const masterXmlStr = await masterZip.file('word/document.xml').async('string');
  const masterDoc = new DOMParser().parseFromString(masterXmlStr, 'application/xml');
  const masterBody = descendants(masterDoc, 'body')[0];
  const masterSectPr = directChildren(masterBody, 'sectPr')[0] || null;

  for (let i = 1; i < sorted.length; i++) {
    const dayBytes = await generateDocxBytes(templateArrayBuffer, sorted[i], config);
    const dayZip = await JSZip.loadAsync(dayBytes);
    const dayXmlStr = await dayZip.file('word/document.xml').async('string');
    const dayDoc = new DOMParser().parseFromString(dayXmlStr, 'application/xml');
    const dayBody = descendants(dayDoc, 'body')[0];

    // Insert clean page break before the next day
    const pbP = masterDoc.createElementNS(W_NS, 'w:p');
    const pbR = masterDoc.createElementNS(W_NS, 'w:r');
    const pbBr = masterDoc.createElementNS(W_NS, 'w:br');
    pbBr.setAttributeNS(W_NS, 'w:type', 'page');
    pbR.appendChild(pbBr);
    pbP.appendChild(pbR);
    if (masterSectPr) masterBody.insertBefore(pbP, masterSectPr);
    else masterBody.appendChild(pbP);

    // Append every child element of dayBody except its sectPr
    for (let node = dayBody.firstChild; node; node = node.nextSibling) {
      if (node.nodeType === 1 && node.localName === 'sectPr') continue;
      const imported = masterDoc.importNode ? masterDoc.importNode(node, true) : node.cloneNode(true);
      if (masterSectPr) masterBody.insertBefore(imported, masterSectPr);
      else masterBody.appendChild(imported);
    }
  }

  const mergedXml = new XMLSerializer().serializeToString(masterDoc);
  masterZip.file('word/document.xml', mergedXml);
  return masterZip.generateAsync({ type: 'uint8array' });
}

export async function buildPeriodZipBytes(templateArrayBuffer, records, config = {}) {
  const monthIdx = Object.fromEntries(THAI_MONTHS.map((m, i) => [m, i + 1]));
  const sorted = [...records].sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    if ((monthIdx[a.month] || 0) !== (monthIdx[b.month] || 0)) return (monthIdx[a.month] || 0) - (monthIdx[b.month] || 0);
    return a.day - b.day;
  });

  const outZip = new JSZip();
  for (const rec of sorted) {
    const bytes = await generateDocxBytes(templateArrayBuffer, rec, config);
    const filename = buildOutputFilename(rec.day, rec.month, rec.year, rec.doc_code, 'docx');
    outZip.file(filename, bytes);
  }
  return outZip.generateAsync({ type: 'uint8array' });
}
