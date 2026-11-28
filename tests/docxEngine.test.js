import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { generateDocxBytes, buildPeriodZipBytes } from '../src/lib/docxEngine.js';
import { DEFAULT_CONFIG } from '../src/data/defaultConfig.js';
import { DEFAULT_MENUS } from '../src/data/defaultMenus.js';
import { scaleAndBalanceMenu } from '../src/lib/autoBalance.js';

const TEMPLATE_PATH = path.resolve(process.cwd(), 'public/template.docx');

async function extractXmlText(docxBytes) {
  const zip = await JSZip.loadAsync(docxBytes);
  const xml = await zip.file('word/document.xml').async('string');
  return xml;
}

describe('docxEngine', () => {
  it('replaces dates, doc code, 2-space amount, student count, officers, and all 5 tables', async () => {
    const templateBuf = fs.readFileSync(TEMPLATE_PATH);
    const balanced = scaleAndBalanceMenu(DEFAULT_MENUS[0].items, 55, 27);
    const config = {
      ...DEFAULT_CONFIG,
      inspector_chairman: 'นางสาวทดสอบ ตรวจรับดี',
    };

    const outBytes = await generateDocxBytes(
      templateBuf,
      {
        day: 20,
        month: 'มิถุนายน',
        year: 2569,
        doc_code: '105/2569',
        students: 55,
        menu: DEFAULT_MENUS[0].name,
        ingredients: balanced.items,
      },
      config
    );

    const xml = await extractXmlText(outBytes);
    const plain = xml.replace(/<[^>]+>/g, '');

    expect(plain).not.toContain('1,701');
    expect(plain).not.toContain('1,728');
    expect(plain).not.toMatch(/จำนวน\s+63\s+คน/);

    expect(plain).toContain('วันที่ 20 มิถุนายน พ.ศ. 2569');
    expect(plain).toContain('(บค.105/2569)');
    expect(plain).toContain('1,485');
    expect(plain).toContain('(หนึ่งพันสี่ร้อยแปดสิบห้าบาทถ้วน)');
    expect(plain).toMatch(/จำนวน\s+55\s+คน/);
    expect(plain).toContain('นางสาวทดสอบ ตรวจรับดี');
  });

  it('keeps satang in numeric amount and Thai baht text when total has .50', async () => {
    const templateBuf = fs.readFileSync(TEMPLATE_PATH);
    const items = [
      { name: 'ข้าวสาร', qty: '5', unit: 'กิโลกรัม', price: 50, note: '' },
      { name: 'เนื้อหมูสันนอก', qty: '1', unit: 'กิโลกรัม', price: 1424.5, note: '' },
    ];
    const outBytes = await generateDocxBytes(
      templateBuf,
      {
        day: 21,
        month: 'มิถุนายน',
        year: 2569,
        doc_code: '106/2569',
        students: 62,
        menu: 'ข้าวสวย | หมูทอด',
        ingredients: items,
      },
      DEFAULT_CONFIG
    );
    const plain = (await extractXmlText(outBytes)).replace(/<[^>]+>/g, '');
    expect(plain).toContain('1,674.50');
    expect(plain).toContain('(หนึ่งพันหกร้อยเจ็ดสิบสี่บาทห้าสิบสตางค์)');
  });

  it('bundles multiple days across months into a period ZIP', async () => {
    const templateBuf = fs.readFileSync(TEMPLATE_PATH);
    const baseItems = DEFAULT_MENUS[0].items;
    const zipBytes = await buildPeriodZipBytes(
      templateBuf,
      [
        { day: 2, month: 'มิถุนายน', year: 2569, doc_code: '102/2569', students: 62, menu: DEFAULT_MENUS[0].name, ingredients: baseItems },
        { day: 30, month: 'พฤษภาคม', year: 2569, doc_code: '101/2569', students: 62, menu: DEFAULT_MENUS[1].name, ingredients: DEFAULT_MENUS[1].items },
      ],
      DEFAULT_CONFIG
    );
    const zip = await JSZip.loadAsync(zipBytes);
    const names = Object.keys(zip.files).sort();
    expect(names).toEqual([
      '2 มิถุนายน 2569- 102-2569.docx',
      '30 พฤษภาคม 2569- 101-2569.docx',
    ]);
  });
});
