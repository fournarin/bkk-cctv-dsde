# กรุงเทพฯ 99 กล้อง (เว็บเวอร์ชันของนรินธร)

หน้าเปิดของเว็บใหม่ ต่อยอดจากข้อมูลของกลุ่ม e3bandonkhumueangv2 แยกจาก `dashboard/` ของกลุ่มทั้งหมด

```sh
npm ci
npm run dev      # เปิด http://localhost:3000
npm run build    # ได้เว็บแบบไฟล์นิ่งใน out/
```

ตัวเลขทุกตัวบนหน้าเว็บมาจาก `src/data/opening.json` สร้างใหม่ได้ด้วย

```sh
python3 scripts/build_opening.py                    # เฉพาะตัวเลข
python3 scripts/build_opening.py --frames <folder>  # ตัวเลขและแผ่นภาพใน public/day
```

`<folder>` คือภาพวันอังคาร 25 ส.ค. 2026 จาก `cctv_images.zip` วางเป็น `<camera_id>/20260825_HHMMSS.jpg`
ภาพที่ขึ้นเว็บย่อเหลือไม่เกิน 176×144 เสมอ เพื่อไม่ให้อ่านป้ายทะเบียนหรือจำหน้าคนได้
