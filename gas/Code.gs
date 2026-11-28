/**
 * Google Apps Script Bridge — บันทึกเอกสารอาหารกลางวันลง Google Drive อัตโนมัติ
 * โครงสร้างโฟลเดอร์: อาหารกลางวันโรงเรียนบ้านป่าไผ่ / ปี <พ.ศ.> / งวดที่ <period>
 *
 * วิธีติดตั้ง (ทำครั้งเดียว ~2 นาที):
 * 1. เปิด https://script.google.com ด้วยบัญชี Google Drive ของงานอาหารกลางวัน
 * 2. สร้างโปรเจกต์ใหม่ แล้ววางโค้ดนี้แทนทั้งหมด -> กดบันทึก
 * 3. กด "Deploy" (ทำให้ใช้งานได้) -> "New deployment" -> เลือกประเภท "Web app"
 *    - Execute as: Me
 *    - Who has access: Anyone (สำหรับ @gmail.com) หรือ Anyone within domain (สำหรับ Workspace)
 * 4. คัดลอก Web App URL ไปวางในหน้า "ตั้งค่า" ของเว็บแอปอาหารกลางวัน
 */

const ROOT_FOLDER_NAME = 'อาหารกลางวันโรงเรียนบ้านป่าไผ่';

function getOrCreateFolder(parent, name) {
  const iter = parent.getFoldersByName(name);
  return iter.hasNext() ? iter.next() : parent.createFolder(name);
}

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const root = getOrCreateFolder(DriveApp.getRootFolder(), ROOT_FOLDER_NAME);
    const yearFolder = getOrCreateFolder(root, 'ปี ' + String(data.year || '2569'));
    const periodFolder = getOrCreateFolder(yearFolder, 'งวดที่ ' + String(data.period || '1'));

    // ลบไฟล์ชื่อซ้ำในงวดเดียวกันก่อนบันทึกใหม่ (กันไฟล์ขยะสะสม)
    const existing = periodFolder.getFilesByName(data.filename);
    while (existing.hasNext()) {
      existing.next().setTrashed(true);
    }

    const bytes = Utilities.base64Decode(data.base64);
    const blob = Utilities.newBlob(bytes, data.mimeType, data.filename);
    const file = periodFolder.createFile(blob);

    try {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (_err) {
      // กรณี Google Workspace บล็อกการแชร์ภายนอก จะยังคงเปิดดูได้ภายในโดเมนโรงเรียน
    }

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, fileId: file.getId(), fileUrl: file.getUrl() })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}
