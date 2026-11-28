# เว็บแอปจัดทำเอกสารอาหารกลางวัน โรงเรียนบ้านป่าไผ่ — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** สร้างเว็บแอปจัดทำเอกสารอาหารกลางวันออนไลน์ (UI โทนมืด-ส้มแบบ POS) ที่ปรับปริมาณวัตถุดิบตามจำนวนนักเรียน 50–75 คนอิงราคาตลาดกลางไทยโดยเงินห้ามเหลือ (`0.00 บาท`), ออกไฟล์ Word (`.docx`) และ PDF ได้ทั้งรายวัน/รายงวด, เก็บไฟล์ลง Google Drive, แยกสิทธิ์ครู/ผอ. ด้วยรหัส PIN, และพร้อมอัปขึ้น GitHub + Auto-Deploy บน Netlify/GitHub Pages

**Architecture:** Static SPA (Vite + Vanilla JS/HTML/CSS) รันการคำนวณงบ การแก้ `template.docx` (ด้วย `JSZip` + XML) และการสร้าง PDF ฝั่งเบราว์เซอร์ 100% เพื่อเปิดใช้งานได้ทันทีโดยไม่มีเซิร์ฟเวอร์หลับ ใช้ Firebase Firestore ซิงก์ข้อมูลระหว่างครูกับ ผอ. (พร้อม LocalStorage fallback สำหรับทดสอบทันที) และส่งไฟล์ `.docx`/`.pdf` เข้า Google Drive ผ่าน Google Apps Script Bridge (`gas/Code.gs`)

**Tech Stack:** Vite, Vanilla JS (ESM), Vitest, `jszip`, `html2pdf.js`, `@xmldom/xmldom` (dev/test), Firebase SDK v10 (modular Firestore), Google Apps Script (`Code.gs`), Netlify / GitHub Pages

**Spec:** [design_spec.md](file:///C:/Users/User/.gemini/antigravity/brain/e570a4c2-bce0-4882-b842-2ee0c12875ce/design_spec.md)  
**Target Directory:** `C:\Users\User\.gemini\antigravity\scratch\banpapai-lunch-web`

---

## Global Constraints

- จำนวนนักเรียนเลือกได้ `50..75` คน (ค่าเริ่มต้น `62` คน), ค่าหัวเริ่มต้น `27` บาท/คน/วัน (แก้ได้)
- ยอดวัตถุดิบหลัง Auto-Balance ต้องเท่ากับ `students × budget_per_student` เป๊ะ (`diff === 0.00`) ห้ามเหลือและห้ามเกิน
- ราคาต่อหน่วยที่ระบบปรับต้องเป็นจำนวนเต็มบาทหรือลงท้าย `.50` เท่านั้น ห้ามเกิดเศษสตางค์ประหลาด (เช่น `38.37`)
- หน่วยนับแบบขวด/ถุง/ห่อ/กล่อง (`fixed`) และนับชิ้น (`discrete`) ต้องเป็นจำนวนเต็ม `>= 1` เสมอ ห้ามมีทศนิยม
- ไฟล์ `.docx` ต้องแก้บั๊กเดิมครบ: ยอดเงินหน้า 1 ที่มีช่องว่าง 2 เคาะ (`จำนวน  1,701   บาท`), จำนวนนักเรียน `P[18]` (`จำนวน  63  คน`), คำอ่านบาท/สตางค์, ยอดรวม `Table[2]`, แทรกแถว `Table[4]` ก่อนแถวรวม, และรายชื่อเจ้าหน้าที่ครบทุกตำแหน่งรวม `inspector_chairman`
- โครงสร้างโฟลเดอร์ Google Drive: `อาหารกลางวันโรงเรียนบ้านป่าไผ่ / ปี <พ.ศ.> / งวดที่ <period>`
- แยกบทบาทด้วยรหัส PIN 4–6 หลัก (เก็บ SHA-256 hash): `ครูผู้จัดทำ` (อ่าน/เขียน/ตั้งค่า) และ `ผอ.` (ดู/ดาวน์โหลด/ติ๊กตรวจแล้ว)
- เครื่องนี้ใช้ `npm.cmd` แทน `npm` ใน PowerShell เนื่องจาก ExecutionPolicy; โค้ดเป็น Vanilla JS (ตามแนวทาง `ponytail` ไม่เพิ่มเฟรมเวิร์กหนักโดยไม่จำเป็น)

## Review Focus

1. **624 คู่ทดสอบ (24 เมนู × 50–75 คน):** ทุกเมนูในฐานข้อมูลเมื่อปรับเป็นจำนวนนักเรียนใดๆ ในช่วง `50..75` คน ต้องปิดยอดเหลือ `0.00` บาทเป๊ะ โดยไม่มีหน่วย `ขวด`/`ถุง`/`ห่อ`/`กล่อง` เป็นทศนิยม และไม่มีราคาทศนิยมประหลาด → *ทดสอบใน Task 2 (`tests/autoBalance.test.js`)*
2. **ยอดเงินที่มีเศษสตางค์ (เช่น `1,674.50` บาท):** ตัวเลขใน `Table[0]` ต้องแสดง `1,674.50` (ไม่ปัดเป็น `1,675`) และคำอ่านภาษาไทยต้องแสดง `(หนึ่งพันหกร้อยเจ็ดสิบสี่บาทห้าสิบสตางค์)` พร้อมจับแทนที่ซ้ำได้ → *ทดสอบใน Task 2 & Task 3*
3. **ช่องว่างหลายเคาะและตัวอักษรที่ Word แตก Run (`<w:t>`):** `template.docx` จริงมี `'ได้จ่ายเงินจำนวน  1,701   บาท '` และ `'จำนวน  63  คน'` ที่ต้องถูกแทนที่ครบทุกจุดไม่หลงเหลือค่าเดิม → *ทดสอบใน Task 3 (`tests/docxEngine.test.js` กับไฟล์ `template.docx` จริง)*
4. **งวดที่สร้างเอกสารซ้ำวันเดิมหรือมีหลายวันข้ามเดือน:** การสร้างรายงวด (PDF รวมเล่ม / ZIP) ต้องเรียงตาม `(year, monthIndex, day)` ถูกต้อง และชื่อไฟล์ห้ามมีอักขระต้องห้าม (`/` ใน `101/2569` ต้องกลายเป็น `101-2569`) → *ทดสอบใน Task 3*
5. **โหมดยังไม่ได้ตั้งค่า Firebase / GAS URL:** เว็บต้องไม่ crash เมื่อเปิดครั้งแรกโดยยังไม่มี Firebase Config หรือ GAS URL ต้องทำงานผ่าน LocalStorage และดาวน์โหลด Word/PDF ลงเครื่องได้ทันที → *ทดสอบใน Task 4 & Task 5*

---

## File Structure Map

| ไฟล์ | หน้าที่หลัก |
|---|---|
| `package.json`, `vite.config.js`, `netlify.toml`, `.github/workflows/deploy.yml` | ตั้งค่า Vite, Vitest, และ Auto-Deploy ขึ้น Netlify / GitHub Pages |
| `public/template.docx` | แม่แบบเอกสาร Word ของโรงเรียนบ้านป่าไผ่ |
| `src/data/defaultConfig.js`, `src/data/defaultMenus.js`, `src/data/marketPrices.js` | ค่าเริ่มต้นโรงเรียน/เจ้าหน้าที่, 24 เมนู (380 วัตถุดิบ), ตารางราคากลางตลาดประเทศไทย |
| `src/lib/money.js` | จัดการเงินทศนิยม 2 ตำแหน่ง, คำอ่านบาทไทย, การตั้งชื่อไฟล์เอกสาร |
| `src/lib/autoBalance.js` | เครื่องมือปรับปริมาณตามจำนวนเด็ก 50–75 คน อิงราคากลาง และปิดยอด `0.00 บาท` |
| `src/lib/docxEngine.js` | แก้ไข XML ใน `template.docx` ครบ 5 ตาราง + สร้าง ZIP รายงวด |
| `src/lib/pdfEngine.js` | สร้างเลย์เอาต์ A4 ฟอนต์ `Sarabun`/`TH Sarabun New` และส่งออก PDF รายวัน/รายงวด (พร้อมหน้าปะหน้า) |
| `src/lib/storage.js` | จัดการข้อมูล (Firebase Firestore + LocalStorage fallback) และระบบตรวจ PIN (SHA-256) |
| `src/lib/driveBridge.js`, `gas/Code.gs` | เชื่อมต่อ Google Drive ผ่าน Google Apps Script + โค้ดสคริปต์ฝั่ง Google |
| `index.html`, `src/styles/main.css`, `src/main.js` | หน้าเว็บ POS โทนมืด-ส้ม 3 คอลัมน์, โหมดรายวัน/รายงวด, มุมมอง ผอ., ตั้งค่า |

---

### Task 1: Project Scaffold, Data Migration & Money Utilities

**Files:**
- Create: `package.json`, `vite.config.js`, `netlify.toml`, `.github/workflows/deploy.yml`, `.gitignore`
- Copy: `public/template.docx` (จาก `D:\โรงเรียนบ้านป่าไผ่\งานอาหารกลางวัน\โปรแกรมอาหารกลางวัน\template.docx`)
- Create: `src/data/defaultConfig.js`, `src/data/defaultMenus.js`, `src/data/marketPrices.js`
- Create: `src/lib/money.js`
- Test: `tests/money.test.js`

**Interfaces:**
- Produces (`src/lib/money.js`):
  - `parseNum(val): number`
  - `round2(n): number`
  - `formatMoney(n, decimals = true): string`
  - `trimNumber(val): string`
  - `thaiBahtText(amount): string`
  - `buildOutputFilename(day, month, year, docCode, ext = 'docx'): string`
  - `THAI_MONTHS: string[]`
- Produces (`src/data/`):
  - `DEFAULT_CONFIG`, `DEFAULT_MENUS` (24 items with `{ id, name, category, items }`), `MARKET_PRICES` (map of ingredient name → `{ min, default, max, unit, scaleType }`)

- [ ] **Step 1:** สร้างโฟลเดอร์โปรเจกต์ `C:\Users\User\.gemini\antigravity\scratch\banpapai-lunch-web`, `git init`, สร้าง `package.json` (`vite`, `vitest`, `jszip`, `html2pdf.js`, `firebase`, `@xmldom/xmldom`), ติดตั้งแพ็กเกจด้วย `npm.cmd install` และคัดลอก `template.docx` เข้า `public/`
- [ ] **Step 2:** แปลงข้อมูล `config.json` และ `menu_ingredients.json` (24 เมนู / 380 รายการ) เป็น `src/data/defaultConfig.js`, `src/data/defaultMenus.js`, และสร้าง `src/data/marketPrices.js` อิงราคากลางตลาดประเทศไทยครบทุกวัตถุดิบ
- [ ] **Step 3:** เขียน failing test ใน `tests/money.test.js` ทดสอบ `thaiBahtText` (`1674` → `หนึ่งพันหกร้อยเจ็ดสิบสี่บาทถ้วน`, `1674.50` → `...ห้าสิบสตางค์`, `1000001` → `หนึ่งล้านเอ็ดบาทถ้วน`), `formatMoney`, และ `buildOutputFilename(15, 'พฤษภาคม', 2569, '101/2569')` → `'15 พฤษภาคม 2569- 101-2569.docx'`
- [ ] **Step 4:** รัน `npx.cmd vitest run tests/money.test.js` ยืนยันว่า FAIL แล้วเขียน `src/lib/money.js` ให้ผ่านทั้งหมด
- [ ] **Step 5:** Commit (`chore: scaffold project, migrate 24 menus, add money utils`)

---

### Task 2: Auto-Balance Engine (50–75 Students + Thai Market Prices + Zero Remainder)

**Files:**
- Create: `src/lib/autoBalance.js`
- Test: `tests/autoBalance.test.js`

**Interfaces:**
- Consumes: `src/lib/money.js` (`round2`, `parseNum`, `trimNumber`), `src/data/marketPrices.js` (`MARKET_PRICES`, `getScaleType(unit)`)
- Produces (`src/lib/autoBalance.js`):
  - `scaleAndBalanceMenu(baseItems, students, budgetPerStudent = 27, marketPrices = MARKET_PRICES): { items, total, target, diff, relaxedPriceWarning, adjustments }`
  - `rebalanceCurrentItems(items, targetBudget, marketPrices = MARKET_PRICES): { items, total, target, diff, relaxedPriceWarning }`

- [ ] **Step 1:** เขียน failing test ใน `tests/autoBalance.test.js`:
  - ทดสอบครบทั้ง **24 เมนู × นักเรียน 50 ถึง 75 คน (624 เคส)** ว่าทุกเคสต้องได้ `diff === 0` (`total === students * 27`)
  - ตรวจทุกแถวที่ `unit` อยู่ใน `ขวด/ถุง/ห่อ/กล่อง/ฟอง/ก้อน/แผง/กำ/มัด/ลูก/ผล/หวี/อัน/ชิ้น` ต้องมี `qty` เป็นจำนวนเต็ม `>= 1`
  - ตรวจทุกแถวว่าราคา `price` ต้องลงตัวทีละ `0.50` บาท (`(price * 2) % 1 === 0`)
  - ทดสอบ `rebalanceCurrentItems` เมื่อผู้ใช้แก้ราคาเองจนเหลืองบ/เกินงบ ให้ปิดยอดกลับเป็น `0.00` ได้
- [ ] **Step 2:** รัน `npx.cmd vitest run tests/autoBalance.test.js` ยืนยันว่า FAIL
- [ ] **Step 3:** เขียน `src/lib/autoBalance.js` ตามอัลกอริทึม 3 ขั้น: (1) Scale ตาม `students / 62` แยก `weight`/`discrete`/`fixed`, (2) ปรับปริมาณ (`0.25` / `0.1` กก.) ตามลำดับ ผลไม้ → เนื้อสัตว์ → ผักหลัก, (3) ปิดเศษบาทที่เหลือด้วยการปรับปริมาณ/ราคาขั้น `0.50`/`1.00` บาทภายใน `[min, max]` (และ fallback ผ่อนปรนพร้อม flag `relaxedPriceWarning: true` หากผู้ใช้ใส่โจทย์ที่อยู่นอกช่วงตลาด)
- [ ] **Step 4:** รัน `npx.cmd vitest run tests/autoBalance.test.js` ยืนยันว่าผ่านครบทั้ง 624 เคส
- [ ] **Step 5:** Commit (`feat: add zero-remainder auto-balance engine for 50-75 students`)

---

### Task 3: Browser Word (`.docx`) Engine & Period ZIP Bundler

**Files:**
- Create: `src/lib/docxEngine.js`
- Test: `tests/docxEngine.test.js`

**Interfaces:**
- Consumes: `src/lib/money.js` (`formatMoney`, `trimNumber`, `thaiBahtText`, `buildOutputFilename`, `round2`, `THAI_MONTHS`)
- Produces (`src/lib/docxEngine.js`):
  - `generateDocxBytes(templateArrayBuffer, payload, config): Promise<Uint8Array>`
  - `buildPeriodZipBytes(templateArrayBuffer, records, config): Promise<Uint8Array>`

- [ ] **Step 1:** เขียน failing test ใน `tests/docxEngine.test.js` โดยอ่าน `public/template.docx` จริง:
  - ทดสอบสร้างเอกสาร `day=20, month='มิถุนายน', year=2569, students=55, doc_code='105/2569'` ยอด `1,485.00` บาท → แตก XML ออกมาตรวจว่า:
    - ไม่มีข้อความ `1,701` หรือ `1,728` หรือ `63  คน` หลงเหลืออยู่เลย
    - มี `จำนวน  1,485   บาท` (แก้บั๊กช่องว่าง 2 เคาะ!), `(หนึ่งพันสี่ร้อยแปดสิบห้าบาทถ้วน)`, `จำนวน  55  คน`, `(บค.105/2569)`
    - ชื่อเจ้าหน้าที่และประธานกรรมการตรวจรับถูกแทนที่ครบตาม `config`
    - ตาราง 4 มีจำนวนแถวเท่ากับ `2 + ingredients.length` และแถวสุดท้ายเป็นแถวรวมเงิน
  - ทดสอบเคสมีเศษสตางค์ `1,674.50` บาท ว่าตัวเลขแสดง `1,674.50` และคำอ่านแสดง `ห้าสิบสตางค์`
  - ทดสอบ `buildPeriodZipBytes` กับ 3 วันข้ามเดือนว่าได้ไฟล์ ZIP ที่มีครบ 3 ไฟล์ `.docx`
- [ ] **Step 2:** รัน `npx.cmd vitest run tests/docxEngine.test.js` ยืนยันว่า FAIL
- [ ] **Step 3:** เขียน `src/lib/docxEngine.js` ด้วย `JSZip` + DOMParser/XMLSerializer (รองรับทั้ง browser และ `@xmldom/xmldom` ใน Vitest) พอร์ตลอจิก 5 ตาราง + 22/18 บรรทัดสำรอง + ฟอนต์ `TH Sarabun New` 16pt + แก้บั๊กทั้งหมดจาก Audit
- [ ] **Step 4:** รัน `npx.cmd vitest run tests/docxEngine.test.js` ยืนยันว่า PASS
- [ ] **Step 5:** Commit (`feat: add browser docx engine with all template bug fixes and period zip`)

---

### Task 4: PDF Engine (Daily 5-Page A4 + Period Cover & Bundle)

**Files:**
- Create: `src/lib/pdfEngine.js`
- Test: `tests/pdfEngine.test.js`

**Interfaces:**
- Consumes: `src/lib/money.js` (`formatMoney`, `trimNumber`, `thaiBahtText`, `THAI_MONTHS`)
- Produces (`src/lib/pdfEngine.js`):
  - `renderDailyPrintHtml(payload, config): string`
  - `renderPeriodPrintHtml(periodNumber, records, config): string`
  - `generatePdfBlob(htmlString): Promise<Blob>`

- [ ] **Step 1:** เขียน failing test ใน `tests/pdfEngine.test.js` ทดสอบ `renderDailyPrintHtml` (ต้องมีครบทั้ง 5 ส่วน, เลข บค., จำนวนนักเรียน, ยอดเงินและคำอ่านบาทไทย, ชื่อเจ้าหน้าที่ครบ) และ `renderPeriodPrintHtml` (ต้องมีหน้าปะหน้าสรุปยอดรวมทั้งงวด + เรียงวันที่จากน้อยไปมาก + ยอดรวมทั้งงวดถูกต้อง)
- [ ] **Step 2:** รัน `npx.cmd vitest run tests/pdfEngine.test.js` ยืนยันว่า FAIL
- [ ] **Step 3:** เขียน `src/lib/pdfEngine.js` สร้าง HTML/CSS A4 ฟอนต์ `'TH Sarabun New', 'Sarabun', sans-serif` (พร้อม `page-break-after: always`) และห่อ `html2pdf.js` ใน `generatePdfBlob()` เพื่อคืนค่า `Blob` สำหรับดาวน์โหลดและส่งขึ้น Google Drive
- [ ] **Step 4:** รัน `npx.cmd vitest run tests/pdfEngine.test.js` ยืนยันว่า PASS
- [ ] **Step 5:** Commit (`feat: add A4 daily and period PDF generator with cover sheet`)

---

### Task 5: Cloud Storage (Firebase + Local Fallback), PIN Auth & Google Drive Bridge

**Files:**
- Create: `src/firebase-config.js` (ค่าว่างเป็น default พร้อมคอมเมนต์วิธีใส่ค่า)
- Create: `src/lib/storage.js`
- Create: `src/lib/driveBridge.js`
- Create: `gas/Code.gs`
- Test: `tests/storage.test.js`

**Interfaces:**
- Produces (`src/lib/storage.js`):
  - `hashPin(pin): Promise<string>`
  - `createStore(firebaseConfig)`: returns `{ mode, getConfig, saveConfig, getMenus, saveMenu, deleteMenu, getDocuments, saveDocument, deleteDocument, markDirectorChecked, verifyPin }`
- Produces (`src/lib/driveBridge.js`):
  - `uploadToDrive(gasUrl, { filename, mimeType, bytes, year, period }): Promise<{ ok, fileUrl, error }>`

- [ ] **Step 1:** เขียน failing test ใน `tests/storage.test.js` ทดสอบ LocalStorage fallback mode (โหลด 24 เมนูอัตโนมัติเมื่อยังไม่มีข้อมูล, บันทึก/แก้ไข/ลบเอกสาร, `markDirectorChecked`, และ `verifyPin` แยกบทบาท `teacher` vs `director` ด้วย SHA-256)
- [ ] **Step 2:** รัน `npx.cmd vitest run tests/storage.test.js` ยืนยันว่า FAIL
- [ ] **Step 3:** เขียน `src/lib/storage.js`, `src/lib/driveBridge.js`, `src/firebase-config.js`, และ `gas/Code.gs` (สร้างโฟลเดอร์ `อาหารกลางวันโรงเรียนบ้านป่าไผ่ / ปี <พ.ศ.> / งวดที่ <period>`, เขียนทับไฟล์ชื่อเดิม, คืน `fileUrl`)
- [ ] **Step 4:** รัน `npx.cmd vitest run tests/storage.test.js` ยืนยันว่า PASS
- [ ] **Step 5:** Commit (`feat: add Firestore/LocalStorage store, PIN auth, and Google Drive GAS bridge`)

---

### Task 6: Dark-Orange POS Web UI, Integration & Deployment Docs

**Files:**
- Create: `index.html`, `src/styles/main.css`, `src/main.js`, `README.md`

**Interfaces:**
- Consumes: `src/lib/money.js`, `src/lib/autoBalance.js`, `src/lib/docxEngine.js`, `src/lib/pdfEngine.js`, `src/lib/storage.js`, `src/lib/driveBridge.js`

- [ ] **Step 1:** สร้าง `index.html` (โหลดฟอนต์ `Sarabun` + `Prompt` จาก Google Fonts) และ `src/styles/main.css` ตามโทนมืด-ส้มแบบ POS 3 คอลัมน์ (`#121212` / `#1E1E1E` / `#F97316`) รองรับ Desktop/Tablet/Mobile
- [ ] **Step 2:** สร้าง `src/main.js` ครบทุกหน้าจอ:
  - หน้าล็อกอิน PIN แยกสิทธิ์ (`ครูผู้จัดทำ` vs `ผอ.` — บทบาท ผอ. จะเปิดเข้าหน้าประวัติ/ตรวจเอกสารทันทีและซ่อนปุ่มลบ/ตั้งค่า)
  - หน้า **จัดทำเอกสาร (POS View)**: เลือกนักเรียน `50–75` คน, แท็บหมวดหมู่, การ์ด 24 เมนู, แผงขวาสลับแท็บ `รายวัน` | `รายงวด`, ปรับปริมาณ `+ / -`, ปุ่ม `ปิดยอดอัตโนมัติ (0.00 บาท)`, ปุ่ม `ออก PDF (+ Drive)` และ `ออก Word (+ Drive)`
  - หน้า **คลังเมนู & ราคากลางตลาดไทย**: เพิ่ม/แก้ไข/ลบเมนู และปรับราคากลางตลาด
  - หน้า **ประวัติรายงวด & ตรวจเอกสาร (มุมมอง ผอ.)**: จัดกลุ่มตามงวด, ปุ่ม `เปิดใน Google Drive`, `ดาวน์โหลด PDF/Word รายวัน`, `ออก PDF รวมเล่มรายงวด`, `ออก Word ZIP รายงวด`, และปุ่ม `ผอ. ตรวจแล้ว ✓`
  - หน้า **ตั้งค่าโรงเรียน / เจ้าหน้าที่ / PIN / Firebase / Google Drive URL**
- [ ] **Step 3:** เขียน `README.md` ภาษาไทย (ขั้นตอนอัปขึ้น GitHub, เปิด Netlify/GitHub Pages, วาง `gas/Code.gs` ใน Google Drive 4 ขั้นตอน, และตั้งค่า Firebase Firestore)
- [ ] **Step 4:** รัน `npx.cmd vitest run` และ `npm.cmd run build` ยืนยันว่าทุก Test ผ่าน 100% และ build production (`dist/`) สำเร็จไม่มี error
- [ ] **Step 5:** Commit (`feat: build dark-orange POS web UI and deployment config`)

---

## Verification Plan
- **Unit & Integration Tests:** `npx.cmd vitest run` (ครอบคลุม `money`, 624 เคสของ `autoBalance`, `docxEngine` กับ `template.docx` จริง, `pdfEngine`, และ `storage`)
- **Production Build:** `npm.cmd run build` ยืนยัน bundle พร้อม deploy ขึ้น GitHub Pages / Netlify
- **Browser Visual Check:** เปิด dev server ด้วย Vite เพื่อตรวจสอบ UI โทนมืด-ส้มจริงในเบราว์เซอร์
