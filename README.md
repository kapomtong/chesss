# Chess Autopilot

หน้าเว็บหมากรุกแบบ static พร้อม Vercel Functions สำหรับเรียกโมเดลจาก Gemini Enterprise และ Claude Lite โดย API keys อยู่ฝั่ง server ใน Vercel Environment Variables ไม่ถูกส่งไปยัง browser หรือเก็บใน GitHub

## Deploy บน Vercel

1. Import repository `kapomtong/chesss` ใน Vercel แล้ว deploy เป็นโปรเจกต์ Node.js (ไม่ต้องตั้ง build command สำหรับหน้าเว็บ)
2. ใน Project Settings → Environment Variables เพิ่ม 2 ค่า โดยใช้ค่าจากผู้ให้บริการ แล้วเลือก Environment ที่ต้องการ (`Production`, `Preview` และ `Development`):
   - `GEMINI_ENTERPRISE_API_KEY` — API key สำหรับ Gemini Enterprise
   - `CLAUDE_LITE_API_KEY` — API key สำหรับ Claude Lite
3. ตั้ง Type เป็น `Sensitive` หรือ `Encrypted` และ Redeploy หลังบันทึก environment variables
4. เปิดเว็บ → ตั้งค่า Lichess token → กด “ดึงรายการโมเดล” แล้วเลือกโมเดลที่ต้องการ

`/api/models` ดึงรายการจากทั้งสอง API พร้อมกัน หากผู้ให้บริการรายหนึ่งไม่พร้อม ระบบยังใช้รายการจากอีกรายได้ หน้าเว็บจะเลือกโมเดล Gemini ก่อนและ Claude เป็นตัวสำรองโดยอัตโนมัติ และจะลองโมเดลถัดไปเมื่อคำขอล้มเหลว

**ความปลอดภัย:** API routes เรียกใช้ keys ฝั่ง server จึงควรคง Vercel Deployment Protection/SSO ไว้ โดยเฉพาะเมื่อตั้ง custom domain สาธารณะ และอย่าเปิด proxy เป็น public endpoint โดยไม่จำกัดการเข้าถึง

## ทดสอบในเครื่อง

ติดตั้ง Vercel CLI แล้วเชื่อมโปรเจกต์ด้วย `vercel link` จากนั้นดึง environment variables ด้วย `vercel env pull .env.local` และรัน `vercel dev` อย่า commit `.env.local` หรือไฟล์ environment ใด ๆ

## Chess library

`chess.js` ถูก bundle ไว้ใน `vendor/chess.js` ทำให้การโหลด/กติกาหมากรุกไม่พึ่ง CDN ภายนอก ส่วน Stockfish ยังคงเป็น engine เสริม และจะ fallback ไป internal search หาก worker/CDN ของ Stockfish ใช้งานไม่ได้
