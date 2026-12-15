<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

---

# PuffyTrip — Project Memory, Design System & Engineering Guide

คู่มือและข้อกำหนดหลักของโปรเจกต์ **PuffyTrip** (`d:\Travel-Plan-WEB`) สำหรับการพัฒนา ปรับปรุง UI/UX, เสียงประกอบ, แผนที่, Auth/Admin และการ Deploy

## 1. Visual Theme & Brand Identity
- **Theme:** Pastel Cartoon น่ารักสดใส พร้อมแอนิเมชันนุ่มนวลและ SVG Mascots ([Mascots.tsx](src/components/cartoon/Mascots.tsx))
- **Palette:**
  - พื้นหลังหลัก: Cream `#FFF9F0`, Milk `#FFFFFF`
  - สีพาสเทลหลัก: Pink (`#FF8FAB` / `#FFD6E8`), Sky Blue (`#7CC6FE` / `#D6EEFF`), Yellow (`#FFD166` / `#FFF3B0`), Lavender (`#B185DB` / `#EDE2FF`)
  - สีตัวอักษรหลัก: Plum Ink `#4A3B52`
  - สีน้ำตาลอบอุ่น (หมี / ประตู / ปุ่มสวิตช์ยอดเงิน): `#A47148`, `#8B5A2B`, `#6B4226`, `#5C3A21`
- **Typography ([layout.tsx](src/app/layout.tsx)):** Google Fonts `Fredoka` (Latin) + `Mali` (Thai/Latin)
- **App Icon & Branding:** ไอคอนเครื่องบินการ์ตูน (`/plane-icon.svg`, `/apple-icon.png`) และ Footer ด้านล่างสุด `By James` + `BrownBearIcon`
- **CSS Helpers ([globals.css](src/app/globals.css)):** ใช้คลาส `.cartoon-card` และ `.cartoon-btn`

### 1.5 กฎเหล็กเรื่อง Icon (Custom Cute Pastel Icons Only)
- **ห้ามใช้ Icon สำเร็จรูปทั่วไปหรือ Emoji ธรรมดาที่ซ้ำกับเว็บอื่น** สำหรับไอคอนหลักของฟีเจอร์, แท็บ, ปุ่มนำทาง, หัวข้อการ์ด และส่วนสำคัญของระบบ — **ต้องออกแบบและวาดขึ้นมาใหม่เองในสไตล์การ์ตูนพาสเทลน่ารักขยับได้ของ PuffyTrip เสมอ**
- **สเปกมาตรฐานของ Custom Animated GIF (`public/icons/*.gif`):**
  - ขนาด `64×64 px`, พื้นหลังโปร่งใส (`transparent`), 12 เฟรมวนลูป (`80ms/frame`), ไฟล์เบา ~4–5 KB
  - ใช้โทนสีพาสเทลของเว็บ + เส้นขอบการ์ตูนสี `#4A3B52` / `#9D2B54` + หน้าตาน่ารักและประกายดาววิบวับ
- **คลังไอคอน Custom ปัจจุบันใน `public/icons/`:**
  - แท็บในทริป: `tab-plan.gif`, `pin-pending.gif`, `tab-photos.gif`, `tab-budget.gif`, `tab-packing.gif`, `tab-info.gif`, `day-sun.gif`
  - นำทาง & แจ้งเตือน: `nav-bell.gif`, `nav-admin.gif`, `nav-profile.gif`, `nav-create.gif`, `nav-trip.gif`
  - หน้า Admin: `admin-users.gif`, `admin-logs.gif`, `admin-db.gif`
- **เวลาใส่ `<img>` สำหรับ `.gif`:** ใส่ `/* eslint-disable-next-line @next/next/no-img-element */` เหนือแท็ก `<img>` เสมอเพื่อไม่ให้เกิด lint warning

### 1.6 กฎเหล็กของหน้าต่าง Popup (Form Modals vs Info/Viewer Modals)
- **หน้าต่างแบบกรอกข้อมูล (มีปุ่ม `บันทึก` + `ยกเลิก`):**
  - **ห้ามมีปุ่มกากบาท (`×`) ที่มุมขวาบน** (เช่น เพิ่ม/แก้ไขสถานที่, สร้าง/แก้ไขทริป, เพิ่ม/แก้ไขบิล, ลบทริป, อัปโหลดรูปหลังเชื่อม Drive) เพื่อป้องกันการกดปิดพลาด
  - **ต้องใช้โครงสร้าง 2 ส่วนผ่าน `FormModalShell` ([FormModalShell.tsx](src/components/ui/FormModalShell.tsx)):** ส่วนบนเลื่อน Scroll ได้ (`flex-1 overflow-y-auto`) และส่วนล่างปักหมุดแถบปุ่ม **`ยกเลิก` + `บันทึก`** ค้างไว้ (`shrink-0`)
  - **ยืนยันก่อนยกเลิกเมื่อมีการแก้ไข:** ถ้า `!isDirty` ให้ออกทันที แต่ถ้า `isDirty` ให้ถามยืนยัน (`กรอกต่อ` / `ยืนยันยกเลิก`) ก่อนปิด
- **หน้าต่างแสดงข้อมูล / รายละเอียด / ตัวดูรูป (ไม่มีปุ่ม `บันทึก` / `ยกเลิก`):**
  - **ให้มีเฉพาะปุ่มกากบาท (`×`) ที่มุมขวาบนเท่านั้น** (เช่น `UserActivityModal`, `InviteModal`, `ManageMembersModal`, `MemberExpenseDetailModal`, `PayExpenseModal`, `PhotoLightboxModal`, `TripRecapOverlay`) **ห้ามใส่ปุ่ม `ปิด` ซ้ำซ้อนที่มุมล่างขวา**
  - กรณี Popup แจ้งเตือน/ขอสิทธิ์ที่มีปุ่มดำเนินการด้านล่างชัดเจนอยู่แล้ว (เช่น `NotificationPermissionModal` ที่มี `ไว้คราวหลัง` / `รับทราบแล้ว!`) ไม่ต้องมีปุ่ม `×` มุมขวาบนซ้ำซ้อน

---

## 2. Sound Design System (สำคัญมากสำหรับทุกฟีเจอร์และปุ่มใหม่)

**ระบบเสียงทั้งหมดใช้ Web Audio API สังเคราะห์เสียงสดใน [map-sound.ts](src/lib/utils/map-sound.ts) และควบคุมทั่วทั้งแอปผ่าน [GlobalUiSoundEffects.tsx](src/components/ui/GlobalUiSoundEffects.tsx) ที่ติดตั้งใน [layout.tsx](src/app/layout.tsx)**

### กฎเหล็กของเสียงในโปรเจกต์นี้
1. **ปุ่มและฟังก์ชันทั่วไปต้องดังเฉพาะเมื่อ "กดลงไป" เท่านั้น (`click` / `pointerdown` / `change`) — ห้ามดังเมื่อแค่เอาเมาส์ไปวางโดน (`hover`)**
2. **ข้อยกเว้นที่มีเสียง Hover/แตะ ได้เฉพาะ 2 จุดเท่านั้น:**
   - **ประตูสีน้ำตาล "ออกจากระบบ" ([BrownDoorLogoutButton.tsx](src/components/auth/BrownDoorLogoutButton.tsx)):** เอาเมาส์วาง/นิ้วแตะแล้วประตูแง้มเปิดพร้อมเสียง `playDoorOpenSound()` (ตัวอ้างอิงโทนเสียงน่ารักของทั้งเว็บ)
   - **พื้นที่จังหวัด/อำเภอในแผนที่ ([PastelTripMap.tsx](src/components/map/PastelTripMap.tsx)):** เล่นเสียงแผ่นดินขยับ `playEarthShiftSound("hover" | "thud")`

### ตารางประเภทเสียงที่ต้องใช้ให้ตรงตามชนิด UI
| ประเภท UI | ฟังก์ชันเสียงใน `map-sound.ts` | ลักษณะเสียง | วิธีผูกใช้งาน |
|---|---|---|---|
| **ปุ่ม/ลิงก์/แท็บ/ฟังก์ชันทั่วไป** | `playUiPressSound()` | เคาะไม้นุ่มๆ + กระดิ่งใสพาสเทล (โทนเดียวกับประตู) | ทำงานอัตโนมัติบน `<button>`, `<a>`, `[role="button"]`, `<summary>` |
| **ปุ่ม Dropdown & ตัวเลือก** | `playDropdownTapSound("open" \| "pick")` | เสียงไม้เคาะแบบ **"แต๊กๆ"** 2 จังหวะ | อัตโนมัติสำหรับ `<select>` (`pointerdown` + `change`) และปุ่มที่มี `aria-expanded` / `aria-haspopup` หรือใส่ `data-ui-sound="dropdown"` / `data-ui-sound="dropdown-item"` |
| **ช่องติ๊ก / เช็กลิสต์ / สวิตช์** | `playTickCheckSound(checked)` | เปิด/ติ๊ก ON: `"ติ๊ง-ปิ๊ง!"` ใสเด้ง / OFF: `"ปุ๊บ"` นุ่มๆ | อัตโนมัติสำหรับ `<input type="checkbox\|radio">` และปุ่มที่มี `role="checkbox\|switch"` หรือใส่ `data-ui-sound="tick-on"` / `data-ui-sound="tick-off"` |
| **ปุ่มหัวใจ / ถูกใจ** | `playHeartVoteSound(liked)` | กดใจ: ตึ๊ก-ตัก + ปิ๊งใสไล่ขึ้นหวาน / เอาออก: `"ปุ๊บ"` นุ่มๆ | ใส่ `data-ui-sound={voted ? "heart-off" : "heart-on"}` |
| **ปุ่มเพิ่ม / บวก (`+`)** | `playAddPlusSound()` | ป๊อปไม้ใส + ปิ๊งขาขึ้นสดใส | ใส่ `data-ui-sound="add"` บนปุ่ม `+`, `เพิ่มสถานที่`, `สร้างแพลน`, `เพิ่มบิลใหม่`, ซูม `+` |
| **ปุ่มยกเลิก / ปุ่มปิด (`X`)** | `playCancelBackSound()` | เคาะไม้นุ่ม + โน้ตปิดลงต่ำน่ารัก (ปุ่มยกเลิกใช้ `.cartoon-btn` ขอบ `#E5D4FF` เงา `#D8B4FE`, ปุ่ม `X` ปิดหน้าต่างใช้ `.cartoon-btn` กลมชมพูพาสเทลขอบ `#FFB5CC` เงา `#FF8FAB`) | ใส่ `data-ui-sound="cancel"` หรือข้อความ `"ยกเลิก"` / `"cancel"` / `"ปิด"` / `aria-label` มีคำว่า `"ปิด"` / `"close"` |
| **ประตูออกจากระบบ** | `playDoorOpenSound()` | เสียงกลอนไม้ + บานพับประตูการ์ตูน + วิ้งใส | ใส่ `data-ui-sound="door"` บนปุ่มประตูเพื่อกันเสียงซ้ำ |
| **วาปเข้า/ออกจากระบบ** | `playFloralPortalSound("enter" \| "exit")` | ลมพายุดอกไม้ + โน้ตอาร์เพจจิโอ | เรียกผ่าน `triggerFloralPortalNavigation()` |
| **แผนที่ยกนูน/กดหมุด** | `playEarthShiftSound("hover" \| "thud")` | เสียงแผ่นดินไหวทุ้มลึก (ไม่มีปุ่มปิดเสียง) | เรียกตรงใน `PastelTripMap.tsx` |

### แนวทางเมื่อสร้างปุ่มหรือคอมโพเนนต์ใหม่ในอนาคต
- ใช้แท็ก `<button>`, `<a>`, `<select>`, `<input type="checkbox">` ตามมาตรฐาน แล้ว `GlobalUiSoundEffects` จะเล่นเสียงให้ตรงประเภทอัตโนมัติ
- ถ้าทำปุ่มติ๊กหรือปุ่มสวิตช์เอง (เช่น เช็กลิสต์, สถานะจ่ายแล้ว) ให้ใส่ `data-ui-sound={isChecked ? "tick-off" : "tick-on"}` (หรือ `role="switch"` + `aria-checked`)
- ถ้าทำ Custom Dropdown เอง ให้ปุ่มเปิดใส่ `aria-expanded` หรือ `data-ui-sound="dropdown"` และปุ่มตัวเลือกข้างในใส่ `data-ui-sound="dropdown-item"`
- ถ้ามีปุ่มที่เล่นเสียงเฉพาะของตัวเองอยู่แล้ว ให้ใส่ `data-ui-sound="none"` เพื่อไม่ให้เสียงซ้อน

---

## 3. Portal Transition (ประตูมิติพายุดอกไม้) & Logout Door
- **ปุ่มออกจากระบบทุกหน้า ([BrownDoorLogoutButton.tsx](src/components/auth/BrownDoorLogoutButton.tsx)):**
  - รูปประตูไม้สีน้ำตาลแบบ 3D (`rotateY(-64deg)`) เปิดแง้มเผยแสง/ดอกไม้ด้านใน + คำว่า **`ออกจากระบบ`** สีน้ำตาลอยู่ด้านล่างเสมอ
  - ใช้ครบทุกหน้า: [TopNavbar.tsx](src/components/trip/TopNavbar.tsx), [admin/page.tsx](src/app/admin/page.tsx), [profile/page.tsx](src/app/profile/page.tsx), [LoginView.tsx](src/components/auth/LoginView.tsx), [JoinTripClient.tsx](src/components/trip/JoinTripClient.tsx), [page.tsx](src/app/page.tsx)
- **ประตูมิติพายุดอกไม้ ([FloralPortalTransition.tsx](src/components/auth/FloralPortalTransition.tsx)):**
  - ใช้ `<canvas>` ความละเอียด 1x + Sprite cache (52 ดอกไม้ + 20 เส้นแสง) + GPU `scale3d` บน `#puffytrip-stage` ใน [layout.tsx](src/app/layout.tsx)
  - **ตรงกลางจอต้องโปร่งใส 100% (`rgba(..., 0)`) และห้ามมีข้อความบังกลางจอ** โดยไล่เฉดสีพาสเทลรอบขอบนอกแทน
  - จังหวะเวลา ~1.62 วินาที: ดูด Zoom เข้า (`640ms`) -> พักเปลี่ยนหน้าให้ DOM เสร็จ (`360ms`) -> Zoom พุ่งเข้าหน้าปลายทางพร้อมขอบพายุดอกไม้ค่อยๆ จาง (`620ms`)

---

## 4. Core Features & Architecture
- **Auth, Signed Session & Security Forensics ([LoginView.tsx](src/components/auth/LoginView.tsx), [admin/page.tsx](src/app/admin/page.tsx), [access-logger.ts](src/lib/access-logger.ts)):**
  - บังคับล็อกอินผ่าน Google OAuth (`NEXT_PUBLIC_GOOGLE_CLIENT_ID`) ก่อนเข้าดูทริป และยืนยันตัวตนฝั่ง Server ด้วย HMAC-SHA256 Signed `HttpOnly` Cookie (`puffytrip_auth_sig`) พร้อมตรวจ `x-forwarded-proto` ให้รองรับ HTTPS หลัง Proxy/Tunnel
  - ป้องกัน Login/Logout Race Condition ด้วย `loginEpochRef`, `isSigningOut` และ `isDeepLinkNext` เพื่อให้ Admin (`kingofgun0058@gmail.com`) เลือกไปหน้า Trip หรือ Admin ได้โดยไม่เด้งวน
  - ระบบ Forensics (`user_access_traces` และ `activity_logs` พร้อมคอลัมน์ `ip_address`, `request_url`, `http_method`, `status_code`, `user_agent`) บันทึกการเข้าถึงแบบจำกัดสูงสุด `1,000` รายการต่อ User และติดตาม Request ที่ถูกปฏิเสธ (`401`/`403`) ในหน้า `/admin`
  - หน้า `/admin` แสดง **Total Storage** รวมทุก D1 Database ในบัญชี Cloudflare Free (`puffytrip-db`, `thida-wedding-db`, `stock`) เทียบโควตา **`5.00 GB`** (`500 MB` ต่อ 1 DB) ด้วยหน่วยฐาน `1000` (kB/MB/GB) ให้ตรงกับ Cloudflare Dashboard และแสดงพื้นที่ว่างดิสก์เมื่อรันบน Windows Local Host / Docker
- **Trip Plan, Place & UX Standards:**
  - แถบนำทางหลัก 6 แท็บใช้ Custom Animated GIF Icons (`แพลน`, `รอลงแพลน`, `รูปภาพ`, `งบ & หารบิล` รูปปึกเงินมีปีก, `กระเป๋า`, `รายละเอียด`) และหัวข้อวันใช้ `day-sun.gif`
  - แสดงวันที่ปฏิทินไทยจริงกำกับคู่กับ `Day N` เสมอผ่าน `formatTripDayDate` (เช่น `พฤ. 31 ธ.ค. 2569`)
  - ข้อมูลเพิ่มเติมของสถานที่ใช้หัวข้อแบบติ๊กเลือกชื่อเดียว (`PLACE_EXTRA_TOPICS`) หรือเพิ่มหัวข้อเองได้ รองรับหลายรายการต่อหัวข้อ แยก **ช่อง 1 (ข้อความ/ราคา)** และ **ช่อง 2 (ลิงก์)** พร้อม Floating Speech-Bubble Tooltip แนะนำอัตโนมัติ (รองรับทั้ง Desktop/Mobile) และแสดงผลในทริปแบบเรียบสะอาดไร้กรอบ/ไร้ไอคอนในรูปแบบ `หัวข้อ : เนื้อหาของเรา`
- **Trip Selection & Lifecycle ([trip-dates.ts](src/lib/utils/trip-dates.ts), [TopNavbar.tsx](src/components/trip/TopNavbar.tsx)):**
  - หน้าหลักแสดงทริปที่ยังไม่จบหรือเลยกำหนดไม่เกิน 7 วัน + Dropdown พร้อมวัน Count Down
  - ทริปเก่ากว่า 7 วันดูย้อนหลังได้ในหน้า Profile (`/profile`)
  - เฉพาะหัวหน้าทริปเท่านั้นที่ลบและพิมพ์ยืนยันชื่อทริปก่อนลบได้ ([DeleteTripModal.tsx](src/components/trip/DeleteTripModal.tsx)), แก้รูปปกบีบอัดรูป (`image-compress.ts`), แก้ช่วงวัน (Date picker ช่องเดียวกดเลือกเริ่ม-จบ), จัดการสิทธิ์สมาชิก (`ManageMembersModal.tsx`), ส่งคำเชิญ `/join/[code]`
- **Interactive Maps ([PastelTripMap.tsx](src/components/map/PastelTripMap.tsx), [MapDecorations.tsx](src/components/map/MapDecorations.tsx), [TravelAtlasSection.tsx](src/components/profile/TravelAtlasSection.tsx)):**
  - แผนที่ 2-3 ชั้น (ประเทศ -> จังหวัด/มณฑล -> อำเภอ/เขต) ใช้ข้อมูลพื้นที่ใน [hardcoded-regions.ts](src/lib/maps/hardcoded-regions.ts) + [th-catalog.json](src/lib/maps/th-catalog.json) / [jp-catalog.json](src/lib/maps/jp-catalog.json)
  - จังหวัดที่มีในทริปนูนเด่นสีพาสเทลต่างกัน จังหวัดที่ไม่มีในทริปห้ามกดเข้าไปชั้นอำเภอได้ มีปุ่มซูมเฉพาะ `+`/`-` ทีละ 10%, การ์ดของหวานน่ารักตอน hover/กดค้างแสดงรายชื่อสถานที่, และการตกแต่งการ์ตูน
  - ปักหมุด Google Maps (`resolve-map-link`) ดึงชื่อ/พิกัด/วาดไอคอนการ์ตูนอัตโนมัติ (`cartoonize-icon.ts`), หัวใจเริ่มที่ `0`
- **Expenses & Split Bills ([TripRightPanel.tsx](src/components/trip/TripRightPanel.tsx), [ExpenseModal.tsx](src/components/trip/ExpenseModal.tsx), [PayExpenseModal.tsx](src/components/trip/PayExpenseModal.tsx)):**
  - สวิตช์มุมมอง **`ยอดใช้จ่าย | ค้างจ่าย`** โทนหมีสีน้ำตาล, ซ่อนคนยอด 0, กดดูรายการรายคนได้ (`MemberExpenseDetailModal.tsx`), แจ้งปุ่ม "จ่ายเงิน" ใต้หัวทริปเมื่อมีคนค้างจ่าย
  - รองรับหารเท่า/ไม่เท่า, ระบุ PromptPay / บัญชีธนาคารไทยพร้อมโลโก้การ์ตูน ([thai-banks.tsx](src/lib/constants/thai-banks.tsx)) / อัปโหลดรูป QR Code เอง
- **Device Web Push ([NotificationCenter.tsx](src/components/trip/NotificationCenter.tsx), [useTripNotifications.ts](src/lib/hooks/useTripNotifications.ts), [public/sw.js](public/sw.js)):**
  - แจ้งเตือนระดับอุปกรณ์ผ่าน VAPID Web Push พร้อม Popup ขอสิทธิ์หลัง Login และจัดการเมนูแจ้งเตือนไม่ให้ตกจอบนมือถือ

---

## 5. Dual Hosting & Failover Setup (Cloudflare Workers + Windows Local Host + Docker)
1. **Cloudflare Production (`https://trip.saithanp.online`)**
   - Worker entry: [cloudflare/worker.js](cloudflare/worker.js) + Schema: [cloudflare/schema.sql](cloudflare/schema.sql) + Config: [wrangler.jsonc](wrangler.jsonc) พร้อม Cloudflare WAF ป้องกันการยิงรัว
   - Static Export build: `npm run cf:build` ([scripts/cf-build.mjs](scripts/cf-build.mjs) ย้าย `src/app/api` และ `src/app/auth` ชั่วคราวระหว่าง build `CF_EXPORT=1` เพื่อสร้าง `./out`) แล้วอัปโหลดไฟล์จาก `./out` เข้าตาราง `static_assets` ใน D1 (`puffytrip-db`) ผ่าน `/api/seed-static` (ใช้ `DEPLOY_TOKEN` ชั่วคราวตอน seed แล้วถอดออกทันทีหลังเสร็จ + Purge Zone Cache)
   - **Worker Bindings ที่ต้องคงไว้เสมอ (ห้ามทำหายเวลาอัปเดต Worker):**
     - D1: `DB` (`puffytrip-db`), `DB_WEDDING` (`thida-wedding-db`), `DB_STOCK` (`stock`)
     - Vars/Secrets: `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_JWK`
   - HTML เสิร์ฟด้วย `Cache-Control: public, max-age=0, must-revalidate` และใช้ `caches.default` เฉพาะ `/_next/static/*` และ `/maps/*` เพื่อไม่ให้ผู้ใช้ติดแคช HTML เก่าหลัง Deploy
2. **Windows Local Host + Cloudflare Tunnel (`PUFFYTRIP_STORAGE_MODE=local`)**
   - ใช้เป็นโหมดสำรองเมื่อ Cloudflare/D1 ติด Rate Limit โดยรัน `scripts/host-windows.ps1` (ผูก Windows Scheduled Tasks + NTFS Junctions) ผ่าน Cloudflare Tunnel `puffytrip-failover`
   - ซิงค์ข้อมูลระหว่าง D1 และ SQLite (`.data/`) ด้วย `scripts/db-sync.mjs` (`npm run db:backup`, `npm run db:export-sql`, `import-sql`)
   - **ข้อควรระวัง:** ต้องรัน `npm run host:stop` (`scripts/stop-windows.ps1`) ก่อนรัน `npm run build` เสมอเพื่อไม่ให้เกิดไฟล์ล็อก `EBUSY`
3. **Local Docker (`http://localhost:3200`)**
   - รันด้วย `docker compose up -d --build` ([docker-compose.yml](docker-compose.yml), [Dockerfile](Dockerfile))
   - Container ชื่อ `puffytrip-web` พอร์ต `3200:3000`, `restart: unless-stopped`, Volume `puffytrip_data:/app/.data`
   - Route `/api/health` ([src/app/api/health/route.ts](src/app/api/health/route.ts)) ใช้ `await connection()` เพื่อบังคับ Dynamic calculation ใน Next.js `cacheComponents: true`
4. **Verification Checklist Before Finishing Changes:**
   - รัน `npm run lint` (0 errors) และ `npm run cf:build` (หรือ `npm run build` ในโหมด Local)
   - Deploy Cloudflare (ถ้าแก้ UI/Static ให้ seed `./out` + ถอด `DEPLOY_TOKEN` + Purge Cache) หรืออัปเดต Windows Local Host
   - Push ขึ้น GitHub `main` และ `docker compose up -d --build` (ถ้าใช้ Docker)
   - ตรวจเช็ค HTTP `200` ที่ `/`, `/login`, `/api/health` และ `401` ที่ `/api/state` (เมื่อยังไม่ล็อกอิน)


---

## 6. Versioning Standard (SemVer) & Dual Theme Standard (`v1.0.0`)

- **Semantic Versioning (`X.Y.Z`) — ต้องอัปเดตใน `package.json`, Footer (`layout.tsx`), และหน้า `/admin` ทุกครั้งที่ออกเวอร์ชัน:**
  - **`X.0.0` (Major Change):** เปลี่ยนสถาปัตยกรรมหลัก, เพิ่มโหมด/ธีมหลักใหม่ทั้งระบบ, หรือเปลี่ยนโครงสร้างใหญ่ (เช่น `v1.0.0` เปิดตัว Obsidian Luxury Dark Theme)
  - **`0.X.0` (Minor Change):** เพิ่มฟีเจอร์ใหม่หรือปรับปรุงความสามารถโดยไม่กระทบโครงสร้างหลัก
  - **`0.0.X` (Patch / Bug Fix):** แก้บัค, ปรับ Performance, หรือแก้ไขรายละเอียดเล็กน้อย
- **Dual Theme Standard (Pastel Light vs Obsidian Luxury Dark):**
  - สลับธีมผ่าน `ThemeProvider` ([theme-provider.tsx](src/lib/theme/theme-provider.tsx)) + `ThemeSwitchButton` ([ThemeSwitchButton.tsx](src/components/ui/ThemeSwitchButton.tsx)) บน Navbar ทุกหน้า (จำค่าใน `localStorage` key `puffytrip_theme`)
  - **Obsidian Luxury Dark Palette:** 45% Matte Obsidian (`#111213` / `#1A1B1D`), 20% Smoked Basalt (`#222326` / `#3E4145`), 18% Crimson (`#7A0C18`), 10% Midnight (`#0F1C2E`), 7% Gold (`#D4AF37`) พร้อมฟอนต์ `Prompt` + `Cinzel`
  - **Icons:** ใช้ `<ThemedIcon name="..." />` ([ThemedIcon.tsx](src/components/ui/ThemedIcon.tsx)) แทนการวาง `<img src="/icons/*.gif">` ตรงๆ เพื่อให้สลับระหว่าง GIF พาสเทล (Light) และ Metallic Gold & Crimson SVG (Dark) ได้อัตโนมัติ
