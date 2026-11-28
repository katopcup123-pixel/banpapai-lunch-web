export const THAI_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const INVALID_FILENAME_CHARS = /[<>:"/\\|?*]+/g;

export function parseNum(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const cleaned = String(value ?? '').trim().replace(/,/g, '');
  if (!cleaned) return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function round2(value) {
  return Math.round((parseNum(value) + Number.EPSILON) * 100) / 100;
}

export function formatMoney(value, decimals = true) {
  const n = decimals ? round2(value) : Math.round(parseNum(value));
  return n.toLocaleString('en-US', {
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  });
}

export function trimNumber(value) {
  const raw = String(value ?? '').trim().replace(/,/g, '');
  if (!raw) return '0';
  const n = Number(raw);
  if (!Number.isFinite(n)) return raw;
  if (Number.isInteger(n)) return String(n);
  return String(Number(n.toFixed(4)));
}

export function thaiNumber(n) {
  const digits = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
  const places = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน'];
  const num = Math.floor(Math.abs(n));
  if (num === 0) return digits[0];
  if (num >= 1_000_000) {
    const left = Math.floor(num / 1_000_000);
    const right = num % 1_000_000;
    const rightText = right === 0 ? '' : right === 1 ? 'เอ็ด' : thaiNumber(right);
    return thaiNumber(left) + 'ล้าน' + rightText;
  }
  const s = String(num);
  let text = '';
  for (let i = 0; i < s.length; i++) {
    const d = Number(s[i]);
    if (d === 0) continue;
    const pos = s.length - i - 1;
    if (pos === 1) {
      if (d === 1) text += 'สิบ';
      else if (d === 2) text += 'ยี่สิบ';
      else text += digits[d] + 'สิบ';
    } else if (pos === 0 && d === 1 && s.length > 1) {
      text += 'เอ็ด';
    } else {
      text += digits[d] + places[pos];
    }
  }
  return text;
}

export function thaiBahtText(value) {
  const total = round2(value);
  const baht = Math.floor(total);
  const satang = Math.round((total - baht) * 100);
  let result = thaiNumber(baht) + 'บาท';
  if (satang > 0) {
    result += thaiNumber(satang) + 'สตางค์';
  } else {
    result += 'ถ้วน';
  }
  return result;
}

export function docCodeForFilename(docCode) {
  let text = String(docCode ?? '').trim();
  if (text.startsWith('บค.')) text = text.slice(3).trim();
  text = text.replace(INVALID_FILENAME_CHARS, '-').replace(/^[ .-]+|[ .-]+$/g, '');
  return text || 'ไม่ระบุบค';
}

export function buildOutputFilename(day, month, year, docCode, ext = 'docx') {
  return `${Number(day)} ${String(month).trim()} ${Number(year)}- ${docCodeForFilename(docCode)}.${ext}`;
}

export function calcItemsTotal(items) {
  return round2(
    (items || []).reduce((sum, it) => sum + round2(parseNum(it.qty) * parseNum(it.price)), 0)
  );
}

export function nextDocCode(documents = [], year = 2570) {
  const y = Number(year) || 2570;
  let maxSeq = 0;
  for (const doc of documents || []) {
    const raw = String(doc?.doc_code || '').replace(/^บค\./, '').trim();
    const m = raw.match(/^(\d+)\s*\/\s*(\d{4})$/);
    if (m && Number(m[2]) === y) {
      maxSeq = Math.max(maxSeq, Number(m[1]));
    }
  }
  return `${String(maxSeq + 1).padStart(3, '0')}/${y}`;
}
