export const WEIGHT_UNITS = new Set(['กิโลกรัม', 'ขีด', 'กรัม']);
export const FIXED_UNITS = new Set(['ขวด', 'ถุง', 'ห่อ', 'กล่อง', 'กระปุก', 'หลอด']);

export function getScaleType(unit = '') {
  const u = String(unit).trim();
  if (WEIGHT_UNITS.has(u)) return 'weight';
  if (FIXED_UNITS.has(u)) return 'fixed';
  return 'discrete';
}

export const MARKET_PRICES = {
  "กระชาย": {
    "default": 10.0,
    "min": 8,
    "max": 15.0,
    "unit": "ขีด",
    "scaleType": "weight"
  },
  "กระเทียม": {
    "default": 80.0,
    "min": 64,
    "max": 100,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "กระเทียม หัว": {
    "default": 80.0,
    "min": 64,
    "max": 100,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "กระเทียมเจียว": {
    "default": 100.0,
    "min": 80,
    "max": 125,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "กล้วยน้ำว้าสุก (หวีละ 15 ผล)": {
    "default": 30.0,
    "min": 24,
    "max": 38,
    "unit": "หวี",
    "scaleType": "discrete"
  },
  "กล้วยหอม": {
    "default": 40.0,
    "min": 32,
    "max": 50,
    "unit": "หวี",
    "scaleType": "discrete"
  },
  "กะทิ": {
    "default": 70.0,
    "min": 56,
    "max": 88,
    "unit": "กล่อง",
    "scaleType": "fixed"
  },
  "กะทิกล่อง": {
    "default": 95.0,
    "min": 76,
    "max": 119,
    "unit": "กล่อง",
    "scaleType": "fixed"
  },
  "กะปิ คุณภาพดี": {
    "default": 140.0,
    "min": 112,
    "max": 175,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "กะปิอย่างดี": {
    "default": 60.0,
    "min": 48,
    "max": 75,
    "unit": "กระปุก",
    "scaleType": "fixed"
  },
  "กะหล่ำ": {
    "default": 40.0,
    "min": 32,
    "max": 50,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "กะหล่ำปลี": {
    "default": 30.5,
    "min": 24,
    "max": 38,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "กุนเชียง": {
    "default": 250.0,
    "min": 200,
    "max": 312,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "กุ้งแห้ง": {
    "default": 250.0,
    "min": 200,
    "max": 312,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ขนมจีน": {
    "default": 25.0,
    "min": 20,
    "max": 31,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ขมิ้น": {
    "default": 50.0,
    "min": 40,
    "max": 62,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ขิงแก่": {
    "default": 30.0,
    "min": 24,
    "max": 38,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ข่า ตะไคร้ ใบมะกรูด": {
    "default": 10.0,
    "min": 8,
    "max": 15.0,
    "unit": "มัด",
    "scaleType": "discrete"
  },
  "ข้าวคั่ว": {
    "default": 20.0,
    "min": 16,
    "max": 25.0,
    "unit": "ถุง",
    "scaleType": "fixed"
  },
  "ข้าวคั่วและพริกป่น": {
    "default": 25.0,
    "min": 20,
    "max": 31,
    "unit": "ถุง",
    "scaleType": "fixed"
  },
  "ข้าวสาร": {
    "default": 50.0,
    "min": 40,
    "max": 62,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ข้าวสารเจ้าหุงข้าวสวย": {
    "default": 50.0,
    "min": 40,
    "max": 62,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ข้าวโพดหวาน (ฝัก)": {
    "default": 20.0,
    "min": 16,
    "max": 25.0,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ข้าวโพดอ่อน": {
    "default": 20.0,
    "min": 16,
    "max": 25.0,
    "unit": "ถุง",
    "scaleType": "fixed"
  },
  "คะน้า": {
    "default": 22.0,
    "min": 18,
    "max": 28,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ชะอม": {
    "default": 20.0,
    "min": 16,
    "max": 25.0,
    "unit": "กำ",
    "scaleType": "discrete"
  },
  "ซอยหอยนางรม": {
    "default": 45.0,
    "min": 36,
    "max": 56,
    "unit": "ขวด",
    "scaleType": "fixed"
  },
  "ซอสมะเขือเทศ": {
    "default": 45.0,
    "min": 36,
    "max": 56,
    "unit": "ขวด",
    "scaleType": "fixed"
  },
  "ซอสหอยนางรม": {
    "default": 45.0,
    "min": 36,
    "max": 56,
    "unit": "ขวด",
    "scaleType": "fixed"
  },
  "ซีอิ๊วขาว": {
    "default": 54.0,
    "min": 43,
    "max": 68,
    "unit": "ขวด",
    "scaleType": "fixed"
  },
  "ซีอิ๊วดำ": {
    "default": 30.0,
    "min": 24,
    "max": 38,
    "unit": "ขวด",
    "scaleType": "fixed"
  },
  "ซีอิ๊วดำหวาน": {
    "default": 35.0,
    "min": 28,
    "max": 44,
    "unit": "ขวด",
    "scaleType": "fixed"
  },
  "ซุปก้อน หมู": {
    "default": 9.0,
    "min": 7,
    "max": 14.0,
    "unit": "ก้อน",
    "scaleType": "discrete"
  },
  "ซุปก้อน ไก่": {
    "default": 10.0,
    "min": 8,
    "max": 15.0,
    "unit": "ก้อน",
    "scaleType": "discrete"
  },
  "ซุปก้อนไก่": {
    "default": 10.0,
    "min": 8,
    "max": 15.0,
    "unit": "ก้อน",
    "scaleType": "discrete"
  },
  "ซุปทำก๋วยเตี๋ยวฟ้าไทย": {
    "default": 45.0,
    "min": 36,
    "max": 56,
    "unit": "ถุง",
    "scaleType": "fixed"
  },
  "ตับหมู": {
    "default": 170.0,
    "min": 136,
    "max": 212,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ตับไก่": {
    "default": 90.0,
    "min": 72,
    "max": 112,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ตำลึง": {
    "default": 20.0,
    "min": 16,
    "max": 25.0,
    "unit": "มัด",
    "scaleType": "discrete"
  },
  "ต้นหอม": {
    "default": 10.0,
    "min": 8,
    "max": 15.0,
    "unit": "กำ",
    "scaleType": "discrete"
  },
  "ต้นหอม ผักชีฝรั่ง ผักชี": {
    "default": 80.0,
    "min": 64,
    "max": 100,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ต้นหอมผักชี": {
    "default": 15.0,
    "min": 12,
    "max": 20.0,
    "unit": "กำ",
    "scaleType": "discrete"
  },
  "ต้นหอมผักชีและกระเทียม": {
    "default": 15.0,
    "min": 12,
    "max": 20.0,
    "unit": "กำ",
    "scaleType": "discrete"
  },
  "ถั่วงอก": {
    "default": 20.0,
    "min": 16,
    "max": 25.0,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ถั่วฝักยาว": {
    "default": 30.0,
    "min": 24,
    "max": 38,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ถั่วฝักยาว ดิบ": {
    "default": 30.0,
    "min": 24,
    "max": 38,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ถั่วลันเตา ฝักอ่อน": {
    "default": 66.0,
    "min": 53,
    "max": 82,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ถั่วลิสง คั่ว": {
    "default": 90.0,
    "min": 72,
    "max": 112,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ถั่วลิสงคั่วและกุ้งแห้ง": {
    "default": 200.0,
    "min": 160,
    "max": 250,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ถั่วเขียวซีก": {
    "default": 40.0,
    "min": 32,
    "max": 50,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "น้ำตาลกรวด": {
    "default": 40.0,
    "min": 32,
    "max": 50,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "น้ำตาลทราย": {
    "default": 26.0,
    "min": 21,
    "max": 32,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "น้ำตาลทราย ขาว": {
    "default": 25.0,
    "min": 20,
    "max": 31,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "น้ำตาลปิ๊บ": {
    "default": 60.0,
    "min": 48,
    "max": 75,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "น้ำตาลปีก/น้ำตาลปิ๊บ": {
    "default": 60.0,
    "min": 48,
    "max": 75,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "น้ำตาลปี๊บ": {
    "default": 30.0,
    "min": 24,
    "max": 38,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "น้ำปลา": {
    "default": 36.0,
    "min": 29,
    "max": 45,
    "unit": "ขวด",
    "scaleType": "fixed"
  },
  "น้ำปลาดี": {
    "default": 36.0,
    "min": 29,
    "max": 45,
    "unit": "ขวด",
    "scaleType": "fixed"
  },
  "น้ำพริกพะแนง": {
    "default": 20.0,
    "min": 16,
    "max": 25.0,
    "unit": "ขีด",
    "scaleType": "weight"
  },
  "น้ำพริกแกงแดง": {
    "default": 10.0,
    "min": 8,
    "max": 15.0,
    "unit": "ขีด",
    "scaleType": "weight"
  },
  "น้ำมะขามเปียก": {
    "default": 45.0,
    "min": 36,
    "max": 56,
    "unit": "ขวด",
    "scaleType": "fixed"
  },
  "น้ำมันถั่วเหลือง": {
    "default": 56.0,
    "min": 45,
    "max": 70,
    "unit": "ขวด",
    "scaleType": "fixed"
  },
  "น้ำมันปาล์มโอเลอิน": {
    "default": 56.0,
    "min": 45,
    "max": 70,
    "unit": "ขวด",
    "scaleType": "fixed"
  },
  "น้ำมันพืช": {
    "default": 55.0,
    "min": 44,
    "max": 69,
    "unit": "ขวด",
    "scaleType": "fixed"
  },
  "น้ำส้มสายชู": {
    "default": 20.0,
    "min": 16,
    "max": 25.0,
    "unit": "ขวด",
    "scaleType": "fixed"
  },
  "ปลาทูทอด": {
    "default": 140.0,
    "min": 112,
    "max": 175,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ปลานิล": {
    "default": 60.0,
    "min": 48,
    "max": 75,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผงทำหมูแดงและน้ำราดหมูแดง": {
    "default": 25.0,
    "min": 20,
    "max": 31,
    "unit": "ห่อ",
    "scaleType": "fixed"
  },
  "ผงพะโล้": {
    "default": 15.0,
    "min": 12,
    "max": 20.0,
    "unit": "ห่อ",
    "scaleType": "fixed"
  },
  "ผลไม้ตามฤดูกาล (กล้วยน้ำว้า/ส้ม)": {
    "default": 19.5,
    "min": 16,
    "max": 24.5,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผลไม้ตามฤดูกาล (ฝรั่ง)": {
    "default": 23.0,
    "min": 18,
    "max": 29,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผลไม้ตามฤดูกาล (ฝรั่ง/ส้ม/แตงโม)": {
    "default": 33.0,
    "min": 26,
    "max": 41,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผลไม้ตามฤดูกาล (ฝรั่ง/แอปเปิล)": {
    "default": 39.5,
    "min": 32,
    "max": 49,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผลไม้ตามฤดูกาล (มะม่วง/ฝรั่ง)": {
    "default": 41.0,
    "min": 33,
    "max": 51,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผลไม้ตามฤดูกาล (ส้มเขียวหวาน)": {
    "default": 58.5,
    "min": 47,
    "max": 73,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผลไม้ตามฤดูกาล (องุ่น/ส้ม)": {
    "default": 4.0,
    "min": 3,
    "max": 9.0,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผลไม้ตามฤดูกาล (แก้วมังกร)": {
    "default": 54.0,
    "min": 43,
    "max": 68,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผลไม้ตามฤดูกาล (แคนตาลูป/ฝรั่ง)": {
    "default": 23.0,
    "min": 18,
    "max": 29,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผลไม้ตามฤดูกาล (แคนตาลูป/แตงโม)": {
    "default": -6.5,
    "min": 1,
    "max": -1.5,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผลไม้ตามฤดูกาล (แตงโม)": {
    "default": 28.0,
    "min": 22,
    "max": 35,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผลไม้ตามฤดูกาล (แอปเปิล/ฝรั่ง)": {
    "default": 58.0,
    "min": 46,
    "max": 72,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผักกาดขาว": {
    "default": 50.0,
    "min": 40,
    "max": 62,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผักกาดขาว แครอท เห็ดหอม": {
    "default": 55.0,
    "min": 44,
    "max": 69,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผักกาดขาวและแครอท": {
    "default": 45.0,
    "min": 36,
    "max": 56,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผักกาดหอม": {
    "default": 40.0,
    "min": 32,
    "max": 50,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผักขึ้นฉ่าย/ชีจีน": {
    "default": 50.0,
    "min": 40,
    "max": 62,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผักคะน้า": {
    "default": 50.0,
    "min": 40,
    "max": 62,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผักชี": {
    "default": 10.0,
    "min": 8,
    "max": 15.0,
    "unit": "กำ",
    "scaleType": "discrete"
  },
  "ผักชีพร้อมราก": {
    "default": 10.0,
    "min": 8,
    "max": 15.0,
    "unit": "กำ",
    "scaleType": "discrete"
  },
  "ผักบุ้ง": {
    "default": 38.5,
    "min": 31,
    "max": 48,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผักบุ้งจีน": {
    "default": 40.0,
    "min": 32,
    "max": 50,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผักรวมมิตร (กะหล่ำดอก บรอกโคลี แครอท ข้าวโพดอ่อน)": {
    "default": 65.0,
    "min": 52,
    "max": 81,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผักสดเคียง (กะหล่ำปลี/แตงกวา)": {
    "default": 35.0,
    "min": 28,
    "max": 44,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผักสดเคียง (ถั่วงอก ถั่วฝักยาว กะหล่ำปลี)": {
    "default": 40.0,
    "min": 32,
    "max": 50,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผักสดและผักต้ม (แตงกวา มะเขือเปราะ ถั่วฝักยาว)": {
    "default": 45.0,
    "min": 36,
    "max": 56,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผักสามสี (แครอท ข้าวโพด ถั่วลันเตา)": {
    "default": 80.0,
    "min": 64,
    "max": 100,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ผักแกงส้ม (ผักกาดขาว ถั่วฝักยาว หัวไชเท้า มะละกอ)": {
    "default": 45.0,
    "min": 36,
    "max": 56,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ฝรั่ง": {
    "default": 50.0,
    "min": 40,
    "max": 62,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "พริกขี้หนู": {
    "default": 120.0,
    "min": 96,
    "max": 150,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "พริกขี้หนูป่น": {
    "default": 20.0,
    "min": 16,
    "max": 25.0,
    "unit": "ขีด",
    "scaleType": "weight"
  },
  "พริกชีฟ้า": {
    "default": 60.0,
    "min": 48,
    "max": 75,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "พริกชี้ฟ้า": {
    "default": 100.0,
    "min": 80,
    "max": 125,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "พริกชี้ฟ้าแดง": {
    "default": 80.0,
    "min": 64,
    "max": 100,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "พริกป่น": {
    "default": 20.0,
    "min": 16,
    "max": 25.0,
    "unit": "ถุง",
    "scaleType": "fixed"
  },
  "พริกแกงน้ำพริกอ่อง": {
    "default": 140.0,
    "min": 112,
    "max": 175,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "พริกแกงน้ำยาและกระชาย": {
    "default": 100.0,
    "min": 80,
    "max": 125,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "พริกแกงพะแนง": {
    "default": 140.0,
    "min": 112,
    "max": 175,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "พริกแกงส้ม": {
    "default": 140.0,
    "min": 112,
    "max": 175,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "พริกแกงเขียวหวาน": {
    "default": 80.0,
    "min": 64,
    "max": 100,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "พริกแกงเผ็ด": {
    "default": 100.0,
    "min": 80,
    "max": 125,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "พริกและกระเทียม": {
    "default": 80.0,
    "min": 64,
    "max": 100,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "พริกไทยป่น": {
    "default": 20.0,
    "min": 16,
    "max": 25.0,
    "unit": "ขวด",
    "scaleType": "fixed"
  },
  "ฟักทอง": {
    "default": 20.0,
    "min": 16,
    "max": 25.0,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ฟักทองหั่นชิ้น": {
    "default": 50.5,
    "min": 40,
    "max": 63,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ฟักเขียว": {
    "default": 20.0,
    "min": 16,
    "max": 25.0,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "มะขามเปียก": {
    "default": 80.0,
    "min": 64,
    "max": 100,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "มะขามเปียกและหอมแดงเจียว": {
    "default": 70.0,
    "min": 56,
    "max": 88,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "มะนาว": {
    "default": 10.0,
    "min": 8,
    "max": 15.0,
    "unit": "ลูก",
    "scaleType": "discrete"
  },
  "มะนาวและพริกขี้หนู": {
    "default": 70.0,
    "min": 56,
    "max": 88,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "มะพร้าวทึนทึก": {
    "default": 80.0,
    "min": 64,
    "max": 100,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "มะม่วงหิมพานต์ ยอด": {
    "default": 100.0,
    "min": 80,
    "max": 125,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "มะละกอ ดิบ": {
    "default": 20.0,
    "min": 16,
    "max": 25.0,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "มะละกอดิบ": {
    "default": 30.0,
    "min": 24,
    "max": 38,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "มะเขือพวง": {
    "default": 40.0,
    "min": 32,
    "max": 50,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "มะเขือเทศ": {
    "default": 30.0,
    "min": 24,
    "max": 38,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "มะเขือเทศสีดา": {
    "default": 50.0,
    "min": 40,
    "max": 62,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "มะเขือเทศและถั่วฝักยาว": {
    "default": 50.0,
    "min": 40,
    "max": 62,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "มะเขือเทศและหอมแดง": {
    "default": 60.0,
    "min": 48,
    "max": 75,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "มะเขือเทศและหอมใหญ่ (ใส่ไข่เจียว)": {
    "default": 50.0,
    "min": 40,
    "max": 62,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "มะเขือเปราะ": {
    "default": 40.0,
    "min": 32,
    "max": 50,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "มะเขือเปราะและมะเขือพวง": {
    "default": 50.0,
    "min": 40,
    "max": 62,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "มะเขือเปราะและหน่อไม้/ฟักทอง": {
    "default": 45.0,
    "min": 36,
    "max": 56,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "มะเขือเปาะ": {
    "default": 40.0,
    "min": 32,
    "max": 50,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "มันเทศ": {
    "default": 20.0,
    "min": 16,
    "max": 25.0,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "มันแกว": {
    "default": 55.0,
    "min": 44,
    "max": 69,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ลูกชิ้นปลา": {
    "default": 20.0,
    "min": 16,
    "max": 25.0,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ลูกชิ้นปลา (2)": {
    "default": 80.0,
    "min": 64,
    "max": 100,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ลูกชิ้นหมู": {
    "default": 140.0,
    "min": 112,
    "max": 175,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "สับปะรด แตงกวา มะเขือเทศ หอมใหญ่": {
    "default": 50.0,
    "min": 40,
    "max": 62,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "สาคู": {
    "default": 20.0,
    "min": 16,
    "max": 25.0,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ส้มเขียวหวาน": {
    "default": 60.0,
    "min": 48,
    "max": 75,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ส้มเขียวหวาน (10ผล/กิโลกรัม)": {
    "default": 60.0,
    "min": 48,
    "max": 75,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "หนังหมู": {
    "default": 80.0,
    "min": 64,
    "max": 100,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "หนังไก่": {
    "default": 80.0,
    "min": 64,
    "max": 100,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "หมูบด": {
    "default": 146.0,
    "min": 117,
    "max": 182,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "หมูสับ": {
    "default": 180.0,
    "min": 144,
    "max": 225,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "หอมแดง ต้นหอม ผักชีฝรั่ง สะระแหน่": {
    "default": 15.0,
    "min": 12,
    "max": 20.0,
    "unit": "กำ",
    "scaleType": "discrete"
  },
  "หอมใหญ่": {
    "default": 40.0,
    "min": 32,
    "max": 50,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "หัวหอมแขก": {
    "default": 60.0,
    "min": 48,
    "max": 75,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "หัวไชเท้า": {
    "default": 19.0,
    "min": 15,
    "max": 24.0,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "อกไก่": {
    "default": 120.0,
    "min": 96,
    "max": 150,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "อกไก่บด (ทำไก่ปั้นก้อนทอด)": {
    "default": 110.0,
    "min": 88,
    "max": 138,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "เกลือ": {
    "default": 5.0,
    "min": 4,
    "max": 10.0,
    "unit": "ห่อ",
    "scaleType": "fixed"
  },
  "เกลือ ป่น": {
    "default": 10.0,
    "min": 8,
    "max": 15.0,
    "unit": "ห่อ",
    "scaleType": "fixed"
  },
  "เกลือป่น": {
    "default": 10.0,
    "min": 8,
    "max": 15.0,
    "unit": "ห่อ",
    "scaleType": "fixed"
  },
  "เครื่องต้มก๋วยเตี๋ยว": {
    "default": 10.0,
    "min": 8,
    "max": 15.0,
    "unit": "ห่อ",
    "scaleType": "fixed"
  },
  "เครื่องต้มยำ (ข่า ตะไคร้ ใบมะกรูด)": {
    "default": 15.0,
    "min": 12,
    "max": 20.0,
    "unit": "มัด",
    "scaleType": "discrete"
  },
  "เค้กกล้วยหอม": {
    "default": 5.0,
    "min": 4,
    "max": 10.0,
    "unit": "ชิ้น",
    "scaleType": "discrete"
  },
  "เต้าหู้ขาวอ่อน หลอด": {
    "default": 10.0,
    "min": 8,
    "max": 15.0,
    "unit": "อัน",
    "scaleType": "discrete"
  },
  "เต้าหู้พวง": {
    "default": 30.0,
    "min": 24,
    "max": 38,
    "unit": "ถุง",
    "scaleType": "fixed"
  },
  "เต้าหู้ไข่": {
    "default": 12.0,
    "min": 10,
    "max": 17.0,
    "unit": "หลอด",
    "scaleType": "fixed"
  },
  "เต้าเจี้ยว": {
    "default": 40.0,
    "min": 32,
    "max": 50,
    "unit": "ขวด",
    "scaleType": "fixed"
  },
  "เนื้อปลาทับทิม/ปลานิล (แกงส้ม)": {
    "default": 120.0,
    "min": 96,
    "max": 150,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "เนื้อปลานิล": {
    "default": 120.0,
    "min": 96,
    "max": 150,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "เนื้อสะโพกไก่": {
    "default": 110.0,
    "min": 88,
    "max": 138,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "เนื้อหมู/อกไก่ (ผัดเปรี้ยวหวาน)": {
    "default": 150.0,
    "min": 120,
    "max": 188,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "เนื้อหมูสันนอก": {
    "default": 180.0,
    "min": 144,
    "max": 225,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "เนื้อหมูสันนอก (ทำหมูแดง)": {
    "default": 180.0,
    "min": 144,
    "max": 225,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "เนื้อหมูสามชั้น/สันคอ": {
    "default": 180.0,
    "min": 144,
    "max": 225,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "เนื้ออกไก่": {
    "default": 110.0,
    "min": 88,
    "max": 138,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "เนื้อไก่": {
    "default": 110.0,
    "min": 88,
    "max": 138,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "เนื้อไก่ (เนื้อล้วน)": {
    "default": 120.0,
    "min": 96,
    "max": 150,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "เผือกหอม": {
    "default": 45.0,
    "min": 36,
    "max": 56,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "เลือดหมูต้ม": {
    "default": 10.0,
    "min": 8,
    "max": 15.0,
    "unit": "ก้อน",
    "scaleType": "discrete"
  },
  "เลือดไก่": {
    "default": 25.0,
    "min": 20,
    "max": 31,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "เส้นขนมจีน": {
    "default": 35.0,
    "min": 28,
    "max": 44,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "เส้นใหญ่": {
    "default": 30.0,
    "min": 24,
    "max": 38,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "เห็ดนางฟ้า": {
    "default": 80.0,
    "min": 64,
    "max": 100,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "เห็ดฟาง": {
    "default": 80.0,
    "min": 64,
    "max": 100,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "เห็ดฟาง/เห็ดนางฟ้า": {
    "default": 90.0,
    "min": 72,
    "max": 112,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "แก้วมังกร": {
    "default": 45.0,
    "min": 36,
    "max": 56,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "แก้วมังกรสุก": {
    "default": 45.0,
    "min": 36,
    "max": 56,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "แครอท": {
    "default": 28.0,
    "min": 22,
    "max": 35,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "แตงกวา": {
    "default": 42.0,
    "min": 34,
    "max": 52,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "แตงกวาและกะหล่ำปลีสด": {
    "default": 35.0,
    "min": 28,
    "max": 44,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "แตงกวาและต้นหอม": {
    "default": 35.0,
    "min": 28,
    "max": 44,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "แตงโม": {
    "default": 42.0,
    "min": 34,
    "max": 52,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "แป้งทอดกรอบ": {
    "default": 35.0,
    "min": 28,
    "max": 44,
    "unit": "ถุง",
    "scaleType": "fixed"
  },
  "แป้งบัวลอยสำเร็จรูป": {
    "default": 45.0,
    "min": 36,
    "max": 56,
    "unit": "ถุง",
    "scaleType": "fixed"
  },
  "แป้งมัน": {
    "default": 25.0,
    "min": 20,
    "max": 31,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "แป้งมันสำปะหลัง": {
    "default": 24.0,
    "min": 19,
    "max": 30,
    "unit": "ถุง",
    "scaleType": "fixed"
  },
  "โครงไก่ต้มซุป": {
    "default": 30.0,
    "min": 24,
    "max": 38,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ใบกะเพรา": {
    "default": 10.0,
    "min": 8,
    "max": 15.0,
    "unit": "กำ",
    "scaleType": "discrete"
  },
  "ใบมะกรูด": {
    "default": 10.0,
    "min": 8,
    "max": 15.0,
    "unit": "กำ",
    "scaleType": "discrete"
  },
  "ใบมะกรูดและพริกชี้ฟ้า": {
    "default": 15.0,
    "min": 12,
    "max": 20.0,
    "unit": "กำ",
    "scaleType": "discrete"
  },
  "ใบแมงลัก": {
    "default": 10.0,
    "min": 8,
    "max": 15.0,
    "unit": "ขีด",
    "scaleType": "weight"
  },
  "ใบโหระพา": {
    "default": 10.0,
    "min": 8,
    "max": 15.0,
    "unit": "กำ",
    "scaleType": "discrete"
  },
  "ใบโหระพาและพริกชี้ฟ้า": {
    "default": 15.0,
    "min": 12,
    "max": 20.0,
    "unit": "กำ",
    "scaleType": "discrete"
  },
  "ใบโหระพาและใบมะกรูด": {
    "default": 15.0,
    "min": 12,
    "max": 20.0,
    "unit": "กำ",
    "scaleType": "discrete"
  },
  "ไก่สับ": {
    "default": 180.0,
    "min": 144,
    "max": 225,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ไก่สับชิ้น": {
    "default": 80.0,
    "min": 64,
    "max": 100,
    "unit": "กิโลกรัม",
    "scaleType": "weight"
  },
  "ไข่": {
    "default": 4.0,
    "min": 3,
    "max": 9.0,
    "unit": "ฟอง",
    "scaleType": "discrete"
  },
  "ไข่ไก่": {
    "default": 4.0,
    "min": 3,
    "max": 9.0,
    "unit": "ฟอง",
    "scaleType": "discrete"
  },
  "ไข่ไก่ (ต้ม)": {
    "default": 125.0,
    "min": 100,
    "max": 156,
    "unit": "แผง",
    "scaleType": "discrete"
  },
  "ไข่ไก่ (เบอร์ 2)": {
    "default": 4.0,
    "min": 3,
    "max": 9.0,
    "unit": "ฟอง",
    "scaleType": "discrete"
  },
  "ไข่ไก่ ขนาดกลาง (เบอร์ 2)": {
    "default": 4.0,
    "min": 3,
    "max": 9.0,
    "unit": "ฟอง",
    "scaleType": "discrete"
  },
  "ไข่ไก่ เบอร์ 2": {
    "default": 120.0,
    "min": 96,
    "max": 150,
    "unit": "แผง",
    "scaleType": "discrete"
  }
};
