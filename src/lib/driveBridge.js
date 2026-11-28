function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export async function uploadToDrive(gasUrl, { filename, mimeType, bytes, year, period }) {
  const url = String(gasUrl || '').trim();
  if (!url) {
    return { ok: false, skipped: true, error: 'ยังไม่ได้ตั้งค่า Google Drive Script URL' };
  }

  const uint8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const payload = {
    filename,
    mimeType,
    base64: bytesToBase64(uint8),
    year: String(year),
    period: String(period || 1),
  };

  try {
    // Use text/plain to avoid CORS preflight with Google Apps Script Web App
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!data.ok) {
      return { ok: false, error: data.error || 'อัปโหลดเข้า Google Drive ไม่สำเร็จ' };
    }
    return { ok: true, fileUrl: data.fileUrl, fileId: data.fileId };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}
