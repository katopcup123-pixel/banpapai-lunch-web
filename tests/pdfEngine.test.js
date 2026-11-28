import { describe, it, expect } from 'vitest';
import { renderDailyPrintHtml, renderPeriodPrintHtml } from '../src/lib/pdfEngine.js';
import { DEFAULT_CONFIG } from '../src/data/defaultConfig.js';
import { DEFAULT_MENUS } from '../src/data/defaultMenus.js';

describe('pdfEngine', () => {
  it('renders 5-section daily print HTML with student count, baht text, and officers', () => {
    const html = renderDailyPrintHtml(
      {
        day: 15,
        month: 'พฤษภาคม',
        year: 2569,
        doc_code: '101/2569',
        students: 64,
        menu: DEFAULT_MENUS[0].name,
        ingredients: DEFAULT_MENUS[0].items,
      },
      DEFAULT_CONFIG
    );
    expect(html).toContain('ส่วนที่ 1');
    expect(html).toContain('ส่วนที่ 3');
    expect(html).toContain('ใบรับรายงานวัตถุดิบและปริมาณการจัดซื้อ');
    expect(html).toContain('ใบรับรองการจ่ายเงิน');
    expect(html).toContain('64');
    expect(html).toContain('1,728');
    expect(html).toContain('หนึ่งพันเจ็ดร้อยยี่สิบแปดบาทถ้วน');
    expect(html).toContain(DEFAULT_CONFIG.director_name);
    expect(html).toContain(DEFAULT_CONFIG.inspector_chairman);
  });

  it('renders period cover sheet sorted chronologically with period total', () => {
    const rec1 = { day: 2, month: 'มิถุนายน', year: 2569, doc_code: '102/2569', students: 64, menu: DEFAULT_MENUS[1].name, ingredients: DEFAULT_MENUS[1].items };
    const rec2 = { day: 30, month: 'พฤษภาคม', year: 2569, doc_code: '101/2569', students: 64, menu: DEFAULT_MENUS[0].name, ingredients: DEFAULT_MENUS[0].items };
    const html = renderPeriodPrintHtml(1, [rec1, rec2], DEFAULT_CONFIG);
    expect(html).toContain('สรุปรายงานการจัดซื้ออาหารกลางวัน ประจำงวดที่ 1');
    expect(html).toContain('3,456.00');
    expect(html.indexOf('30 พฤษภาคม 2569')).toBeLessThan(html.indexOf('2 มิถุนายน 2569'));
  });
});
