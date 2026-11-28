import { describe, it, expect } from 'vitest';
import { DEFAULT_MENUS } from '../src/data/defaultMenus.js';
import { MARKET_PRICES, getScaleType } from '../src/data/marketPrices.js';
import { scaleAndBalanceMenu, rebalanceCurrentItems } from '../src/lib/autoBalance.js';
import { round2, parseNum } from '../src/lib/money.js';

describe('autoBalance engine (50-75 students, zero remainder)', () => {
  it('balances ALL 24 menus across ALL student counts 50..75 (624 cases) with 0.00 remainder', () => {
    let checked = 0;
    for (const menu of DEFAULT_MENUS) {
      for (let students = 50; students <= 75; students++) {
        const res = scaleAndBalanceMenu(menu.items, students, 27, MARKET_PRICES);
        const target = round2(students * 27);
        const recomputed = round2(
          res.items.reduce((sum, it) => sum + round2(parseNum(it.qty) * parseNum(it.price)), 0)
        );

        expect(res.target, `${menu.name} @ ${students}`).toBe(target);
        expect(res.total, `${menu.name} @ ${students}`).toBe(target);
        expect(recomputed, `${menu.name} @ ${students} recomputed`).toBe(target);
        expect(res.diff, `${menu.name} @ ${students} diff`).toBe(0);

        for (const it of res.items) {
          const q = parseNum(it.qty);
          const p = parseNum(it.price);
          expect(q, `${menu.name} ${it.name} qty > 0`).toBeGreaterThan(0);
          expect(p, `${menu.name} ${it.name} price > 0`).toBeGreaterThan(0);

          const st = getScaleType(it.unit);
          if (st === 'fixed' || st === 'discrete') {
            expect(Number.isInteger(q), `${menu.name} ${it.name} (${it.unit}) must be integer, got ${q}`).toBe(true);
          }
          // Price and line amount must be whole integer baht (NO satang!)
          expect(Number.isInteger(p), `${menu.name} ${it.name} price ${p} must be whole baht`).toBe(true);
          expect(Number.isInteger(round2(q * p)), `${menu.name} ${it.name} amount ${q * p} must be whole baht`).toBe(true);
        }
        checked++;
      }
    }
    expect(checked).toBe(DEFAULT_MENUS.length * 26);
  });

  it('rebalances user-edited items back to exact 0.00 remainder', () => {
    const edited = DEFAULT_MENUS[0].items.map((it) => ({ ...it }));
    edited[0].price = edited[0].price + 7; // intentionally off budget
    const res = rebalanceCurrentItems(edited, 62 * 27, MARKET_PRICES);
    expect(res.diff).toBe(0);
    expect(res.total).toBe(1674);
  });
});
