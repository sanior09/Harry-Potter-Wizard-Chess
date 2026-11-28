<div align="center">

<img src="public/favicon.svg" alt="Wizard's Chess Crest" width="84" height="84" />

# ♟️ Hogwarts Wizard's Chess (2D & 3D Blender Edition)

**เกมหมากรุกพ่อมดแห่งฮอกวอตส์ — โมเดลศิลาอัศวินปั้นจาก Blender 4.2 LTS สลับมุมมอง 2D ↔ 3D แบบเรียลไทม์ พร้อมตัวหมากมีชีวิตและระบบฟันทำลายจนหินแตกกระจาย**

[![Live Demo](https://img.shields.io/badge/Play%20Live-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=c89d54)](https://hogwarts-wizards-chess.vercel.app)
[![Blender 4.2](https://img.shields.io/badge/Blender-4.2%20LTS-E87D0D?style=for-the-badge&logo=blender&logoColor=white)](blender/generate_wizard_chess.py)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL%203D-111419?style=for-the-badge&logo=threedotjs&logoColor=white)](src/scene3D.js)
[![Vite](https://img.shields.io/badge/Vite-6.x-646CFF?style=for-the-badge&logo=vite&logoColor=white)](package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-c89d54?style=for-the-badge)](LICENSE)

<br />

<img src="docs/images/hogwarts-chamber-preview.png" alt="Hogwarts Wizard's Chess 3D Chamber Preview" width="100%" />

</div>

---

## ✨ จุดเด่นของหมากรุกพ่อมด (Features)

- **สลับมุมมองเรียลไทม์ 4 โหมด** — สลับระหว่าง **3D ห้องโถง** (หมุน/ซูมกล้องอิสระ), **3D มุมสูง**, **2D แผนผังยุทธวิธี**, และ **โหมดสวมบทบาทหมาก** (มุมกล้องเกาะหลังตัวหมากดั่งด่านป้องกันศิลาอาถรรพ์)
- **กติกาหมากรุกสากลครบถ้วน 100%** — ขับเคลื่อนด้วย `chess.js` รองรับการเข้าป้อม (Castling), กินผ่าน (En Passant), เลื่อนขั้นเบี้ย (Promotion), รุก (Check), รุกฆาต (Checkmate), และอับหมาก (Stalemate)
- **ตัวหมากมีชีวิตและมีอารมณ์ทักท้วง** — ตัวหมากเดินไปยังช่องเป้าหมายเอง พร้อมระบบวิเคราะห์ความเสี่ยง: หากสั่งเดินเข้าช่องที่จะถูกกินฟรีหรือเปิดช่องให้ควีน/เรือถูกทุบฟรี ตัวหมากจะสั่นศีรษะประท้วงและพูดเตือนก่อนเดินจริง
- **การกินตัวแบบต่อสู้และหินแตกกระจาย** — เมื่อมีการกินตัว ผู้โจมตีจะก้าวเข้าประชิด เงื้ออาวุธฟาดใส่เป้าหมายจนแตกเป็นเศษหิน ฝุ่น และประกายไฟ พร้อมขว้างอาวุธของตัวที่ถูกกินกระเด็นข้ามกระดาน และฉากองค์ราชาทิ้งดาบใหญ่ลงพื้นเมื่อถูกรุกฆาต
- **เสียงประกอบสังเคราะห์แบบสด (Web Audio API)** — เสียงหินครูดพื้น เสียงย่ำเท้า เสียงฟันดาบ และเสียงหินแตกกระจายโดยไม่ต้องพึ่งไฟล์เสียงภายนอก
- **AI คู่ต่อสู้ 3 ระดับ + โหมดเล่น 2 คน** — ดวลกับ *ชุดหมากของเชมัส (ฝึกหัด)*, *รอน วีสลีย์ (ระดับกลาง)*, *ศ.มักกอนนากัล (ด่านศิลาอาถรรพ์)* หรือเล่นสลับตา 2 คน (Local PvP)

---

## 🗿 โมเดล 3D ปั้นจาก Blender 4.2 LTS

ทุกตัวหมากถูกเขียนสคริปต์ปั้นด้วย `bmesh` ใน [blender/generate_wizard_chess.py](blender/generate_wizard_chess.py) โดยถอดแบบจากพร็อพหมากรุกยักษ์ใน *แฮร์รี่ พอตเตอร์ กับศิลาอาถรรพ์* (ศิลปะ *Isle of Lewis* & *Gothic Armor*) พร้อมฝังเงาร่องหิน (`COLOR_0` Cavity Shading) และแยกโครงสร้าง `<type>_body` กับ `<type>_weapon` สำหรับแอนิเมชันเงื้ออาวุธฟาดใน Three.js

<div align="center">
  <img src="docs/images/blender-chessmen-lineup.png" alt="6 Sculpted Wizard Chess Archetypes from Blender 4.2" width="100%" />
</div>

| ตัวหมาก | ลักษณะที่ปั้นและอาวุธประจำตัว | ไฟล์โมเดล `.glb` |
| :--- | :--- | :--- |
| **King (องค์ราชา)** | ประทับบนบัลลังก์หลวงทรงสูง มงกุฎโค้งไขว้ เคราแกะสลัก กุมดาบใหญ่ปักลงพื้นหน้าอก (ทิ้งดาบเมื่อถูกรุกฆาต) | [`king.glb`](public/models/king.glb) |
| **Queen (องค์ราชินี)** | ประทับบนบัลลังก์โกธิคยอดแหลม มือซ้ายยกแตะแก้มแบบ *Isle of Lewis* พร้อมดาบใหญ่ยาว (Broadsword) | [`queen.glb`](public/models/queen.glb) |
| **Bishop (บิชอป)** | นักบวชเกราะศิลา สวมหมวก Mitre แยก 2 ยอดทรงเหลี่ยม ถือคัมภีร์และดาบ Arming Sword ตั้งตรง | [`bishop.glb`](public/models/bishop.glb) |
| **Knight (อัศวินม้าศึก)** | ม้าศึกหุ้มเกราะเหล็กท่าผงาดยกสองขาหน้า พร้อมเกราะหน้าม้า (Chanfron), โล่ และอัศวินหมวก Armet ถือดาบยาว | [`knight.glb`](public/models/knight.glb) |
| **Rook (เรือป้อมปราการ)** | ป้อมปราการหินก่ออิฐ หอคอยมุม 4 ด้าน ซุ้มประตูเหล็ก Portcullis ช่องยิงธนู และแขนศิลากุมดาบใหญ่ | [`rook.glb`](public/models/rook.glb) |
| **Pawn (เบี้ยทหารราบ)** | ทหารคุกเข่าแนวหน้า สวมหมวก Kettle-Sallet สนับเข่า โล่หลัง และดาบสั้นไขว้คู่หน้าอก | [`pawn.glb`](public/models/pawn.glb) |

> ไฟล์ต้นฉบับ Blender ทั้งฉาก 32 ตัว: [`blender/wizard_chess_master.blend`](blender/wizard_chess_master.blend) · ไฟล์รวมชุดโมเดลสำหรับเว็บ: [`public/models/wizard_chess_set.glb`](public/models/wizard_chess_set.glb)

---

## 🏗️ สถาปัตยกรรมระบบ (Architecture)

```mermaid
flowchart LR
    Blender["Blender 4.2 LTS\nbmesh + COLOR_0 Cavity"] --> GLB["wizard_chess_set.glb\n(Body + Weapon Hierarchy)"]
    ChessJS["chess.js\nInternational Chess Rules"] --> Controller["src/main.js\nGame Controller"]
    Controller --> Emotion["src/chessPersonalities.js\nBlunder & Discovered Threat AI"]
    Controller --> AI["src/chessAI.js\nMinimax Alpha-Beta (3 Tiers)"]
    GLB --> Scene3D["src/scene3D.js\nThree.js Chamber & Shatter Physics"]
    Controller <--> Scene3D
    Controller <--> Board2D["src/board2D.js\n2D Tactical Board & SVGs"]
    Scene3D --> Audio["src/soundEngine.js\nProcedural Web Audio"]
```

---

## 🚀 วิธีติดตั้งและรันใช้งาน (Quick Start)

### 1. รันตัวเกมผ่าน Node.js / Vite
```bash
git clone https://github.com/sanior09/Harry-Potter-Wizard-Chess.git
cd Harry-Potter-Wizard-Chess
npm install
npm run dev
```
จากนั้นเปิดเบราว์เซอร์ไปที่ `http://localhost:5173` (บน Windows สามารถดับเบิลคลิก [`START_GAME.bat`](START_GAME.bat) ได้ทันที)

### 2. ปรับแต่งและ Export โมเดล 3D จาก Blender ใหม่
```bash
blender --background --python blender/generate_wizard_chess.py
```
หรือดับเบิลคลิก [`OPEN_BLENDER_MODELS.bat`](OPEN_BLENDER_MODELS.bat) เพื่อเปิดไฟล์ [`blender/wizard_chess_master.blend`](blender/wizard_chess_master.blend) ในโปรแกรม Blender โดยตรง

---

## 📁 โครงสร้างโปรเจกต์

```text
Harry-Potter-Wizard-Chess/
├── blender/
│   ├── generate_wizard_chess.py      # สคริปต์ปั้นโมเดลทั้ง 6 แบบและประกอบฉาก 32 ตัว
│   └── wizard_chess_master.blend     # ไฟล์ต้นฉบับ Blender 4.2 LTS
├── docs/images/                      # ภาพเรนเดอร์โชว์บน GitHub
├── public/
│   ├── favicon.svg                   # ไอคอนตรามงกุฎองค์ราชาศิลา
│   ├── og-preview.png                # ภาพปกแชร์ลิงก์
│   └── models/                       # ไฟล์ .glb ส่งออกจาก Blender
├── src/
│   ├── main.js                       # ตัวควบคุมเกม สลับมุมมอง 2D/3D และเทิร์นการเดิน
│   ├── scene3D.js                    # ฉากห้องโถง Three.js แอนิเมชันต่อสู้ และฟิสิกส์เศษหิน
│   ├── board2D.js                    # กระดานยุทธวิธี 2D พร้อม SVG แกะสลัก
│   ├── chessPersonalities.js         # ระบบวิเคราะห์อารมณ์ตัวหมากและคำประท้วง
│   ├── chessAI.js                    # ปัญญาประดิษฐ์ Minimax + Alpha-Beta
│   ├── soundEngine.js                # ซินธิไซเซอร์เสียงหินและดาบ (Web Audio API)
│   └── style.css                     # ธีมหินสลักและทองเหลืองรมดำ
├── index.html
├── package.json
└── vercel.json
```

---

<div align="center">
  <sub>สร้างสรรค์เพื่อความบันเทิงและศึกษา 3D WebGL + Blender Procedural Modeling · เปิดเล่นออนไลน์ได้ที่ <a href="https://hogwarts-wizards-chess.vercel.app">hogwarts-wizards-chess.vercel.app</a></sub>
</div>
