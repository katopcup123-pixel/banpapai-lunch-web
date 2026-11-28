# ระบบจัดทำเอกสารอาหารกลางวัน โรงเรียนบ้านป่าไผ่ (Web App v2)

เว็บแอปจัดทำเอกสารจัดซื้อจัดจ้างและใบรับรองการจ่ายเงินค่าอาหารกลางวัน (บค.) โทนมืด-ส้มแบบ POS พร้อมระบบปรับสัดส่วนวัตถุดิบอัตโนมัติสำหรับนักเรียน **50–75 คน** อิงราคาตลาดกลางประเทศไทยโดย **เงินห้ามเหลือ (`0.00 บาท` เป๊ะ)**

## ฟีเจอร์หลัก
- **เลือกนักเรียน 50–75 คน (Auto-Balance 0.00 บาท):** ปรับปริมาณวัตถุดิบตามสัดส่วนอัตโนมัติ (เครื่องปรุงแบบขวด/ห่อ/ถุงเป็นจำนวนเต็มเสมอ, ราคาปรับเฉพาะขั้น `0.50` / `1.00` บาท)
- **ออกเอกสาร 4 รูปแบบ:**
  - รายวัน: **Word (`.docx`)** จาก `template.docx` ของโรงเรียน และ **PDF (5 หน้า A4)**
  - รายงวด: **PDF รวมเล่มไฟล์เดียว** (พร้อมหน้าปะหน้าสรุปยอดรวม) และ **Word (`.zip`)**
- **แยกสิทธิ์ด้วยรหัส PIN:** ครูผู้จัดทำ (รหัสเริ่มต้น `1234`) และ ผู้อำนวยการ (รหัสเริ่มต้น `0000` ดู/ดาวน์โหลด/ติ๊กตรวจแล้วได้อย่างเดียว)
- **เก็บไฟล์ลง Google Drive อัตโนมัติ** แยกโฟลเดอร์ `อาหารกลางวันโรงเรียนบ้านป่าไผ่ / ปี <พ.ศ.> / งวดที่ <period>`

## การรันและทดสอบบนเครื่อง
```bash
npm install
npm test
npm run dev
```

## 1. อัปขึ้น GitHub และเปิดเว็บไซต์ออนไลน์อัตโนมัติ
1. สร้าง Repository ใหม่บน [GitHub.com](https://github.com/new) (เช่น `banpapai-lunch-web`)
2. เชื่อมต่อและ push โค้ด:
   ```bash
   git remote add origin https://github.com/<username>/banpapai-lunch-web.git
   git push -u origin main
   ```
3. **เปิดเว็บออนไลน์ (เลือก 1 วิธี):**
   - **GitHub Pages (ฟรี):** ไปที่ `Settings -> Pages -> Source: GitHub Actions` → ระบบจะ build & deploy อัตโนมัติทุกครั้งที่ push
   - **Netlify (ฟรี):** เชื่อมต่อ GitHub Repo บน [Netlify](https://app.netlify.com) (มีไฟล์ `netlify.toml` พร้อมแล้ว)

## 2. ตั้งค่าเก็บไฟล์ลง Google Drive (ทำครั้งเดียว ~2 นาที)
1. เปิด [script.google.com](https://script.google.com) ด้วยบัญชี Google Drive ของงานอาหารกลางวัน
2. สร้างโปรเจกต์ใหม่ แล้วคัดลอกโค้ดทั้งหมดในไฟล์ `gas/Code.gs` ไปวางแทนและกดบันทึก
3. กด **Deploy → New deployment → Web app**
   - Execute as: **Me**
   - Who has access: **Anyone** (สำหรับ `@gmail.com`)
4. คัดลอก **Web App URL** มาวางในหน้า **ตั้งค่า ⚙️** ของเว็บแอปแล้วกดบันทึก

## 3. เปิดซิงก์ข้อมูลออนไลน์ระหว่างครูกับ ผอ. (Firebase Firestore — ฟรี)
1. สร้างโปรเจกต์ฟรีที่ [console.firebase.google.com](https://console.firebase.google.com) → เปิดใช้ **Firestore Database**
2. คัดลอกค่า `firebaseConfig` มาใส่ในไฟล์ `src/firebase-config.js` แล้ว `git push`
