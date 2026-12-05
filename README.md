# Chess Autopilot

หน้าเว็บหมากรุกพร้อม Vercel Functions สำหรับเรียกโมเดลจาก Gemini Enterprise และ Claude Lite ส่วน Stockfish 16 single-thread และ chess.js ถูกเก็บใน repo เพื่อให้โหลดจากโดเมนเดียวกับเว็บ ไม่ต้องพึ่ง CDN ภายนอก

## ให้ Stockfish เป็นคนเลือกทุกตา

1. เปิดเว็บแล้วกด **ตั้งค่า**
2. ตั้ง **โหมดตัดสินใจ** เป็น **Engine เท่านั้น** (ถ้าเลือก Hybrid ระบบจะเรียก AI ก่อน และใช้ Stockfish เมื่อ AI ใช้ไม่ได้เท่านั้น)
3. ตั้ง **เครื่องยนต์** เป็น **Stockfish WASM** แล้วกด **ทดสอบโหลด Stockfish** ในคอนโซลควรขึ้น “Stockfish พร้อมใช้งาน”
4. ค่า **Stockfish URL** ควรเป็น `/vendor/stockfish-nnue-16-single.js` ซึ่งชี้ไปไฟล์ที่ deploy มาพร้อม repo อยู่แล้ว ไม่ต้องกรอก URL ภายนอก
5. เริ่มเกมผ่านแท็บ **บอท vs คน** หรือ **AI vs AI** ด้วยบัญชี BOT และ Token ที่มีสิทธิ์ `bot:play`

**ข้อจำกัด Lichess:** Board API ใช้กับบัญชีผู้เล่นทั่วไปได้สำหรับกระดานจริงและ third-party clients แต่ Lichess ห้าม engine assistance ในบัญชีผู้เล่นทั่วไป บัญชีที่ให้ AI/Stockfish เดินอัตโนมัติต้องเป็น BOT และใช้ Bot API ตาม [เอกสาร API/Fair Play ของ Lichess](https://github.com/lichess-org/api/blob/master/doc/specs/lichess-api.yaml).

แท็บ **AI vs AI** จะสร้างเกม Lichess ใหม่ให้อัตโนมัติเมื่อกดปุ่มหลัก โดย Token ฝ่ายขาวท้าบัญชี BOT ฝ่ายดำ แล้ว Token ฝ่ายดำรับคำท้า เกมเป็น unrated และค่าเริ่มต้น 3+2; เปลี่ยนเวลาได้ใน **ตั้งค่า → AI vs AI** ต้องใช้ BOT คนละบัญชีและ Token ทั้งสองฝ่ายที่มีสิทธิ์ `bot:play`; เปิด `challenge:write` สำหรับ Token ที่สร้างหรือรับคำท้า Stream, move, resign และ abort ใช้ Bot API อย่าเปิด **เล่นในเครื่อง (ไม่ใช้ Lichess)** เพราะจะไม่ส่งคำสั่งไป Lichess

หากมีเกมที่เริ่มแล้วอยู่ก่อน ให้ใส่ลิงก์ในช่อง **ลิงก์เกม Lichess ที่มีอยู่** แล้วกด **เชื่อมต่อเกมที่มีอยู่** แทนปุ่มสร้างเกมใหม่ โดยทั้งสอง Token ต้องเป็นของ BOT ที่เข้าร่วมเกมนั้น

สำหรับ **บอท vs คน** ให้ใช้บัญชี BOT ที่เข้าร่วมเกมอยู่ พร้อม Token ที่มีสิทธิ์ `bot:play` และลิงก์เกมที่กำลังเล่นอยู่ เกมที่ยังเป็นคำเชิญต้องตอบรับและเริ่มเกมใน Lichess ก่อน จากนั้นจึงใส่ลิงก์เกม

## Deploy บน Vercel

1. Import repository `kapomtong/chesss` ใน Vercel แล้ว deploy เป็นโปรเจกต์ Node.js (ไม่ต้องตั้ง build command สำหรับหน้าเว็บ)
2. ใน Project Settings → Environment Variables ตั้งค่าจากผู้ให้บริการ:
   - `GEMINI_ENTERPRISE_API_KEY` — API key สำหรับ Gemini Enterprise
   - `CLAUDE_LITE_API_KEY` — API key สำหรับ Claude Lite
3. ตั้ง Type เป็น `Sensitive` หรือ `Encrypted` และเลือก Environment ที่ต้องการ (`Production`, `Preview` และ `Development`) จากนั้น Redeploy

`/api/models` ดึงรายการจากทั้งสอง API พร้อมกัน หากผู้ให้บริการรายหนึ่งไม่พร้อม ระบบยังใช้รายการจากอีกรายได้ หน้าเว็บจะเลือกโมเดล Gemini ก่อนและ Claude เป็นตัวสำรองโดยอัตโนมัติ และจะลองโมเดลถัดไปเมื่อคำขอล้มเหลว

**ความปลอดภัย:** API routes เรียกใช้ keys ฝั่ง server จึงควรคง Vercel Deployment Protection/SSO ไว้ โดยเฉพาะเมื่อตั้ง custom domain สาธารณะ และอย่าเปิด proxy เป็น public endpoint โดยไม่จำกัดการเข้าถึง

## ทดสอบ Stockfish ในเครื่อง

รัน `./code.sh` แล้วเปิด `http://localhost:8000` เลือก Engine เท่านั้น → Stockfish WASM → ทดสอบโหลด Stockfish ได้โดยไม่ต้องตั้งค่า API keys หากต้องการเรียก LLM ผ่าน Vercel Functions ให้ใช้ `vercel dev` แทน Python static server
