# Quest Wallet

สมุดรายรับรายจ่าย + Mission + Habit ของ Kanyanat — หน้าเว็บบน GitHub Pages

- หน้าแอป: `index.html` + `app.js` (ไฟล์ static)
- ข้อมูลทั้งหมดอยู่ใน Google Sheet "Quest Wallet — ข้อมูล" ผ่าน Apps Script (`config.js`) **ไม่มีข้อมูลหรือรหัสลับใน repo นี้**
- เข้าแอปด้วย PIN 6 หลัก (ผิด 5 ครั้งล็อก 15 นาที) — ลืม PIN: รัน `resetPin` ใน Apps Script แล้วตั้งใหม่ภายใน 1 ชั่วโมง

อัปเดตแอป: แก้ `app.js` / `index.html` แล้วเปลี่ยนเลข `?v=` ใน `index.html` เพื่อให้เบราว์เซอร์โหลดไฟล์ใหม่
