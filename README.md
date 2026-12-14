# PuffyTrip ✈️

เว็บแอปวางแผนทริปท่องเที่ยวสไตล์การ์ตูนพาสเทล รองรับ Google Login, แผนที่ 2-3 ชั้นแบบ Interactive, จัดการงบประมาณ/หารบิล พร้อมระบบแจ้งเตือน Web Push

- **Production:** `https://trip.saithanp.online` (Cloudflare Workers + D1)
- **Local Docker:** `http://localhost:3200`

> สำหรับรายละเอียดกฎการออกแบบ UI, ระบบเสียงกดปุ่ม/Dropdown/ติ๊ก (`GlobalUiSoundEffects`), เอฟเฟกต์วาปพายุดอกไม้, สถาปัตยกรรมไฟล์ และขั้นตอน Deploy ดูฉบับเต็มได้ที่ [AGENTS.md](./AGENTS.md)

## Quick Commands

```bash
# ตรวจสอบโค้ด
npm run lint

# พัฒนาบนเครื่อง (Next.js dev)
npm run dev

# Build สำหรับ Cloudflare Static Export (./out)
npm run cf:build

# รันด้วย Docker (พอร์ต 3200 -> 3000)
docker compose up -d --build
```
