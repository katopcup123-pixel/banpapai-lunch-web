import { parseNum, round2, trimNumber, calcItemsTotal } from './money.js';
import { MARKET_PRICES, getScaleType } from '../data/marketPrices.js';

const FRUIT_KEYWORDS = ['ฝรั่ง', 'แตงโม', 'ส้ม', 'กล้วย', 'แก้วมังกร', 'มันแกว', 'ฟักทอง', 'ถั่วเขียว', 'สาคู', 'เผือก'];
const MEAT_KEYWORDS = ['เนื้อหมู', 'หมูสับ', 'หมู', 'อกไก่', 'เนื้อไก่', 'ไก่', 'ปลานิล', 'ตับหมู', 'ตับไก่', 'ลูกชิ้น'];
const VEG_KEYWORDS = ['ฟักเขียว', 'ฟักทอง', 'คะน้า', 'ผักบุ้ง', 'กะหล่ำ', 'แตงกวา', 'ถั่วฝักยาว', 'แครอท', 'ผักกาด', 'หัวผักกาด', 'มะเขือ', 'ถั่วงอก', 'ตำลึง'];

function snapPriceHalf(price) {
  return Math.max(1, Math.round(price * 2) / 2);
}

function snapWeight(qty, step = 0.25) {
  return Math.max(step, Math.round(qty / step) * step);
}

function isCleanHalfStep(n) {
  return Math.abs(n * 2 - Math.round(n * 2)) < 1e-6;
}

function priorityScore(item) {
  const name = item.name || '';
  if (FRUIT_KEYWORDS.some((k) => name.includes(k))) return 1;
  if (MEAT_KEYWORDS.some((k) => name.includes(k))) return 2;
  if (VEG_KEYWORDS.some((k) => name.includes(k))) return 3;
  if (name.includes('ข้าวสาร') || name.includes('เส้น')) return 5;
  return 4;
}

function getBounds(item, marketPrices) {
  const ref = marketPrices?.[item.name];
  if (ref) {
    return {
      min: Math.max(1, snapPriceHalf(ref.min)),
      max: Math.max(ref.min + 1, snapPriceHalf(ref.max)),
    };
  }
  const p = snapPriceHalf(parseNum(item.price) || 10);
  return {
    min: Math.max(1, Math.round(p * 0.75)),
    max: Math.max(p + 5, Math.round(p * 1.3)),
  };
}

function ensureHalfMultipleAmounts(items) {
  for (const it of items) {
    it.price = snapPriceHalf(it.price);
    const amt = round2(it.qty * it.price);
    if (!isCleanHalfStep(amt)) {
      const st = getScaleType(it.unit);
      if (st === 'weight') {
        // Make price whole integer if qty is 0.25/0.75, or snap qty to 0.5
        const wholeP = Math.max(1, Math.round(it.price));
        if (isCleanHalfStep(round2(it.qty * wholeP))) {
          it.price = wholeP;
        } else {
          it.qty = snapWeight(it.qty, 0.5);
          it.price = wholeP;
        }
      } else {
        it.price = Math.max(1, Math.round(it.price));
      }
    }
  }
}

function solveZeroRemainder(workingItems, target, marketPrices) {
  ensureHalfMultipleAmounts(workingItems);
  let relaxedPriceWarning = false;

  const weightCandidates = workingItems
    .filter((it) => getScaleType(it.unit) === 'weight' && !it.name.includes('เกลือ') && !it.name.includes('กระเทียม'))
    .sort((a, b) => priorityScore(a) - priorityScore(b));

  // Pass 1: Coarse quantity adjustment (0.25 kg steps, keeping amount a 0.50 multiple)
  for (let iter = 0; iter < 60; iter++) {
    const diff = round2(target - calcItemsTotal(workingItems));
    if (Math.abs(diff) < 1e-6) break;

    let bestMove = null;
    for (const it of weightCandidates) {
      const step = isCleanHalfStep(round2(0.25 * it.price)) ? 0.25 : 0.5;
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

  // Pass 2: Fine weight adjustment (0.1 kg steps when price is multiple of 5 so delta is clean 0.50 multiple)
  for (let iter = 0; iter < 30; iter++) {
    const diff = round2(target - calcItemsTotal(workingItems));
    if (Math.abs(diff) < 1e-6) break;

    let bestMove = null;
    for (const it of weightCandidates) {
      if (!isCleanHalfStep(round2(0.1 * it.price))) continue;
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

  // Pass 3: Exact single-item clean price adjustment (0.50 THB step) within market bounds
  let diff = round2(target - calcItemsTotal(workingItems));
  if (Math.abs(diff) >= 1e-6) {
    const sorted = [...workingItems].sort((a, b) => {
      const qa = a.qty === 1 ? 0 : a.qty === 2 ? 1 : 2;
      const qb = b.qty === 1 ? 0 : b.qty === 2 ? 1 : 2;
      if (qa !== qb) return qa - qb;
      return priorityScore(a) - priorityScore(b);
    });

    const tryPriceAdjust = (enforceBounds) => {
      for (const it of sorted) {
        const deltaPrice = diff / it.qty;
        const candidatePrice = round2(it.price + deltaPrice);
        if (candidatePrice < 1) continue;
        if (!isCleanHalfStep(candidatePrice)) continue;
        const { min, max } = getBounds(it, marketPrices);
        if (enforceBounds && (candidatePrice < min || candidatePrice > max)) continue;
        const testSum = round2(
          calcItemsTotal(workingItems) - round2(it.qty * it.price) + round2(it.qty * candidatePrice)
        );
        if (Math.abs(testSum - target) < 1e-6) {
          it.price = candidatePrice;
          return true;
        }
      }
      return false;
    };

    if (!tryPriceAdjust(true)) {
      if (tryPriceAdjust(false)) {
        relaxedPriceWarning = true;
      }
    }
  }

  // Pass 4: Two-item clean price adjustment if still non-zero (e.g., all qty > 1 and diff is odd)
  diff = round2(target - calcItemsTotal(workingItems));
  if (Math.abs(diff) >= 1e-6) {
    outer: for (let i = 0; i < workingItems.length; i++) {
      const a = workingItems[i];
      for (let stepA = -20; stepA <= 20; stepA++) {
        if (stepA === 0) continue;
        const newPa = round2(a.price + stepA * 0.5);
        if (newPa < 1) continue;
        const rem = round2(diff - round2(a.qty * newPa) + round2(a.qty * a.price));
        for (let j = 0; j < workingItems.length; j++) {
          if (i === j) continue;
          const b = workingItems[j];
          const newPb = round2(b.price + rem / b.qty);
          if (newPb < 1 || !isCleanHalfStep(newPb)) continue;
          const testSum = round2(
            calcItemsTotal(workingItems)
              - round2(a.qty * a.price) + round2(a.qty * newPa)
              - round2(b.qty * b.price) + round2(b.qty * newPb)
          );
          if (Math.abs(testSum - target) < 1e-6) {
            a.price = newPa;
            b.price = newPb;
            relaxedPriceWarning = true;
            break outer;
          }
        }
      }
    }
  }

  // Pass 5: Guaranteed fallback — set one weight item qty to 1 and solve exact 0.50 price
  diff = round2(target - calcItemsTotal(workingItems));
  if (Math.abs(diff) >= 1e-6 && workingItems.length > 0) {
    const anchor = weightCandidates[0] || workingItems[0];
    const othersSum = round2(calcItemsTotal(workingItems) - round2(anchor.qty * anchor.price));
    const needed = round2(target - othersSum);
    if (needed >= 1 && isCleanHalfStep(needed)) {
      anchor.qty = 1;
      anchor.price = needed;
      relaxedPriceWarning = true;
    }
  }

  const finalItems = workingItems.map((it) => ({
    name: it.name,
    qty: trimNumber(it.qty),
    unit: it.unit,
    price: round2(it.price),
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
      // fixed: keep integer >= 1 (scale only if baseQty >= 2)
      qty = baseQty >= 2 ? Math.max(1, Math.round(baseQty * ratio)) : Math.max(1, Math.round(baseQty));
    }
    const price = snapPriceHalf(parseNum(it.price));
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
      price: snapPriceHalf(parseNum(it.price)),
      note: String(it.note || '').trim(),
    };
  });
  return solveZeroRemainder(working, target, marketPrices);
}
