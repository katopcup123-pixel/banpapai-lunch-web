import { parseNum, round2, trimNumber, calcItemsTotal } from './money.js';
import { MARKET_PRICES, getScaleType } from '../data/marketPrices.js';

const FRUIT_KEYWORDS = ['ฝรั่ง', 'แตงโม', 'ส้ม', 'กล้วย', 'แก้วมังกร', 'มันแกว', 'แคนตาลูป', 'ผลไม้', 'แอปเปิล', 'องุ่น', 'ฟักทอง', 'ถั่วเขียว', 'สาคู', 'เผือก'];
const MEAT_KEYWORDS = ['เนื้อหมู', 'หมูสับ', 'หมู', 'อกไก่', 'เนื้อไก่', 'ไก่', 'ปลานิล', 'ตับหมู', 'ตับไก่', 'ลูกชิ้น'];
const VEG_KEYWORDS = ['ฟักเขียว', 'ฟักทอง', 'คะน้า', 'ผักบุ้ง', 'กะหล่ำ', 'แตงกวา', 'ถั่วฝักยาว', 'แครอท', 'ผักกาด', 'หัวผักกาด', 'มะเขือ', 'ถั่วงอก', 'ตำลึง', 'ผัก'];
const SEASONING_KEYWORDS = ['น้ำปลา', 'ซีอิ๊ว', 'ซอส', 'น้ำมัน', 'น้ำตาล', 'เกลือ', 'น้ำส้ม', 'พริกป่น', 'ผง', 'กะทิ', 'มะขาม', 'กะปิ'];

function snapWholeBaht(price) {
  return Math.max(1, Math.round(price));
}

function snapWeight(qty, step = 0.25) {
  return Math.max(step, Math.round(qty / step) * step);
}

function isWholeInt(n) {
  return Math.abs(n - Math.round(n)) < 1e-6;
}

function priorityScore(item) {
  const name = item.name || '';
  if (FRUIT_KEYWORDS.some((k) => name.includes(k))) return 1;
  if (MEAT_KEYWORDS.some((k) => name.includes(k))) return 2;
  if (VEG_KEYWORDS.some((k) => name.includes(k))) return 3;
  if (name.includes('ข้าวสาร') || name.includes('เส้น')) return 5;
  return 4;
}

function isSeasoning(item) {
  const name = item.name || '';
  return getScaleType(item.unit) === 'fixed' || SEASONING_KEYWORDS.some((k) => name.includes(k));
}

function getBounds(item, marketPrices) {
  const ref = marketPrices?.[item.name];
  if (ref) {
    return {
      min: Math.max(1, Math.round(ref.min)),
      max: Math.max(Math.round(ref.min) + 2, Math.round(ref.max)),
    };
  }
  const p = snapWholeBaht(parseNum(item.price) || 10);
  return {
    min: Math.max(1, Math.round(p * 0.75)),
    max: Math.max(p + 5, Math.round(p * 1.3)),
  };
}

// Ensure EVERY unit price is a whole integer baht AND every line amount (qty * price) is a whole integer baht
function ensureWholeBahtLines(items) {
  for (const it of items) {
    it.price = snapWholeBaht(it.price);
    const amt = round2(it.qty * it.price);
    if (!isWholeInt(amt)) {
      const st = getScaleType(it.unit);
      if (st === 'weight') {
        // Snap qty to 0.5 kg and make price even if needed, or snap qty to integer
        const qHalf = snapWeight(it.qty, 0.5);
        if (isWholeInt(round2(qHalf * it.price))) {
          it.qty = qHalf;
        } else if (isWholeInt(round2(qHalf * (it.price + 1)))) {
          it.qty = qHalf;
          it.price = it.price + 1;
        } else {
          it.qty = Math.max(1, Math.round(it.qty));
        }
      }
    }
  }
}

function solveZeroRemainder(workingItems, target, marketPrices) {
  ensureWholeBahtLines(workingItems);
  let relaxedPriceWarning = false;

  const weightCandidates = workingItems
    .filter((it) => getScaleType(it.unit) === 'weight' && !it.name.includes('เกลือ') && !it.name.includes('กระเทียม'))
    .sort((a, b) => priorityScore(a) - priorityScore(b));

  // Pass 1: Coarse quantity adjustment (0.25 or 0.5 kg steps that keep line amount a whole integer baht)
  for (let iter = 0; iter < 60; iter++) {
    const diff = round2(target - calcItemsTotal(workingItems));
    if (Math.abs(diff) < 1e-6) break;

    let bestMove = null;
    for (const it of weightCandidates) {
      const step = isWholeInt(round2(0.25 * it.price)) ? 0.25 : isWholeInt(round2(0.5 * it.price)) ? 0.5 : 1;
      const dir = diff > 0 ? 1 : -1;
      const nextQty = round2(it.qty + dir * step);
      if (nextQty < step) continue;
      const delta = round2((nextQty - it.qty) * it.price);
      const nextAbsDiff = Math.abs(round2(diff - delta));
      if (nextAbsDiff < Math.abs(diff) - 1e-6) {
        if (!bestMove || nextAbsDiff < bestMove.nextAbsDiff) {
          bestMove = { it, nextQty, nextAbsDiff };
        }
      }
    }
    if (!bestMove) break;
    bestMove.it.qty = bestMove.nextQty;
  }

  // Pass 2: Fine weight adjustment (0.1 kg steps when price is multiple of 10 -> clean integer baht delta)
  for (let iter = 0; iter < 30; iter++) {
    const diff = round2(target - calcItemsTotal(workingItems));
    if (Math.abs(diff) < 1e-6) break;

    let bestMove = null;
    for (const it of weightCandidates) {
      if (!isWholeInt(round2(0.1 * it.price))) continue;
      const dir = diff > 0 ? 1 : -1;
      const nextQty = round2(it.qty + dir * 0.1);
      if (nextQty < 0.2) continue;
      const delta = round2((nextQty - it.qty) * it.price);
      const nextAbsDiff = Math.abs(round2(diff - delta));
      if (nextAbsDiff < Math.abs(diff) - 1e-6) {
        if (!bestMove || nextAbsDiff < bestMove.nextAbsDiff) {
          bestMove = { it, nextQty, nextAbsDiff };
        }
      }
    }
    if (!bestMove) break;
    bestMove.it.qty = bestMove.nextQty;
  }

  // Pass 3: Distribute small ±1 / ±2 whole-baht adjustments across seasonings & qty=1 items!
  let diff = Math.round(target - calcItemsTotal(workingItems));
  if (diff !== 0) {
    // Prefer seasonings with qty=1 first (e.g. น้ำปลา, ซีอิ๊วขาว, ซอส, น้ำมัน, น้ำตาล), then any qty=1 item
    const unitOneItems = workingItems
      .filter((it) => Math.abs(it.qty - 1) < 1e-6)
      .sort((a, b) => {
        const sa = isSeasoning(a) ? 0 : 1;
        const sb = isSeasoning(b) ? 0 : 1;
        if (sa !== sb) return sa - sb;
        return priorityScore(a) - priorityScore(b);
      });

    // Spread ±1 baht across multiple seasonings so no single bottle jumps weirdly!
    const spreadAdjust = (enforceBounds) => {
      let guard = 0;
      while (diff !== 0 && unitOneItems.length > 0 && guard < 200) {
        let moved = false;
        for (const it of unitOneItems) {
          if (diff === 0) break;
          const step = diff > 0 ? 1 : -1;
          const nextP = it.price + step;
          if (nextP < 1) continue;
          const { min, max } = getBounds(it, marketPrices);
          if (enforceBounds && (nextP < min || nextP > max)) continue;
          it.price = nextP;
          diff -= step;
          moved = true;
        }
        if (!moved) break;
        guard++;
      }
    };

    spreadAdjust(true);
    if (diff !== 0) {
      spreadAdjust(false);
      if (diff === 0) relaxedPriceWarning = true;
    }
  }

  // Pass 4: If still non-zero (e.g. no qty=1 item in menu), adjust whole-baht price on integer-qty item
  diff = Math.round(target - calcItemsTotal(workingItems));
  if (diff !== 0) {
    for (const it of workingItems) {
      if (isWholeInt(it.qty) && diff % it.qty === 0) {
        const nextP = it.price + diff / it.qty;
        if (nextP >= 1 && isWholeInt(nextP)) {
          it.price = nextP;
          diff = 0;
          relaxedPriceWarning = true;
          break;
        }
      }
    }
  }

  // Pass 5: Final guaranteed fallback — set one weight item qty=1 with whole-baht price
  diff = Math.round(target - calcItemsTotal(workingItems));
  if (diff !== 0 && workingItems.length > 0) {
    const anchor = weightCandidates[0] || workingItems[0];
    const othersSum = Math.round(calcItemsTotal(workingItems) - round2(anchor.qty * anchor.price));
    const needed = Math.round(target - othersSum);
    if (needed >= 1) {
      anchor.qty = 1;
      anchor.price = needed;
      relaxedPriceWarning = true;
    }
  }

  const finalItems = workingItems.map((it) => ({
    name: it.name,
    qty: trimNumber(it.qty),
    unit: it.unit,
    price: Math.round(it.price),
    note: it.note || '',
  }));

  const total = calcItemsTotal(finalItems);
  return {
    items: finalItems,
    total,
    target,
    diff: round2(target - total),
    relaxedPriceWarning,
  };
}

export function scaleAndBalanceMenu(
  baseItems,
  students,
  budgetPerStudent = 27,
  marketPrices = MARKET_PRICES,
  baseStudents = 62
) {
  const ratio = Math.max(1, parseNum(students)) / Math.max(1, parseNum(baseStudents));
  const target = round2(parseNum(students) * parseNum(budgetPerStudent));

  const working = (baseItems || []).map((it) => {
    const st = getScaleType(it.unit);
    const baseQty = Math.max(0.1, parseNum(it.qty));
    let qty;
    if (st === 'weight') {
      qty = snapWeight(baseQty * ratio, 0.25);
    } else if (st === 'discrete') {
      qty = Math.max(1, Math.round(baseQty * ratio));
    } else {
      qty = baseQty >= 2 ? Math.max(1, Math.round(baseQty * ratio)) : Math.max(1, Math.round(baseQty));
    }
    const price = snapWholeBaht(parseNum(it.price));
    return {
      name: String(it.name || '').trim(),
      qty,
      unit: String(it.unit || '').trim(),
      price,
      note: String(it.note || '').trim(),
    };
  });

  return solveZeroRemainder(working, target, marketPrices);
}

export function rebalanceCurrentItems(items, targetBudget, marketPrices = MARKET_PRICES) {
  const target = round2(targetBudget);
  const working = (items || []).map((it) => {
    const st = getScaleType(it.unit);
    const rawQty = Math.max(0.1, parseNum(it.qty));
    const qty = st === 'weight' ? rawQty : Math.max(1, Math.round(rawQty));
    return {
      name: String(it.name || '').trim(),
      qty,
      unit: String(it.unit || '').trim(),
      price: snapWholeBaht(parseNum(it.price)),
      note: String(it.note || '').trim(),
    };
  });
  return solveZeroRemainder(working, target, marketPrices);
}
