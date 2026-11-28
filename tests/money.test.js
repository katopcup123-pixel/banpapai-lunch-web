import { describe, it, expect } from 'vitest';
import {
  THAI_MONTHS,
  parseNum,
  round2,
  formatMoney,
  trimNumber,
  thaiBahtText,
  buildOutputFilename,
  nextDocCode,
} from '../src/lib/money.js';

describe('money utilities', () => {
  it('exposes 12 Thai months', () => {
    expect(THAI_MONTHS).toHaveLength(12);
    expect(THAI_MONTHS[4]).toBe('พฤษภาคม');
  });

  it('parses numbers and rounds to 2 decimals', () => {
    expect(parseNum('1,674.50')).toBe(1674.5);
    expect(parseNum('')).toBe(0);
    expect(round2(1674.005)).toBe(1674.01);
  });

  it('formats money and trims trailing zeros', () => {
    expect(formatMoney(1674)).toBe('1,674.00');
    expect(formatMoney(1674, false)).toBe('1,674');
    expect(trimNumber('5.00')).toBe('5');
    expect(trimNumber('1.950')).toBe('1.95');
  });

  it('converts amounts to Thai baht text accurately', () => {
    expect(thaiBahtText(0)).toBe('ศูนย์บาทถ้วน');
    expect(thaiBahtText(1674)).toBe('หนึ่งพันหกร้อยเจ็ดสิบสี่บาทถ้วน');
    expect(thaiBahtText(1674.5)).toBe('หนึ่งพันหกร้อยเจ็ดสิบสี่บาทห้าสิบสตางค์');
    expect(thaiBahtText(21)).toBe('ยี่สิบเอ็ดบาทถ้วน');
    expect(thaiBahtText(1000001)).toBe('หนึ่งล้านเอ็ดบาทถ้วน');
  });

  it('builds safe output filenames replacing slashes in doc code', () => {
    expect(buildOutputFilename(15, 'พฤษภาคม', 2569, '101/2569')).toBe('15 พฤษภาคม 2569- 101-2569.docx');
    expect(buildOutputFilename(15, 'พฤษภาคม', 2569, 'บค.101/2569', 'pdf')).toBe('15 พฤษภาคม 2569- 101-2569.pdf');
  });

  it('auto-numbers doc code starting at 001/2570', () => {
    expect(nextDocCode([], 2570)).toBe('001/2570');
    expect(nextDocCode([{ doc_code: '001/2570' }, { doc_code: '002/2570' }], 2570)).toBe('003/2570');
    expect(nextDocCode([{ doc_code: '101/2569' }], 2570)).toBe('001/2570');
  });
});
