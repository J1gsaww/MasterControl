/* ============================================================
   BEDROOM APP — personal life-management board.
   Cleaned from the original "Jigsaw Workspace" back office: only
   the "ห้องนอน" (bedroom) room survives — a personal task board
   (Diary) plus free-text notes.

   Data layer: localStorage (for local testing). When the app is
   ready to go online, the load/save helpers below are the only
   thing that needs to point at Firebase instead — nothing else in
   this file talks to the storage layer directly.
   ============================================================ */

/* ============================================================
   I18N — app language (TH / EN). Static text is tagged in HTML with
   data-i18n / data-i18n-placeholder / data-i18n-title; dynamic text
   built in JS goes through t(key). Language is saved in localStorage
   and applied across the whole app.
   ============================================================ */
const LANG_STORAGE_KEY = 'app_lang_v1';
let currentLang = 'th';

const MONTHS = {
  th: ["","ม.ค.","ก.พ.","มี.ค.","เม.ย.","พ.ค.","มิ.ย.","ก.ค.","ส.ค.","ก.ย.","ต.ค.","พ.ย.","ธ.ค."],
  en: ["","Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]
};
function monthName(m){ return (MONTHS[currentLang] || MONTHS.th)[m]; }

const I18N = {
  th: {
    'login.title':'เข้าสู่ระบบ', 'login.submit':'เข้าสู่ระบบ',
    'login.hint':'เข้าสู่ระบบด้วยบัญชีเจ้าของร้าน',
    'sidebar.logout':'ออกจากระบบ',
    'task.crumb':'Task Board', 'calendar.crumb':'ปฏิทินรวมกำหนดงานทั้งหมด',
    'note.crumb':'โน้ตอิสระ นึกอะไรออกก็จดไว้', 'setting.crumb':'ตั้งค่าแอป',
    'maincal.crumb':'ปฏิทินรวมกำหนดงานจากทุกห้อง', 'globalnote.crumb':'โน้ตรวม ไม่ผูกกับห้องใด',
    'nav.home':'หน้าหลัก', 'nav.maincal':'ปฏิทินรวม', 'nav.globalnote':'โน้ต', 'nav.notify':'การแจ้งเตือน',
    'nav.interface':'นำเข้า/ส่งออก', 'nav.setting':'ตั้งค่า', 'nav.task':'งาน', 'nav.calendar':'ปฏิทิน', 'nav.note':'โน้ต',
    'ui.category':'หมวดหมู่', 'ui.status':'สถานะ', 'ui.board':'บอร์ด', 'ui.list':'รายการ', 'ui.completed':'เสร็จแล้ว', 'ui.email':'อีเมล', 'ui.password':'รหัสผ่าน',
    'home.crumb':'ภาพรวมงานทั้งหมด', 'home.cards':'การ์ด', 'home.noRoom':'ยังไม่ได้สร้างห้อง', 'home.noCards':'ยังไม่มีการ์ดในห้องนี้',
    'home.showRoom':'แสดงห้อง', 'home.byStatus':'Status', 'home.byCategory':'Category',
    'home.today':'งานที่ต้องทำวันนี้', 'home.today.desc':'รวมงานที่ยังไม่เสร็จจากทุกห้องที่ถึงกำหนดวันนี้', 'home.today.empty':'วันนี้ไม่มีงานถึงกำหนด',
    'home.progress':'ความคืบหน้า', 'home.progress.desc':'สัดส่วนงานที่เสร็จสมบูรณ์เทียบกับงานที่ยังทำอยู่',
    'home.allRooms':'ทุกห้องรวมกัน', 'home.complete':'เสร็จแล้ว', 'home.inProgress':'กำลังทำ', 'home.total':'ทั้งหมด',
    'notify.crumb':'งานที่ใกล้ถึงกำหนดจากทุกห้อง', 'notify.empty':'ยังไม่มีงานที่ใกล้ถึงกำหนด',
    'notify.page.hint':'แสดงงานที่ยังไม่เสร็จและจะถึงกำหนดภายใน {t} (การ์ดที่ตั้งค่าเองจะใช้ค่าของตัวเอง)',
    'notify.ruleLabel':'{d} วัน และ {h} ชั่วโมง',
    'notify.setting.hint':'ตอนเปิดแอปจะแจ้งงานที่ถึงกำหนดภายใน {d} วัน · ส่วนงานที่เหลือไม่ถึง {h} ชั่วโมง จะแจ้งเตือนระหว่างใช้งานด้วย',
    'notify.daysTitle':'ล่วงหน้ากี่วัน', 'notify.daysDesc':'แจ้งเตือนตอนเปิดแอปเท่านั้น',
    'notify.hoursTitle':'ล่วงหน้ากี่ชั่วโมง', 'notify.hoursDesc':'แจ้งเตือนทั้งตอนเปิดแอป และระหว่างใช้งานอยู่',
    'notify.unitDays':'วัน', 'notify.unitHours':'ชั่วโมง',
    'toast.overdue':'เลยกำหนดแล้ว ({n} งาน)', 'toast.hour':'ใกล้ถึงกำหนดในไม่กี่ชั่วโมง ({n} งาน)', 'toast.day':'ใกล้ถึงกำหนด ({n} งาน)',
    'undo.btn':'เลิกทำ', 'undo.left':'เลิกทำได้อีก {n} วินาที',
    'undo.room':'ลบห้อง "{name}" แล้ว',
    'undo.import':'นำเข้าแล้ว — สร้าง {c} · แก้ {u} · ลบ {d}',
    'undo.json':'แทนที่ข้อมูลทั้งหมดแล้ว — {r} ห้อง · {c} การ์ด',
    'toast.more':'และอีก {n} งาน', 'toast.close':'ปิด', 'toast.lockedHint':'ปิดได้ในอีก 5 วินาที',
    'notify.nDays':'{n} วัน', 'notify.nHours':'{n} ชม.', 'notify.nMins':'{n} นาที',
    'notify.left':'เหลืออีก {t}', 'notify.late':'เลยกำหนด {t}', 'notify.now':'ถึงกำหนดแล้ว', 'notify.customTag':'ตั้งค่าเอง',
    'setting.notify':'การแจ้งเตือน', 'setting.notify.desc':'ตั้งค่าว่าจะเริ่มแจ้งเตือนล่วงหน้านานแค่ไหนก่อนถึงกำหนด · งานที่เข้าเงื่อนไขจะไปรวมอยู่ในหน้า Notification · แต่ละการ์ดตั้งค่าแยกของตัวเองได้ในฟอร์มการ์ด',
    'setting.tab.notify':'ตั้งค่าการแจ้งเตือน',
    'if.crumb':'นำข้อมูลออกเป็น CSV และนำกลับเข้ามาเพื่ออัปเดตหรือลบ',
    'if.export':'ส่งออก', 'if.export.all':'ทุกห้อง', 'if.export.btn':'ดาวน์โหลด CSV', 'if.export.done':'ดาวน์โหลดแล้ว {n} การ์ด',
    'if.export.desc':'ดาวน์โหลดการ์ดเป็นไฟล์ CSV (เปิดด้วย Excel ได้ ภาษาไทยไม่เพี้ยน) · เลือกได้ว่าทั้งหมดหรือเฉพาะห้องเดียว · ไฟล์นี้พกข้อมูลการ์ดครบทุกช่อง',
    'if.import':'นำเข้า', 'if.import.apply':'ยืนยันนำเข้า', 'if.chooseFile':'เลือกไฟล์', 'if.noFile':'ยังไม่ได้เลือกไฟล์',
    'if.import.desc':'อัปโหลดไฟล์ CSV ที่แก้แล้ว · แถวที่มี card_id จะถูกอัปเดต · แถวที่ card_id ว่างจะถูกสร้างใหม่ · ใส่ delete ในคอลัมน์ action เพื่อลบแถวนั้น',
    'if.columns':'คอลัมน์ที่ต้องมี: {t} · คอลัมน์วันที่คือ due_<ชื่อ Status> และ time_<ชื่อ Status> · ตอนลบ ระบบจะเทียบทุกเซลล์ที่กรอกไว้กับการ์ดจริง เซลล์ที่เว้นว่างจะไม่ถูกนำมาเทียบ',
    'if.chip.create':'สร้างใหม่', 'if.chip.update':'อัปเดต', 'if.chip.delete':'ลบ', 'if.chip.error':'ข้อผิดพลาด',
    'if.report.errors':'ข้อผิดพลาด', 'if.report.warnings':'คำเตือน', 'if.report.row':'แถว', 'if.report.problem':'ปัญหา',
    'if.report.more':'และอีก {n} รายการ', 'if.report.abort':'ไม่มีการเขียนข้อมูลใด ๆ จนกว่าจะไม่เหลือข้อผิดพลาด',
    'if.confirm':'ยืนยันนำเข้า? สร้างใหม่ {c} · อัปเดต {u} · ลบ {d} — การลบย้อนกลับไม่ได้',
    'if.applied':'นำเข้าสำเร็จ — สร้างใหม่ {c} · อัปเดต {u} · ลบ {d}',
    'if.err.fileType':'ไฟล์ "{t}" ไม่ใช่ .csv',
    'if.err.xlsx':'ไฟล์ Excel (.xlsx/.xls) อ่านไม่ได้ กรุณา Save As เป็น CSV UTF-8 ก่อน',
    'if.err.empty':'ไฟล์ว่าง', 'if.err.noRows':'ไฟล์มีแต่หัวตาราง ไม่มีข้อมูล',
    'if.err.quote':'เครื่องหมายคำพูดในไฟล์ไม่สมดุล อ่านไฟล์ไม่ได้',
    'if.err.read':'อ่านไฟล์ไม่สำเร็จ', 'if.err.parse':'แปลงไฟล์ไม่สำเร็จ',
    'if.err.header':'หัวตารางขาดคอลัมน์: {t}',
    'if.err.cols':'จำนวนคอลัมน์ไม่ตรงกับหัวตาราง (มี {n} ควรเป็น {m})',
    'if.err.action':'action "{t}" ไม่ถูกต้อง (ต้องว่าง, update หรือ delete)',
    'if.err.room':'ไม่พบห้อง room_id "{t}"',
    'if.err.cardNotFound':'ไม่พบการ์ด card_id "{t}" ในห้องนี้',
    'if.err.cardOtherRoom':'card_id "{t}" อยู่ในห้อง "{r}" ไม่ใช่ห้องที่ระบุ',
    'if.err.topic':'topic ว่างไม่ได้',
    'if.err.status':'status "{t}" ไม่มีในห้อง "{r}"',
    'if.err.category':'category "{t}" ไม่มีในห้อง "{r}"',
    'if.err.date':'{c} = "{t}" ไม่ใช่วันที่รูปแบบ YYYY-MM-DD ที่มีอยู่จริง',
    'if.err.time':'{c} = "{t}" ไม่ใช่เวลารูปแบบ HH:MM',
    'if.err.timeNoDate':'มีเวลาของ Status "{t}" แต่ไม่มีวันที่',
    'if.err.completeDue':'ต้องมีวันที่ของ Status "{t}" (Status ที่ล็อกไว้)',
    'if.err.noDueCols':'สร้างการ์ดใหม่ไม่ได้ เพราะไฟล์ไม่มีคอลัมน์ due_{t}',
    'if.err.dueForeignStatus':'คอลัมน์ due_{t} ไม่ใช่ Status ของห้อง "{r}"',
    'if.err.colorMode':'color_mode "{t}" ไม่ถูกต้อง (category, status หรือ custom)',
    'if.err.customColor':'custom_color "{t}" ไม่ใช่รหัสสีแบบ #RRGGBB',
    'if.err.notifyMode':'notify_mode "{t}" ไม่ถูกต้อง (default หรือ custom)',
    'if.err.notifyValue':'notify_days/notify_hours "{t}" ต้องเป็น 1, 3 หรือ 5',
    'if.err.delNoMatch':'ต้องการลบ แต่ไม่พบการ์ดที่ข้อมูลตรงกับแถวนี้ ("{t}")',
    'if.err.delFieldMismatch':'ต้องการลบ แต่ข้อมูลในแถวไม่ตรงกับการ์ดที่มีอยู่ — {t}',
    'if.err.dupTarget':'การ์ด "{t}" ถูกอ้างถึงมากกว่าหนึ่งแถว (แถว {a} และ {b})',
    'if.mm.file':'ในไฟล์', 'if.mm.stored':'ในระบบ',
    'if.err.delAmbiguous':'ต้องการลบ แต่ข้อมูลในแถวตรงกัน {n} การ์ด ("{t}") กรุณาระบุ card_id หรือกรอกคอลัมน์ให้ครบขึ้น',
    'if.err.delNeedKey':'ต้องการลบ แต่ไม่มีทั้ง card_id และ topic ให้ค้นหา',
    'if.err.noChanges':'ไม่มีแถวใดที่เปลี่ยนแปลงข้อมูล',
    'if.err.nothingToExport':'ยังไม่มีห้องให้ส่งออก',
    'if.warn.unknownCols':'คอลัมน์ที่ระบบไม่รู้จักและจะถูกข้าม: {t}',
    'if.warn.roomName':'แถว {r}: room_name "{a}" ไม่ตรงกับชื่อห้องปัจจุบัน "{b}" (ใช้ room_id เป็นหลัก)',
    'ink.title':'สีตัวอักษรบน Status และ Category',
    'ink.desc':'ใช้กับ pill และ chip ทุกที่ที่ตัวอักษรวางบนสีของ Status หรือ Category · แต่ละการ์ดตั้งทับได้เอง',
    'ink.mode.theme':'ตามธีม', 'ink.mode.dark':'เข้ม', 'ink.mode.light':'อ่อน', 'ink.mode.custom':'กำหนดเอง',
    'ink.customHint':'สีนี้จะถูกใช้กับทุก pill และ chip ไม่ว่าพื้นหลังจะเป็นสีอะไร',
    'ink.ok':'ทุกสีอ่านออก (contrast ≥ 4.5:1)',
    'ink.warn':'มี {n} สีที่ตัวอักษรจะอ่านยาก (ต่ำกว่า 4.5:1) — ระบบจะทำตามที่เลือก ไม่แก้ให้อัตโนมัติ',
    'card.textColor':'สีตัวอักษรบน chip และ pill',
    'card.textColor.default':'ตามค่าเริ่มต้น', 'card.textColor.custom':'กำหนดเอง',
    'card.textColor.hint':'contrast กับสี Status ปัจจุบัน {r}:1',
    'card.textColor.low':'อ่านยาก',
    'if.export.json':'ดาวน์โหลด JSON (สำรองทั้งหมด)',
    'if.export.jsonDesc':'JSON พกทุกอย่าง — ห้อง, การ์ด, โน้ต, Status/Category และสี · เป็นไฟล์เดียวที่กู้แอปกลับมาได้ทั้งหมด · CSV พกเฉพาะการ์ด',
    'if.export.jsonDone':'ดาวน์โหลดแล้ว {r} ห้อง',
    'if.import.settings':'กู้การตั้งค่าด้วย (ธีม, โหมดสว่าง/มืด, สีตัวอักษร, โลโก้, ภาษา, โซนเวลา)',
    'if.chip.rooms':'ห้อง', 'if.chip.cards':'การ์ด', 'if.chip.notes':'โน้ต',
    'if.json.replace':'ไฟล์ JSON จะ "แทนที่" ข้อมูลทั้งหมด ไม่ใช่รวมเข้าด้วยกัน — ของเดิม {r} ห้อง {c} การ์ด จะหายไป (กด เลิกทำ ได้ทันทีหลังนำเข้า)',
    'if.json.confirm':'แทนที่ข้อมูลทั้งหมด?\n\nของเดิม: {or} ห้อง · {oc} การ์ด\nของใหม่: {nr} ห้อง · {nc} การ์ด\n\nกด เลิกทำ ได้ภายใน 20 วินาทีหลังนำเข้า',
    'if.json.applied':'นำเข้าแล้ว {r} ห้อง · {c} การ์ด',
    'if.err.jsonParse':'ไฟล์นี้ไม่ใช่ JSON ที่อ่านได้',
    'if.err.jsonShape':'JSON ต้องเป็น object ไม่ใช่ array หรือค่าเดี่ยว',
    'if.err.jsonApp':'ไฟล์นี้ไม่ได้มาจากแอปนี้ (app = "{t}")',
    'if.err.jsonSchema':'schema {t} ใหม่กว่าที่แอปนี้รองรับ',
    'if.err.jsonNoRooms':'ไม่มีห้องในไฟล์',
    'if.err.jsonRoom':'{at} ไม่ใช่ object',
    'if.err.jsonField':'{at} ขาดหายหรือผิดชนิด',
    'if.err.jsonDupRoom':'{at} room id "{t}" ซ้ำ',
    'if.err.jsonDup':'{at} ค่า "{t}" ซ้ำ',
    'if.err.jsonColor':'{at} "{t}" ไม่ใช่รหัสสีแบบ #RRGGBB',
    'if.err.jsonNoComplete':'{at} ไม่มี Status ที่ตั้ง isComplete ไว้',
    'if.err.jsonStatus':'{at} Status "{t}" ไม่มีอยู่ในห้องนี้',
    'if.err.jsonCategory':'{at} Category "{t}" ไม่มีอยู่ในห้องนี้',
    'if.err.jsonEnum':'{at} ค่า "{t}" ไม่ถูกต้อง',
    'if.err.jsonDate':'{at} "{t}" ไม่ใช่วันที่แบบ YYYY-MM-DD',
    'if.err.jsonTime':'{at} "{t}" ไม่ใช่เวลาแบบ HH:MM',
    'if.warn.jsonOldSchema':'ไฟล์เป็น schema {t} ซึ่งเก่ากว่าปัจจุบัน แต่ยังอ่านได้',
    'if.warn.jsonNoSettings':'ไฟล์นี้ไม่มีการตั้งค่า จะกู้เฉพาะข้อมูล',
    'if.err.textMode':'text_mode "{t}" ไม่ถูกต้อง (default หรือ custom)',
    'if.err.textColor':'text_color "{t}" ไม่ใช่รหัสสีแบบ #RRGGBB',
    'setting.tab.theme':'ตั้งค่าธีม', 'setting.theme':'ธีมสี',
    'theme.mode':'โหมดสว่าง / โหมดมืด', 'theme.mode.light':'สว่าง', 'theme.mode.dark':'มืด',
    'theme.mode.desc':'สลับได้ทุก palette · สีของ Status และ Category ที่ตั้งไว้จะไม่เปลี่ยน แต่ตัวอักษรบนนั้นจะปรับให้อ่านออกเสมอ', 'theme.custom':'กำหนดเอง',
    'theme.custom.section':'ปรับแต่งเอง (Custom)', 'theme.custom.sectionDesc':'สร้าง palette ของคุณเอง — เลือกสี 4 ตัว ที่เหลือคำนวณให้อัตโนมัติ',
    'theme.presets':'ธีมสำเร็จรูป', 'theme.presets.desc':'ชุดสีที่จัดไว้ให้เลือกใช้',
    'theme.custom.title':'ปรับสีเอง', 'theme.custom.reset':'คืนค่าเริ่มต้น',
    'theme.custom.desc':'เลือกสี 4 ตัว ที่เหลืออีก 11 token คำนวณให้อัตโนมัติ และจะบังคับให้ตัวอักษรอ่านออกเสมอ',
    'theme.custom.adjusted':'ปรับให้เข้มขึ้นอัตโนมัติเพื่อให้ตัวอักษรขาวยังอ่านออก — {t}',
    'theme.custom.darktext':'สีปุ่มอ่อนเกินกว่าจะใช้ตัวอักษรขาว จึงเปลี่ยนเป็นตัวอักษรสีเข้มบนปุ่มแทน',
    'theme.seed.deep':'แถบข้าง', 'theme.seed.accent':'ปุ่มและ accent', 'theme.seed.pop':'ไฮไลต์', 'theme.seed.pale':'สีอ่อน', 'setting.theme.desc':'เลือกชุดสีของแอป · มีผลกับแถบข้าง พื้นหลัง ปุ่ม และเส้นขอบ · สีของ Status และ Category ตั้งแยกในแท็บ Room Management', 'theme.active':'ใช้อยู่',
    'card.notify':'การแจ้งเตือน', 'card.notify.default':'ตามค่าเริ่มต้น', 'card.notify.custom':'กำหนดเอง',
    'card.notify.hint':'แจ้งเตือนล่วงหน้า {d} วัน และ {h} ชั่วโมง ก่อนถึงกำหนด',
    'setting.rooms':'ห้อง', 'setting.rooms.desc':'เพิ่ม ลบ เปลี่ยนชื่อ และจัดลำดับห้องได้สูงสุด {n} ห้อง · ลากไอคอน ⠿ เพื่อจัดลำดับ · แต่ละห้องมี Task, Calendar และ Note แยกกัน · ห้องที่มี 🔒 คือห้องสุดท้าย ลบไม่ได้ · การลบห้องจะลบข้อมูลในห้องทั้งหมด', 'setting.rooms.add':'+ เพิ่มห้อง', 'setting.rooms.full':'ครบ {n} ห้องแล้ว', 'setting.tab.app':'ตั้งค่าแอป', 'setting.tab.rooms':'จัดการห้อง', 'setting.statuscat':'สถานะและหมวดหมู่', 'setting.statuscat.desc':'แต่ละห้องมี Status และ Category ของตัวเอง เลือกห้องที่ต้องการแก้ไขก่อน · ลากไอคอน ⠿ เพื่อจัดลำดับ · Status ที่มี 🔒 คือ "เสร็จสมบูรณ์" ซึ่งซิงค์กับหน้า Completed — แก้ชื่อและสีได้ แต่ลบไม่ได้', 'setting.editRoom':'แก้ไขห้อง', 'setting.category':'Category', 'setting.category.desc':'สีของ Category จะแสดงบนการ์ดและบนปฏิทิน · ต้องเหลืออย่างน้อย 1 Category เพราะทุกการ์ดต้องมีหมวดหมู่', 'setting.category.add':'+ เพิ่ม Category',
    'category.newName':'หมวดหมู่ใหม่', 'category.delete':'ลบ Category', 'alert.dupCategory':'มี Category ชื่อนี้อยู่แล้ว', 'alert.cantDeleteLastCategory':'ต้องเหลืออย่างน้อย 1 Category ลบอันสุดท้ายไม่ได้', 'confirm.deleteCategory':'ลบ Category "{s}" ใช่ไหม?', 'confirm.deleteCategoryUsed':'มีการ์ด {n} ใบใช้ Category "{s}" อยู่\n\nถ้าลบ การ์ดเหล่านั้นจะถูกย้ายไป Category แรกที่เหลือ ยืนยันไหม?',
    'room.newName':'ห้องใหม่', 'room.nameEn':'ชื่อห้อง (อังกฤษ)', 'room.nameTh':'ชื่อห้อง (ไทย)', 'alert.roomNameEnRequired':'ต้องมีชื่อห้องภาษาอังกฤษ', 'room.delete':'ลบห้อง', 'room.count':'{c} Task · {n} Note', 'alert.maxRooms':'เพิ่มได้สูงสุด {n} ห้อง', 'alert.dupRoom':'มีห้องชื่อนี้อยู่แล้ว', 'alert.cantDeleteLastRoom':'ต้องเหลืออย่างน้อย 1 ห้อง ลบห้องสุดท้ายไม่ได้', 'confirm.deleteRoom':'ลบห้อง "{name}" ใช่ไหม?\n\nข้อมูลในห้องจะหายทั้งหมด ({cards} Task, {notes} Note) และกู้คืนไม่ได้',
    'common.addCard':'+ เพิ่มการ์ด', 'common.addNote':'+ เพิ่มโน้ต',
    'common.clearFilter':'ล้างตัวกรอง', 'common.today':'วันนี้', 'common.cancel':'ยกเลิก', 'common.save':'บันทึก',
    'filter.all':'ทั้งหมด', 'filter.status':'Status', 'filter.category':'Category', 'filter.from':'จากวันที่', 'filter.to':'ถึงวันที่',
    'sort.by':'เรียงตาม', 'sort.due':'Due Date (ตาม Status ปัจจุบัน)', 'sort.status':'Status', 'sort.category':'Category', 'sort.dueOf':'{s} Date',
    'filter.searchTopic':'ค้นหา Topic',
    'list.empty':'ไม่มีรายการที่ตรงกับตัวกรอง', 'completed.empty':'ยังไม่มีงานที่เสร็จสมบูรณ์',
    'notes.empty':'ยังไม่มีโน้ต เริ่มจดอันแรกได้เลย',
    'wd.mon':'จ','wd.tue':'อ','wd.wed':'พ','wd.thu':'พฤ','wd.fri':'ศ','wd.sat':'ส','wd.sun':'อา',
    'th.topic':'Topic', 'th.currentStatus':'Current Status', 'th.category':'Category', 'th.completedDate':'วันที่เสร็จ',
    'setting.language':'ภาษา', 'setting.language.desc':'เลือกภาษาที่ใช้แสดงผลทั้งแอป',
    'setting.timezone':'โซนเวลา',
    'storage.title':'พื้นที่จัดเก็บ',
    'storage.desc':'ข้อมูลซิงก์ขึ้น Firebase (Firestore) แล้ว · แต่ละรายการเก็บได้สูงสุด ~1 MB',
    'storage.used':'ใช้ไป {a} จาก {b} ({p}%)', 'storage.usedDoc':'รายการใหญ่สุด "{k}": {a}/{b} ({p}%) · รวมทั้งหมด {total}', 'setting.timezone.desc':'ใช้ตัดสินว่า "วันนี้" คือวันไหน และเวลาครบกำหนดของแต่ละงานตรงกับเวลาจริงเมื่อไหร่ · ค่าเริ่มต้นคือ Asia/Bangkok', 'setting.timezone.now':'ตอนนี้ในโซนนี้: {t}',
    'setting.logo':'โลโก้', 'setting.logo.desc':'อัปโหลดรูปเพื่อใช้เป็นโลโก้ที่มุมซ้ายบน · SVG ดีที่สุด (เล็กและคมทุกความละเอียด) หรือ PNG พื้นหลังโปร่งใส · ไฟล์ไม่เกิน 256 KB',
    'setting.logo.choose':'เลือกรูป…', 'setting.logo.remove':'ลบโลโก้', 'setting.logo.style.desc':'การแสดงผลโลโก้บนแถบด้านซ้าย (พื้นสีเข้ม) — “ถมขาว” จะเปลี่ยนโลโก้เป็นเงาสีขาวเพื่อให้เห็นชัดเสมอ ส่วน “สีต้นฉบับ” จะคงสีเดิมของรูปไว้', 'setting.logo.style.white':'ถมขาว', 'setting.logo.style.original':'สีต้นฉบับ',
    'setting.logo.empty':'ยังไม่มีโลโก้',
    'setting.status':'Status',
    'setting.status.desc':'เพิ่ม ลบ แก้ไขชื่อ และเลือกสีของสถานะได้ตามต้องการ · ลากไอคอน ⠿ เพื่อจัดลำดับ · สถานะที่มี 🔒 คือ "เสร็จสมบูรณ์" ซึ่งซิงค์กับหน้า Completed — แก้ชื่อและสีได้ แต่ลบไม่ได้',
    'setting.status.add':'+ เพิ่ม Status',
    'card.add':'เพิ่มการ์ด', 'card.edit':'แก้ไขการ์ด',
    'card.topic':'หัวข้อ (Topic) *', 'card.details':'รายละเอียด (Details)',
    'card.room':'ห้อง (Room)', 'card.color':'สีบนปฏิทิน', 'card.color.category':'ตาม Category', 'card.color.status':'ตาม Status', 'card.color.custom':'กำหนดเอง', 'card.color.customHint':'เลือกสีที่จะใช้กับ chip ของการ์ดนี้บนปฏิทิน', 'card.category':'Category', 'card.status':'Status', 'card.dueDates':'Due Date และเวลา ของแต่ละ Status', 'card.timeTitle':'เวลา (ไม่บังคับ)',
    'card.topicPh':'เช่น นัดเจอเพื่อน, ไปเที่ยว, งานสำคัญ',
    'card.detailsPh':'รายละเอียดเพิ่มเติม...',
    'note.add':'เพิ่มโน้ต', 'note.edit':'แก้ไขโน้ต', 'note.topic':'Topic *', 'note.content':'เนื้อหา',
    'note.delete':'ลบโน้ตนี้', 'note.topicPh':'เช่น ไอเดียเรื่อง...', 'note.contentPh':'เขียนอะไรก็ได้ตรงนี้...',
    'error.recent':'ข้อผิดพลาดล่าสุด', 'error.clearAll':'ล้างทั้งหมด',
    // dynamic
    'kanban.empty':'ไม่มีการ์ด', 'kanban.completeHint':'ลากการ์ดมาวางที่นี่ → ย้ายไปหน้า Completed อัตโนมัติ',
    'kanban.addInStatus':'เพิ่มการ์ดในสถานะนี้', 'action.edit':'แก้ไข', 'action.delete':'ลบ',
    'badge.overdue':'⚠️ เลยกำหนด', 'chip.overdue':'เลยกำหนด',
    'chip.task':'Task:', 'chip.current':'Current:',
    'page.prev':'← ก่อนหน้า', 'page.next':'ถัดไป →', 'page.info':'หน้า {p} / {t}',
    'card.required':'* บังคับกรอก', 'btn.saving':'กำลังบันทึก...',
    'status.locked.title':'สถานะ "เสร็จสมบูรณ์" ซิงค์กับหน้า Completed — แก้ชื่อ/สีได้ แต่ลบไม่ได้',
    'status.dragHandle':'ลากเพื่อจัดลำดับ', 'status.color':'เลือกสี', 'status.delete':'ลบสถานะ',
    'status.newName':'สถานะใหม่',
    // alerts / confirms
    'alert.needTopic':'กรุณากรอกหัวข้อ (Topic)',
    'alert.needCompleteDue':'กรุณากรอก Due Date ของสถานะ "{s}" ด้วยค่ะ (บังคับกรอก)',
    'confirm.deleteCard':'ลบการ์ดนี้ใช่ไหมคะ?',
    'alert.needNoteTopic':'กรุณากรอก Topic ก่อนนะคะ', 'confirm.deleteNote':'ลบโน้ตนี้ใช่ไหมคะ?',
    'alert.dupStatus':'มีชื่อ Status นี้อยู่แล้ว ใช้ชื่อซ้ำไม่ได้ค่ะ',
    'alert.cantDeleteComplete':'สถานะ "เสร็จสมบูรณ์" ลบไม่ได้ค่ะ',
    'confirm.deleteStatusUsed':'มีการ์ด {n} ใบใช้สถานะ "{s}" อยู่ ถ้าลบ การ์ดเหล่านั้นจะถูกย้ายไปสถานะแรกสุด ยืนยันลบไหมคะ?',
    'confirm.deleteStatus':'ลบสถานะ "{s}" ใช่ไหมคะ?',
    'confirm.removeLogo':'ลบโลโก้ที่อัปโหลดไว้ใช่ไหมคะ?',
    'alert.logoTooBig':'ไฟล์โลโก้ {a} ใหญ่เกินเพดาน {b} — โลโก้แสดงกว้างสุดแค่ 250px ใช้ SVG หรือ PNG ขนาดเล็กก็คมแล้วค่ะ',
    'alert.logoNotImage':'ไฟล์นี้ไม่ใช่รูปภาพ',
    'alert.logoRead':'อ่านไฟล์โลโก้ไม่สำเร็จ',
    'alert.logoFull':'พื้นที่เก็บข้อมูลของเบราว์เซอร์เต็ม บันทึกโลโก้ไม่ได้ (ข้อมูลงานไม่ได้รับผลกระทบ) ต้องลดข้อมูลลงก่อน',
    'alert.saveFail':'บันทึกข้อมูลไม่สำเร็จ ลองใหม่อีกครั้งนะคะ',
    'alert.saveFull':'พื้นที่เก็บข้อมูลของเบราว์เซอร์เต็ม บันทึกไม่ได้ — การลองใหม่ไม่ช่วย ต้องลดข้อมูลลงก่อน ระหว่างนี้ทุกอย่างที่แก้จะหายเมื่อปิดแท็บ'

  },
  en: {
    'login.title':'Sign in', 'login.submit':'Sign in',
    'login.hint':'Sign in with the owner account',
    'sidebar.logout':'Logout',
    'task.crumb':'Task Board', 'calendar.crumb':'All deadlines in one calendar',
    'note.crumb':'Free notes — jot down anything', 'setting.crumb':'App settings',
    'maincal.crumb':'All deadlines from every room', 'globalnote.crumb':'General notes, not tied to any room',
    'nav.home':'Home', 'nav.maincal':'Main Calendar', 'nav.globalnote':'Note', 'nav.notify':'Notification',
    'nav.interface':'Import / Export', 'nav.setting':'Setting', 'nav.task':'Task', 'nav.calendar':'Calendar', 'nav.note':'Note',
    'ui.category':'Category', 'ui.status':'Status', 'ui.board':'Board', 'ui.list':'List', 'ui.completed':'Completed', 'ui.email':'Email', 'ui.password':'Password',
    'home.crumb':'An overview of everything', 'home.cards':'cards', 'home.noRoom':'No room created yet', 'home.noCards':'No cards in this room yet',
    'home.showRoom':'Show room', 'home.byStatus':'Status', 'home.byCategory':'Category',
    'home.today':'Due today', 'home.today.desc':'Unfinished tasks from every room that are due today', 'home.today.empty':'Nothing is due today',
    'home.progress':'Progress', 'home.progress.desc':'How much is complete versus still in progress',
    'home.allRooms':'All rooms', 'home.complete':'Complete', 'home.inProgress':'In Progress', 'home.total':'Total',
    'notify.crumb':'Deadlines coming up across every room', 'notify.empty':'Nothing is due soon',
    'notify.page.hint':'Unfinished tasks due within {t} (cards with their own rule use that instead)',
    'notify.ruleLabel':'{d} days and {h} hours',
    'notify.setting.hint':'On launch you are told about anything due within {d} days · anything under {h} hours away also warns you while you work',
    'notify.daysTitle':'How many days ahead', 'notify.daysDesc':'Announced when the app opens',
    'notify.hoursTitle':'How many hours ahead', 'notify.hoursDesc':'Announced on open and while you are working',
    'notify.unitDays':'Days', 'notify.unitHours':'Hours',
    'toast.overdue':'Overdue ({n})', 'toast.hour':'Due within hours ({n})', 'toast.day':'Coming up ({n})',
    'undo.btn':'Undo', 'undo.left':'{n}s left to undo',
    'undo.room':'Deleted room "{name}"',
    'undo.import':'Imported — {c} created · {u} updated · {d} deleted',
    'undo.json':'Replaced everything — {r} rooms · {c} cards',
    'toast.more':'and {n} more', 'toast.close':'Close', 'toast.lockedHint':'Can be closed in 5 seconds',
    'notify.nDays':'{n}d', 'notify.nHours':'{n}h', 'notify.nMins':'{n}m',
    'notify.left':'{t} left', 'notify.late':'{t} overdue', 'notify.now':'Due now', 'notify.customTag':'Custom',
    'setting.notify':'Notification', 'setting.notify.desc':'Choose how far ahead a deadline starts warning you · matching tasks are gathered on the Notification page · any card can override this in its own form',
    'setting.tab.notify':'Notification Setting',
    'if.crumb':'Export your data to CSV and bring it back to update or delete',
    'if.export':'Export', 'if.export.all':'All rooms', 'if.export.btn':'Download CSV', 'if.export.done':'Downloaded {n} cards',
    'if.export.desc':'Download cards as CSV (opens in Excel, Thai text intact) · all rooms or just one · the file carries every field a card has',
    'if.import':'Import', 'if.import.apply':'Apply import', 'if.chooseFile':'Choose file', 'if.noFile':'No file chosen',
    'if.import.desc':'Upload the edited CSV · rows with a card_id are updated · rows with an empty card_id are created · put delete in the action column to remove that row',
    'if.columns':'Required columns: {t} · date columns are due_<Status name> and time_<Status name> · on delete every filled cell must match the stored card; blank cells are not compared',
    'if.chip.create':'Create', 'if.chip.update':'Update', 'if.chip.delete':'Delete', 'if.chip.error':'Errors',
    'if.report.errors':'Errors', 'if.report.warnings':'Warnings', 'if.report.row':'Row', 'if.report.problem':'Problem',
    'if.report.more':'and {n} more', 'if.report.abort':'Nothing is written until every error is gone',
    'if.confirm':'Apply this import? Create {c} · update {u} · delete {d} — deletions cannot be undone',
    'if.applied':'Import applied — created {c} · updated {u} · deleted {d}',
    'if.err.fileType':'"{t}" is not a .csv file',
    'if.err.xlsx':'Excel files (.xlsx/.xls) cannot be read — save as CSV UTF-8 first',
    'if.err.empty':'The file is empty', 'if.err.noRows':'The file has a header but no rows',
    'if.err.quote':'Unbalanced quotes in the file — it cannot be parsed',
    'if.err.read':'Could not read the file', 'if.err.parse':'Could not parse the file',
    'if.err.header':'Header is missing columns: {t}',
    'if.err.cols':'Column count does not match the header ({n} found, {m} expected)',
    'if.err.action':'action "{t}" is invalid (leave blank, or use update / delete)',
    'if.err.room':'No room with room_id "{t}"',
    'if.err.cardNotFound':'No card with card_id "{t}" in this room',
    'if.err.cardOtherRoom':'card_id "{t}" belongs to room "{r}", not the one given',
    'if.err.topic':'topic cannot be empty',
    'if.err.status':'status "{t}" does not exist in room "{r}"',
    'if.err.category':'category "{t}" does not exist in room "{r}"',
    'if.err.date':'{c} = "{t}" is not a real date in YYYY-MM-DD form',
    'if.err.time':'{c} = "{t}" is not a time in HH:MM form',
    'if.err.timeNoDate':'a time is set for status "{t}" but no date',
    'if.err.completeDue':'a date for status "{t}" (the locked status) is required',
    'if.err.noDueCols':'cannot create a card: the file has no due_{t} column',
    'if.err.dueForeignStatus':'column due_{t} is not a status of room "{r}"',
    'if.err.colorMode':'color_mode "{t}" is invalid (category, status or custom)',
    'if.err.customColor':'custom_color "{t}" is not a #RRGGBB colour',
    'if.err.notifyMode':'notify_mode "{t}" is invalid (default or custom)',
    'if.err.notifyValue':'notify_days/notify_hours "{t}" must be 1, 3 or 5',
    'if.err.delNoMatch':'delete requested but no card matches this row ("{t}")',
    'if.err.delFieldMismatch':'delete requested but the row does not match the stored card — {t}',
    'if.err.dupTarget':'card "{t}" is claimed by more than one row (rows {a} and {b})',
    'if.mm.file':'file', 'if.mm.stored':'stored',
    'if.err.delAmbiguous':'delete requested but the row matches {n} cards ("{t}") — give a card_id or fill in more columns',
    'if.err.delNeedKey':'delete requested but neither card_id nor topic was given',
    'if.err.noChanges':'No row changes anything',
    'if.err.nothingToExport':'There are no rooms to export',
    'if.warn.unknownCols':'Unknown columns will be ignored: {t}',
    'if.warn.roomName':'Row {r}: room_name "{a}" does not match the current room name "{b}" (room_id wins)',
    'ink.title':'Text colour on Status and Category',
    'ink.desc':'Applies to every pill and chip whose background is a Status or Category colour · any card can override it',
    'ink.mode.theme':'Follow theme', 'ink.mode.dark':'Dark', 'ink.mode.light':'Light', 'ink.mode.custom':'Custom',
    'ink.customHint':'This colour is used on every pill and chip, whatever the background',
    'ink.ok':'Every colour is legible (contrast ≥ 4.5:1)',
    'ink.warn':'{n} colours will be hard to read (under 4.5:1) — your choice is applied as-is, nothing is corrected',
    'card.textColor':'Text colour on chips and pills',
    'card.textColor.default':'Use default', 'card.textColor.custom':'Custom',
    'card.textColor.hint':'contrast against the current Status colour {r}:1',
    'card.textColor.low':'hard to read',
    'if.export.json':'Download JSON (full backup)',
    'if.export.jsonDesc':'JSON carries everything — rooms, cards, notes, Status/Category and colours · the only file that can restore this app · CSV carries cards only',
    'if.export.jsonDone':'Downloaded {r} rooms',
    'if.import.settings':'Restore settings too (theme, light/dark, text colour, logo, language, timezone)',
    'if.chip.rooms':'rooms', 'if.chip.cards':'cards', 'if.chip.notes':'notes',
    'if.json.replace':'A JSON import REPLACES everything, it does not merge — your current {r} rooms and {c} cards will be gone (Undo is offered right after)',
    'if.json.confirm':'Replace everything?\n\nCurrent: {or} rooms · {oc} cards\nIncoming: {nr} rooms · {nc} cards\n\nUndo is available for 20 seconds afterwards',
    'if.json.applied':'Imported {r} rooms · {c} cards',
    'if.err.jsonParse':'This file is not readable JSON',
    'if.err.jsonShape':'JSON must be an object, not an array or a bare value',
    'if.err.jsonApp':'This file did not come from this app (app = "{t}")',
    'if.err.jsonSchema':'schema {t} is newer than this app supports',
    'if.err.jsonNoRooms':'The file contains no rooms',
    'if.err.jsonRoom':'{at} is not an object',
    'if.err.jsonField':'{at} is missing or the wrong type',
    'if.err.jsonDupRoom':'{at} room id "{t}" is duplicated',
    'if.err.jsonDup':'{at} value "{t}" is duplicated',
    'if.err.jsonColor':'{at} "{t}" is not a #RRGGBB colour',
    'if.err.jsonNoComplete':'{at} has no Status marked isComplete',
    'if.err.jsonStatus':'{at} Status "{t}" does not exist in this room',
    'if.err.jsonCategory':'{at} Category "{t}" does not exist in this room',
    'if.err.jsonEnum':'{at} value "{t}" is invalid',
    'if.err.jsonDate':'{at} "{t}" is not a YYYY-MM-DD date',
    'if.err.jsonTime':'{at} "{t}" is not an HH:MM time',
    'if.warn.jsonOldSchema':'The file uses schema {t}, older than the current one, but it can still be read',
    'if.warn.jsonNoSettings':'This file has no settings; only data will be restored',
    'if.err.textMode':'text_mode "{t}" is invalid (default or custom)',
    'if.err.textColor':'text_color "{t}" is not a #RRGGBB colour',
    'setting.tab.theme':'Theme Setting', 'setting.theme':'Theme',
    'theme.mode':'Light / Dark', 'theme.mode.light':'Light', 'theme.mode.dark':'Dark',
    'theme.mode.desc':'Works with every palette · your Status and Category colours stay exactly as set, only the ink on them adapts', 'theme.custom':'Custom',
    'theme.custom.section':'Custom', 'theme.custom.sectionDesc':'Build your own palette — pick four colours and the rest is derived',
    'theme.presets':'Palettes', 'theme.presets.desc':'Ready-made colour schemes',
    'theme.custom.title':'Your palette', 'theme.custom.reset':'Reset',
    'theme.custom.desc':'Pick four colours · the other eleven tokens are derived, and legibility is enforced',
    'theme.custom.adjusted':'Darkened automatically so white text stays readable — {t}',
    'theme.custom.darktext':'That fill is too pale for white text, so buttons print dark text instead',
    'theme.seed.deep':'Sidebar', 'theme.seed.accent':'Buttons & accents', 'theme.seed.pop':'Highlight', 'theme.seed.pale':'Light tone', 'setting.theme.desc':'Pick the app palette · it drives the sidebar, backgrounds, buttons and borders · Status and Category colours are set per room under Room Management', 'theme.active':'In use',
    'card.notify':'Notification', 'card.notify.default':'App default', 'card.notify.custom':'Custom',
    'card.notify.hint':'Warns {d} days and {h} hours before the deadline',
    'setting.rooms':'Rooms', 'setting.rooms.desc':'Add, remove, rename and reorder up to {n} rooms · drag the ⠿ handle to reorder · each room has its own Task, Calendar and Note · the room marked 🔒 is the last one and cannot be deleted · deleting a room destroys all of its data', 'setting.rooms.add':'+ Add Room', 'setting.rooms.full':'Maximum {n} rooms', 'setting.tab.app':'App Setting', 'setting.tab.rooms':'Room Management', 'setting.statuscat':'Status & Category', 'setting.statuscat.desc':'Each room has its own Status and Category — pick the room you want to edit first · drag the ⠿ handle to reorder · the Status marked 🔒 is the completed one that syncs with the Completed view: it can be renamed and recoloured but not deleted', 'setting.editRoom':'Editing room', 'setting.category':'Category', 'setting.category.desc':'Category colours show up on cards and in the calendar · at least one Category must remain, because every card carries one', 'setting.category.add':'+ Add Category',
    'category.newName':'New Category', 'category.delete':'Delete category', 'alert.dupCategory':'A category with this name already exists', 'alert.cantDeleteLastCategory':'At least one Category must remain — the last one cannot be deleted', 'confirm.deleteCategory':'Delete category "{s}"?', 'confirm.deleteCategoryUsed':'{n} card(s) currently use category "{s}".\n\nDeleting it will move them to the first remaining category. Continue?',
    'room.newName':'New Room', 'room.nameEn':'Room name (English)', 'room.nameTh':'Room name (Thai)', 'alert.roomNameEnRequired':'English room name is required', 'room.delete':'Delete room', 'room.count':'{c} Task · {n} Note', 'alert.maxRooms':'You can have at most {n} rooms', 'alert.dupRoom':'A room with this name already exists', 'alert.cantDeleteLastRoom':'At least one room must remain — the last room cannot be deleted', 'confirm.deleteRoom':'Delete room "{name}"?\n\nAll of its data will be lost ({cards} Task, {notes} Note) and cannot be recovered',
    'common.addCard':'+ Add Card', 'common.addNote':'+ Add Note',
    'common.clearFilter':'Clear filters', 'common.today':'Today', 'common.cancel':'Cancel', 'common.save':'Save',
    'filter.all':'All', 'filter.status':'Status', 'filter.category':'Category', 'filter.from':'From date', 'filter.to':'To date',
    'sort.by':'Sort by', 'sort.due':'Due Date (current status)', 'sort.status':'Status', 'sort.category':'Category', 'sort.dueOf':'{s} Date',
    'filter.searchTopic':'Search Topic',
    'list.empty':'No items match the filters', 'completed.empty':'No completed tasks yet',
    'notes.empty':'No notes yet — start your first one',
    'wd.mon':'Mon','wd.tue':'Tue','wd.wed':'Wed','wd.thu':'Thu','wd.fri':'Fri','wd.sat':'Sat','wd.sun':'Sun',
    'th.topic':'Topic', 'th.currentStatus':'Current Status', 'th.category':'Category', 'th.completedDate':'Completed date',
    'setting.language':'Language', 'setting.language.desc':'Choose the display language for the whole app',
    'setting.timezone':'Time zone',
    'storage.title':'Storage',
    'storage.desc':'Data is synced to Firebase (Firestore) · each item can hold up to ~1 MB',
    'storage.used':'{a} of {b} used ({p}%)', 'storage.usedDoc':'Largest item "{k}": {a}/{b} ({p}%) · total {total}',
    'setting.timezone.desc':'Decides which day counts as "today" and what real moment each deadline points at · defaults to Asia/Bangkok', 'setting.timezone.now':'Now in this zone: {t}',
    'setting.logo':'Logo', 'setting.logo.desc':'Upload an image for the top-left logo · SVG is best (tiny and sharp at any size), or a transparent PNG · files up to 256 KB',
    'setting.logo.choose':'Choose image…', 'setting.logo.remove':'Remove logo', 'setting.logo.style.desc':'How the logo renders in the dark sidebar — “White” turns it into a white silhouette so it is always legible; “Original” keeps the image colours.', 'setting.logo.style.white':'White', 'setting.logo.style.original':'Original',
    'setting.logo.empty':'No logo yet',
    'setting.status':'Status',
    'setting.status.desc':'Add, remove, rename and pick colors for statuses · drag the ⠿ icon to reorder · the 🔒 status is "Completed" (syncs with the Completed page) — you can rename/recolor it but not delete it',
    'setting.status.add':'+ Add Status',
    'card.add':'Add Card', 'card.edit':'Edit Card',
    'card.topic':'Topic *', 'card.details':'Details',
    'card.room':'Room', 'card.color':'Calendar colour', 'card.color.category':'By Category', 'card.color.status':'By Status', 'card.color.custom':'Custom', 'card.color.customHint':'Pick the colour this card uses on the calendar', 'card.category':'Category', 'card.status':'Status', 'card.dueDates':'Due Date & time per Status', 'card.timeTitle':'Time (optional)',
    'card.topicPh':'e.g. meet a friend, trip, important task',
    'card.detailsPh':'More details...',
    'note.add':'Add Note', 'note.edit':'Edit Note', 'note.topic':'Topic *', 'note.content':'Content',
    'note.delete':'Delete this note', 'note.topicPh':'e.g. idea about...', 'note.contentPh':'Write anything here...',
    'error.recent':'Recent errors', 'error.clearAll':'Clear all',
    'kanban.empty':'No cards', 'kanban.completeHint':'Drop a card here → moves to the Completed page automatically',
    'kanban.addInStatus':'Add a card in this status', 'action.edit':'Edit', 'action.delete':'Delete',
    'badge.overdue':'⚠️ Overdue', 'chip.overdue':'Overdue',
    'chip.task':'Task:', 'chip.current':'Current:',
    'page.prev':'← Prev', 'page.next':'Next →', 'page.info':'Page {p} / {t}',
    'card.required':'* required', 'btn.saving':'Saving...',
    'status.locked.title':'The "Completed" status syncs with the Completed page — rename/recolor allowed, delete not allowed',
    'status.dragHandle':'Drag to reorder', 'status.color':'Pick color', 'status.delete':'Delete status',
    'status.newName':'New Status',
    'alert.needTopic':'Please enter a Topic',
    'alert.needCompleteDue':'Please also set the Due Date for status "{s}" (required)',
    'confirm.deleteCard':'Delete this card?',
    'alert.needNoteTopic':'Please enter a Topic first', 'confirm.deleteNote':'Delete this note?',
    'alert.dupStatus':'That status name already exists — duplicates are not allowed',
    'alert.cantDeleteComplete':'The "Completed" status cannot be deleted',
    'confirm.deleteStatusUsed':'{n} card(s) use status "{s}". Deleting it will move them to the first status. Confirm delete?',
    'confirm.deleteStatus':'Delete status "{s}"?',
    'confirm.removeLogo':'Remove the uploaded logo?',
    'alert.logoTooBig':'The logo file is {a}, over the {b} limit — it renders at most 250px wide, so an SVG or a small PNG is already sharp',
    'alert.logoNotImage':'That file is not an image',
    'alert.logoRead':'Could not read the logo file',
    'alert.logoFull':'Browser storage is full, so the logo could not be saved (your task data is untouched). Some data must be removed first.',
    'alert.saveFail':'Could not save. Please try again.',
    'alert.saveFull':'Browser storage is full, so nothing can be saved — retrying will not help. Some data must be removed first. Until then, everything you change is lost when the tab closes.'

  }
};

function t(key, vars){
  const dict = I18N[currentLang] || I18N.th;
  let s = (key in dict) ? dict[key] : (I18N.th[key] !== undefined ? I18N.th[key] : key);
  if(vars){ Object.keys(vars).forEach(k=>{ s = s.replace(new RegExp('\\{'+k+'\\}','g'), vars[k]); }); }
  return s;
}

function loadLang(){
  try{
    const l = Store.getRaw(LANG_STORAGE_KEY);
    return (l === 'en' || l === 'th') ? l : 'th';
  }catch(e){ return 'th'; }
}
function saveLang(lang){
  try{ Store.setRaw(LANG_STORAGE_KEY, lang); }catch(e){ /* ignore */ }
}
function applyStaticI18n(){
  document.querySelectorAll('[data-i18n]').forEach(el=>{ el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el=>{ el.placeholder = t(el.dataset.i18nPlaceholder); });
  document.querySelectorAll('[data-i18n-title]').forEach(el=>{ el.title = t(el.dataset.i18nTitle); });
  document.documentElement.lang = currentLang;
}
function updateLangToggleUI(){
  document.querySelectorAll('.lang-btn').forEach(btn=>{
    btn.classList.toggle('active', btn.dataset.lang === currentLang);
  });
}
function applyLanguage(lang){
  currentLang = (lang === 'en') ? 'en' : 'th';
  saveLang(currentLang);
  applyStaticI18n();
  updateLangToggleUI();
  // Re-render everything that builds text in JS.
  const board = getCurrentRoom();
  if(board && board.cards){ refreshBoard(board); }
  if(currentView && currentView.type === 'home') renderHomePage();
  if(document.getElementById('maincal-calendar')) renderMainCalendar();
  if(document.getElementById('notesListWrap')) renderNotesList('room');
  if(document.getElementById('globalNotesListWrap')) renderNotesList('global');
  if(typeof renderSidebar === 'function') renderSidebar();
  updateLogoStyleToggleUI();
  if(document.getElementById('exportRoom')) renderInterfacePage();
  renderSettingLogoPreview();
  if(document.getElementById('inkModeToggle')) renderInkSetting();
  renderStorageBar();
  renderActiveModuleOnLangChange();
  renderThemeSetting();
  renderThemeCustomEditor();
  renderTimezoneSetting();
  renderRoomsEditor();
  refreshSettingEditors();
  renderNotifySetting();
  if(document.getElementById('notifyListWrap')) renderNotificationPage();
  showSettingTab(settingTab);
}

/* ============================================================
   STORE — the one place that knows where data physically lives.

   Nothing else in the app touches localStorage directly. The day this moves
   to Firebase, only the bodies inside Store change; every caller stays put.

   Two faces on purpose:

   • Sync  (getRaw / setRaw / removeRaw)  — for the existing Base App code,
     which is synchronous top to bottom. Making it async today, while the
     backend is still localStorage, would turn one await into a chain reaction
     through a hundred callers for no present benefit. These stay sync; the win
     now is that persistence is funnelled through one object instead of 25
     scattered localStorage calls.

   • Async (get / set / remove / list / add / usage)  — for NEW module code
     (accounting, etc.), written async from day one. Firebase calls are network
     calls that must be awaited; starting async means a module never has to be
     rewritten when the backend swaps. localStorage is synchronous, so these
     just wrap a sync body in a resolved promise for now.

   When Firebase lands, the sync face is the hard part (it has to become async
   or move behind a cache); the async face barely changes. That asymmetry is
   the whole point of pushing new work onto the async side today.
   ============================================================ */
// Small preference keys the login screen + first paint need BEFORE sign-in,
// i.e. before the Firestore cache hydrates. Mirror them to localStorage on
// every write so the pre-login screen reads fresh values, not the stale seed.
const BOOT_MIRROR_KEYS = new Set([
  'app_lang_v1', 'app_logo_v1', 'app_logo_style_v1', 'app_ink_v1',
  'app_theme_v1', 'app_theme_mode_v1', 'app_theme_custom_v1'
]);

const Store = {
  /* ---- sync face: Base App ----
     Reads/writes the in-memory cache when the Firestore backend is live
     (hydrated at boot by firebase-config.js), else falls back to localStorage.
     Writes are write-through: cache updates immediately (so the caller sees the
     value synchronously) and the change is pushed to Firestore in the
     background. */
  getRaw(key){
    if(window.__ssBackend === 'firestore'){
      const v = window.__ssCache[key];
      return (typeof v === 'undefined') ? null : v;
    }
    try{ return localStorage.getItem(key); }
    catch(e){ logAppError('อ่านข้อมูลไม่สำเร็จ', e); return null; }
  },
  // Returns true on success so callers can decide whether to proceed
  // (e.g. don't paint a logo that failed to save). Throws are re-thrown so
  // quota handling upstream still fires — callers that don't care wrap in try.
  setRaw(key, value){
    if(window.__ssBackend === 'firestore'){
      window.__ssCache[key] = value;
      window.__ssPersist(key, value);
      if(BOOT_MIRROR_KEYS.has(key)){ try{ localStorage.setItem(key, value); }catch(e){} }
      return true;
    }
    localStorage.setItem(key, value);
    return true;
  },
  removeRaw(key){
    if(window.__ssBackend === 'firestore'){
      delete window.__ssCache[key];
      window.__ssPersist(key, null);
      if(BOOT_MIRROR_KEYS.has(key)){ try{ localStorage.removeItem(key); }catch(e){} }
      return true;
    }
    try{ localStorage.removeItem(key); return true; }
    catch(e){ logAppError('ลบข้อมูลไม่สำเร็จ', e); return false; }
  },

  /* ---- async face: new modules ----
     Same storage, promise-returning shape. A module awaits these and never
     learns whether the backend is localStorage or Firestore. */
  async get(key){
    const raw = this.getRaw(key);
    return raw == null ? null : JSON.parse(raw);
  },
  async set(key, value){
    this.setRaw(key, JSON.stringify(value));
    return value;
  },
  async remove(key){
    return this.removeRaw(key);
  },

  /* A collection is stored as one JSON array under `key` for now. Under
     Firestore it becomes a subcollection — hence the id-addressable shape,
     so callers written today keep working when the backend changes. */
  async list(key){
    const raw = this.getRaw(key);
    return raw == null ? [] : JSON.parse(raw);
  },
  async add(key, item){
    const list = await this.list(key);
    const withId = item.id ? item : { ...item, id: uid() };
    list.push(withId);
    this.setRaw(key, JSON.stringify(list));
    return withId;
  },
  async update(key, id, patch){
    const list = await this.list(key);
    const i = list.findIndex(x=> x.id === id);
    if(i < 0) return null;
    list[i] = { ...list[i], ...patch, id };
    this.setRaw(key, JSON.stringify(list));
    return list[i];
  },
  async removeFrom(key, id){
    const list = await this.list(key);
    const next = list.filter(x=> x.id !== id);
    this.setRaw(key, JSON.stringify(next));
    return next.length !== list.length;
  },

  /* Capacity. localStorage today: sum every key's bytes against the ~5 MB
     origin budget. Firebase tomorrow: this reads document count / stored
     bytes against the plan quota, and `unit`/`limit` change with it — the
     Setting bar renders whatever comes back rather than assuming MB. */
  async usage(){
    try{
      if(window.__ssBackend === 'firestore'){
        // Firestore's real constraint is ~1 MB per DOCUMENT (per key), not a
        // total budget — so gauge the LARGEST key against that limit (the thing
        // that actually breaks, e.g. product images), and report the total too.
        const c = window.__ssCache || {};
        let total = 0, maxBytes = 0, maxKey = '';
        for(const k in c){
          if(!Object.prototype.hasOwnProperty.call(c, k)) continue;
          let bytes;
          try{ bytes = new Blob([String(c[k] || '')]).size; }
          catch(e){ bytes = String(c[k] || '').length; }
          total += bytes;
          if(bytes > maxBytes){ maxBytes = bytes; maxKey = k; }
        }
        const docLimit = 1024 * 1024;   // ~1 MB Firestore per-document hard limit
        return { used: maxBytes, limit: docLimit, unit: 'bytes',
                 pct: Math.min(100, maxBytes / docLimit * 100),
                 scope: 'perDoc', biggest: maxKey || '-', total };
      }
      let used = 0;
      for(let i = 0; i < localStorage.length; i++){
        const k = localStorage.key(i);
        if(k == null) continue;
        const v = localStorage.getItem(k) || '';
        used += (k.length + v.length) * 2;   // UTF-16: two bytes per char
      }
      const limit = 5 * 1024 * 1024;
      return { used, limit, unit: 'bytes', pct: Math.min(100, used / limit * 100) };
    }catch(e){
      logAppError('อ่านขนาดข้อมูลไม่สำเร็จ', e);
      return { used: 0, limit: 5 * 1024 * 1024, unit: 'bytes', pct: 0 };
    }
  }
};

// Small id helper for Store.add(); modules can pass their own id instead.
function uid(){
  return 's_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/* Kept as thin wrappers so existing callers read unchanged; both now go
   through Store instead of touching localStorage. */
function lsLoadCollection(name){
  try{
    const raw = Store.getRaw(name);
    return raw == null ? [] : JSON.parse(raw);
  }catch(e){
    logAppError('อ่านข้อมูลไม่สำเร็จ', e);
    return [];
  }
}
function lsSaveCollection(name, list){
  Store.setRaw(name, JSON.stringify(list));
}

/* ------------------------------------------------------------
   SAVE-BUTTON GUARD — disables the button + shows a loading label
   for the duration of a save so a double-click can't fire twice.
   (Instant with localStorage, but kept so the guard already works
   once saves become real network round trips under Firebase.)
   ------------------------------------------------------------ */
async function withButtonLoading(button, loadingText, fn){
  if(button.disabled) return; // already saving — ignore extra clicks
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = loadingText;
  try{
    await fn();
  }finally{
    button.disabled = false;
    button.textContent = originalText;
  }
}

/* ------------------------------------------------------------
   GLOBAL ERROR BADGE — surfaces real error messages instead of
   making people open DevTools to see what went wrong.
   ------------------------------------------------------------ */
let errorLog = [];
function logAppError(label, err){
  console.error(label, err);
  const detail = err && err.message ? err.message : String(err || '');
  errorLog.unshift({ label, detail, time: new Date() });
  if(errorLog.length > 20) errorLog.length = 20;
  renderErrorBadge();
}
function renderErrorBadge(){
  const badge = document.getElementById('errorBadge');
  const count = document.getElementById('errorBadgeCount');
  const listEl = document.getElementById('errorBadgeList');
  if(!badge) return;
  if(errorLog.length === 0){
    badge.style.display = 'none';
    return;
  }
  badge.style.display = 'flex';
  count.textContent = errorLog.length;
  listEl.innerHTML = errorLog.map(e=>`
    <div class="error-badge-item">
      <div class="error-badge-time">${e.time.toLocaleTimeString('th-TH')} — ${escapeHtml(e.label)}</div>
      <div class="error-badge-msg">${escapeHtml(e.detail)}</div>
    </div>
  `).join('');
}

/* ------------------------------------------------------------
   AUTH GATE — resolves once the (mock) auth layer says a user is
   present. Data loading waits on this so the Firebase version can
   drop straight back in without touching the load sequence.
   ------------------------------------------------------------ */
let _authReadyResolve;
const authReadyPromise = new Promise(res => { _authReadyResolve = res; });
window.addEventListener('app-authenticated', () => _authReadyResolve(), { once:true });


/* ------------------------------------------------------------
   GENERIC PAGINATION (20 rows/page) — used by the List/Completed views.
   ------------------------------------------------------------ */
const PAGE_SIZE = 20;

function paginate(list, page, perPage = PAGE_SIZE){
  const totalPages = Math.max(1, Math.ceil(list.length / perPage));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * perPage;
  return { items: list.slice(start, start + perPage), page: safePage, totalPages };
}

function scrollMainToTop(){
  const main = document.querySelector('#jigsawRoot .main');
  if(main) main.scrollTop = 0;
}

function renderPaginationControls(containerIds, page, totalPages, onPageChange){
  containerIds.forEach(id=>{
    const el = document.getElementById(id);
    if(!el) return;
    if(totalPages <= 1){ el.innerHTML = ''; return; }
    el.innerHTML = `
      <button class="btn btn-ghost page-btn" ${page<=1?'disabled':''} data-dir="-1">${t('page.prev')}</button>
      <span class="page-info">${t('page.info',{p:page,t:totalPages})}</span>
      <button class="btn btn-ghost page-btn" ${page>=totalPages?'disabled':''} data-dir="1">${t('page.next')}</button>
    `;
    el.querySelectorAll('.page-btn').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const dir = parseInt(btn.dataset.dir, 10);
        onPageChange(page + dir);
        scrollMainToTop();
      });
    });
  });
}

/* ============================================================
   TIME ZONE — every "what day is it" and "what time is the deadline"
   question is answered in the app's configured zone, not the browser's.

   Without this the app silently inherits whatever zone the machine is
   set to: a laptop left on UTC would treat 07:00 Bangkok as yesterday.
   Deadlines are stored as wall-clock text ("2026-07-15", "09:45"), so
   turning them into an instant needs the zone's offset at that moment
   — which is why the conversion goes through Intl rather than
   `new Date(str)` (that would parse in the browser's zone).
   ============================================================ */
const TZ_STORAGE_KEY = 'app_timezone_v1';
const DEFAULT_TZ = 'Asia/Bangkok';
let appTimezone = DEFAULT_TZ;

function isValidTimezone(tz){
  if(!tz) return false;
  try{ new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; }
  catch(e){ return false; }
}
function loadTimezone(){
  try{
    const tz = Store.getRaw(TZ_STORAGE_KEY);
    return isValidTimezone(tz) ? tz : DEFAULT_TZ;
  }catch(e){ return DEFAULT_TZ; }
}
function saveTimezone(tz){
  try{ Store.setRaw(TZ_STORAGE_KEY, tz); }catch(e){ /* ignore */ }
}

const _tzFmtCache = {};
function tzFormatter(tz){
  if(!_tzFmtCache[tz]){
    _tzFmtCache[tz] = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hour12:false,
      year:'numeric', month:'2-digit', day:'2-digit',
      hour:'2-digit', minute:'2-digit', second:'2-digit'
    });
  }
  return _tzFmtCache[tz];
}
// The wall-clock reading of an instant, as seen in `tz`.
function zoneParts(date, tz){
  const p = {};
  tzFormatter(tz || appTimezone).formatToParts(date).forEach(x=>{ if(x.type !== 'literal') p[x.type] = x.value; });
  return { year:+p.year, month:+p.month, day:+p.day, hour:(+p.hour) % 24, minute:+p.minute, second:+p.second };
}
// How far ahead of UTC the zone is at that instant (handles DST).
function zoneOffsetMs(date, tz){
  const p = zoneParts(date, tz);
  const asUtc = Date.UTC(p.year, p.month-1, p.day, p.hour, p.minute, p.second);
  return asUtc - (date.getTime() - date.getMilliseconds());
}
// Wall clock in the app zone → the absolute instant it refers to.
function zonedInstant(y, mo, d, hh, mm){
  const guess = Date.UTC(y, mo-1, d, hh, mm, 0);
  let off = zoneOffsetMs(new Date(guess), appTimezone);
  off = zoneOffsetMs(new Date(guess - off), appTimezone);   // second pass settles DST edges
  return new Date(guess - off);
}
// "What calendar day is it" — in the app zone, never the browser's.
function localIso(d){
  const p = zoneParts(d || new Date(), appTimezone);
  return p.year + '-' + String(p.month).padStart(2,'0') + '-' + String(p.day).padStart(2,'0');
}
// A Date whose browser-local Y/M/D match today in the app zone. Used purely as
// a month pointer for the calendar grids, never as an instant.
function zoneTodayPointer(){
  const p = zoneParts(new Date(), appTimezone);
  return new Date(p.year, p.month-1, p.day);
}
// Anchor both dates at UTC noon so DST can never shift the day count.
function isoToUtcNoon(iso){
  const [y,m,d] = iso.split('-').map(Number);
  return Date.UTC(y, m-1, d, 12, 0, 0);
}
function currentZoneTimeLabel(){
  const p = zoneParts(new Date(), appTimezone);
  const off = zoneOffsetMs(new Date(), appTimezone) / 3600000;
  const sign = off >= 0 ? '+' : '-';
  const abs = Math.abs(off);
  const hh = Math.floor(abs);
  const mm = Math.round((abs - hh) * 60);
  const utc = 'UTC' + sign + hh + (mm ? ':' + String(mm).padStart(2,'0') : '');
  return `${String(p.hour).padStart(2,'0')}:${String(p.minute).padStart(2,'0')} · ${utc}`;
}

function escapeHtml(s){
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

/* ============================================================
   APP LOGO — user-uploaded logo shown top-left (sidebar + login).
   Stored as a base64 data URL in localStorage. Any <img> tagged
   with class "app-logo-img" picks it up; data-default holds the
   fallback image used when no custom logo is set.
   ============================================================ */
const LOGO_STORAGE_KEY = 'app_logo_v1';
/* Sidebar logo rendering mode:
     'white'    → forced white silhouette (safe on the dark sidebar, drops brand colours)
     'original' → the uploaded image as-is
   Only affects the sidebar; the login card is light, so its logo is never filtered. */
const LOGO_STYLE_KEY = 'app_logo_style_v1';

function loadLogoStyle(){
  try{ return (Store.getRaw(LOGO_STYLE_KEY) === 'original') ? 'original' : 'white'; }
  catch(e){ return 'white'; }
}
function saveLogoStyle(style){
  try{ Store.setRaw(LOGO_STYLE_KEY, style); }catch(e){ /* ignore */ }
}

function loadLogo(){
  try{ return Store.getRaw(LOGO_STORAGE_KEY) || ''; }
  catch(e){ return ''; }
}
function saveLogo(dataUrl){
  try{
    Store.setRaw(LOGO_STORAGE_KEY, dataUrl);
    return true;
  }catch(e){
    // The size cap cannot promise the *total* fits: the rooms blob may already
    // be near the quota. Only the logo key fails here, so the task data is safe.
    logAppError('บันทึกโลโก้ไม่สำเร็จ', e);
    alert(t(isQuotaError(e) ? 'alert.logoFull' : 'alert.saveFail'));
    return false;
  }
}
function clearLogo(){
  try{ Store.removeRaw(LOGO_STORAGE_KEY); }
  catch(e){ /* ignore */ }
}
function applyLogo(){
  const logo = loadLogo();
  const white = (loadLogoStyle() === 'white');
  document.querySelectorAll('.app-logo-img').forEach(img=>{
    const def = img.dataset.default || '';
    const src = logo || def;
    if(src){
      img.src = src;
      img.style.display = '';
    }else{
      img.removeAttribute('src');
      img.style.display = 'none';
    }
    // Only the sidebar copy is filtered — the login card has a light background.
    const inSidebar = !!img.closest('.sidebar');
    img.classList.toggle('logo-white', inSidebar && white);
  });
}
function updateLogoStyleToggleUI(){
  const style = loadLogoStyle();
  document.querySelectorAll('.logo-style-btn').forEach(btn=>{
    btn.classList.toggle('active', btn.dataset.logoStyle === style);
  });
}
function applyLogoStyle(style){
  saveLogoStyle(style === 'original' ? 'original' : 'white');
  applyLogo();
  updateLogoStyleToggleUI();
  renderSettingLogoPreview();
}
function renderSettingLogoPreview(){
  const logo = loadLogo();
  const img = document.getElementById('settingLogoPreview');
  const empty = document.getElementById('settingLogoEmpty');
  if(!img) return;
  // Mirror the sidebar: dark plate + white silhouette when that mode is on.
  const white = (loadLogoStyle() === 'white');
  const box = img.closest('.setting-logo-preview');
  if(box) box.classList.toggle('preview-dark', white);
  img.classList.toggle('logo-white', white);
  if(logo){
    img.src = logo;
    img.style.display = 'block';
    if(empty) empty.style.display = 'none';
  }else{
    img.removeAttribute('src');
    img.style.display = 'none';
    if(empty) empty.style.display = 'flex';
  }
}

/* ============================================================
   BOARD — the personal task board ("ไดอารี่ส่วนตัว").
   Kept as a single-board version of the original multi-board
   engine, so calendar/list/kanban logic is unchanged.
   ============================================================ */
/* ============================================================
   ROOMS — the app is organised into 1–5 rooms. Each room owns its
   own Task cards, Notes, Status config and Category config. The
   Main Calendar (outside rooms) aggregates Task cards from every
   room; the global Note page is a single room-less notepad.

   BOARDS is a runtime map keyed by roomId, so the existing board
   engine (which looks up BOARDS[boardKey]) keeps working — a
   "board" is now simply the currently-selected room.
   ============================================================ */
const ROOMS_STORAGE_KEY = 'app_rooms_v1';
const GLOBAL_NOTES_KEY  = 'app_global_notes_v1';
const MAX_ROOMS = 5;

const DEFAULT_STATUSES = [
  { name:"To Do",       color:"#FDBD31", isComplete:false },
  { name:"In Progress", color:"#FB7562", isComplete:false },
  { name:"Done",        color:"#6B8F71", isComplete:true  },
  { name:"On Hold",     color:"#B0A28C", isComplete:false },
  { name:"Cancelled",   color:"#8A7A6E", isComplete:false }
];
const DEFAULT_CATEGORIES = [
  { name:"Solo Traveling",   color:"#4A90A4" },
  { name:"Friend",           color:"#FDBD31" },
  { name:"Family",           color:"#FB7562" },
  { name:"Couple",           color:"#D46A9F" },
  { name:"Hobby",            color:"#6B8F71" },
  { name:"Business Meeting", color:"#272727" },
  { name:"Important Task",   color:"#C6432E" },
  { name:"Shopping",         color:"#8A7A6E" }
];

const BOARDS = {};        // roomId -> room object (runtime "board")
let rooms = [];           // ordered, persisted list of rooms
let currentRoomId = null; // room currently shown in the room pages
let globalNotes = [];     // room-less notes (top-level Note page)

function roomUid(){ return 'room_' + Date.now() + '_' + Math.random().toString(36).slice(2,7); }

// A fresh room: default status + category config, no data yet.
function makeRoom(name, nameTh){
  return {
    id: roomUid(),
    name: name || 'Example',
    nameTh: nameTh || '',          // optional Thai label; '' means "fall back to name"
    statusConfig: DEFAULT_STATUSES.map(s=>({...s})),
    categoryConfig: DEFAULT_CATEGORIES.map(c=>({...c})),
    cards: [],
    notes: []
  };
}

// The label to SHOW for a room. Thai UI prefers nameTh when set; everything
// else (and English UI) uses name. This is display only — matching, dedup, and
// storage all key off room.id and room.name, never this.
function roomLabel(room){
  if(!room) return '';
  if(currentLang === 'th' && room.nameTh) return room.nameTh;
  return room.name || '';
}

// Persist only the durable fields; derived + runtime state is rebuilt on load.
function roomToStored(r){
  return { id:r.id, name:r.name, nameTh:r.nameTh || '', statusConfig:r.statusConfig, categoryConfig:r.categoryConfig, cards:r.cards, notes:r.notes };
}
function saveRooms(){
  try{ Store.setRaw(ROOMS_STORAGE_KEY, JSON.stringify(rooms.map(roomToStored))); }
  catch(e){ logAppError('บันทึกห้องไม่สำเร็จ', e); alertSaveFailure(e); }
}
function normalizeStoredRoom(r){
  const room = {
    id: r.id || roomUid(),
    name: r.name || 'Room',
    nameTh: (typeof r.nameTh === 'string') ? r.nameTh : '',   // old rooms: no Thai label
    statusConfig: (Array.isArray(r.statusConfig) && r.statusConfig.length) ? r.statusConfig.map(s=>({...s})) : DEFAULT_STATUSES.map(s=>({...s})),
    categoryConfig: (Array.isArray(r.categoryConfig) && r.categoryConfig.length) ? r.categoryConfig.map(c=>({...c})) : DEFAULT_CATEGORIES.map(c=>({...c})),
    cards: Array.isArray(r.cards) ? r.cards : [],
    notes: Array.isArray(r.notes) ? r.notes : []
  };
  if(!room.statusConfig.some(s=>s.isComplete)) room.statusConfig[room.statusConfig.length-1].isComplete = true;
  return room;
}
// Cards used to carry a base64 `image`. The feature is gone; drop whatever is
// left in storage so the blob shrinks on the next save instead of sitting there.
let strippedLegacyImages = false;
function stripLegacyImages(list){
  list.forEach(r=> (r.cards || []).forEach(c=>{
    if('image' in c){ delete c.image; strippedLegacyImages = true; }
  }));
  return list;
}
function loadRooms(){
  try{
    const raw = Store.getRaw(ROOMS_STORAGE_KEY);
    if(!raw) return [ makeRoom('Example') ];
    const parsed = JSON.parse(raw);
    if(!Array.isArray(parsed) || parsed.length === 0) return [ makeRoom('Example') ];
    return stripLegacyImages(parsed.map(normalizeStoredRoom));
  }catch(e){
    logAppError('โหลดห้องไม่สำเร็จ', e);
    return [ makeRoom('Example') ];
  }
}

// Derive board-engine fields (statuses / colors / completeStatus /
// categoryOptions / categoryColors) from the room's config, and make
// sure per-room runtime state (calendar month, filters, paging) exists.
function applyRoomDerived(room){
  room.key = room.id;
  room.statuses = room.statusConfig.map(s=>s.name);
  room.colors = {};
  room.statusConfig.forEach(s=>{ room.colors[s.name] = s.color; });
  const complete = room.statusConfig.find(s=>s.isComplete) || room.statusConfig[room.statusConfig.length-1];
  room.completeStatus = complete.name;
  room.terminal = [complete.name];        // only the completed status is exempt from overdue
  room.excludeDueDateStatuses = [];        // every status can carry a due date
  room.categoryOptions = room.categoryConfig.map(c=>c.name);
  room.categoryColors = {};
  room.categoryConfig.forEach(c=>{ room.categoryColors[c.name] = c.color; });
  if(!room.calDate)              room.calDate = zoneTodayPointer();
  if(!room.listFilters)          room.listFilters = { status:'all', from:'', to:'' };
  if(room.listPage == null)      room.listPage = 1;
  if(!room.completedFilters)     room.completedFilters = { search:'', from:'', to:'' };
  if(room.completedPage == null) room.completedPage = 1;
  if(room.listCategoryFilter == null) room.listCategoryFilter = 'all';
  if(room.listSort == null) room.listSort = 'due';   // 'due' | 'status' | 'category' | 'due:<statusName>'
  // A saved sort can point at a status that was later renamed or deleted.
  if(String(room.listSort).startsWith('due:') && !room.statuses.includes(room.listSort.slice(4))) room.listSort = 'due';
  return room;
}

// Rebuild the BOARDS map from `rooms` and keep currentRoomId valid.
function rebuildBoards(){
  Object.keys(BOARDS).forEach(k=> delete BOARDS[k]);
  rooms.forEach(r=>{ applyRoomDerived(r); BOARDS[r.id] = r; });
  if(!currentRoomId || !BOARDS[currentRoomId]) currentRoomId = rooms.length ? rooms[0].id : null;
}
function getCurrentRoom(){ return BOARDS[currentRoomId] || null; }

/* ============================================================
   ROOMS MANAGER — Setting page. Add / rename / delete / reorder
   rooms, capped at MAX_ROOMS. At least one room must always
   remain, and deleting a room destroys its Task cards + Notes.
   ============================================================ */
function addRoom(){
  if(rooms.length >= MAX_ROOMS){ alert(t('alert.maxRooms',{n:MAX_ROOMS})); return; }
  rooms.push(makeRoom(uniqueName(rooms, t('room.newName'))));
  saveRooms();
  rebuildBoards();
  renderRoomsEditor();
  refreshSettingEditors();
  renderSidebar();
}

function renameRoom(index, rawEn, rawTh){
  const r = rooms[index]; if(!r) return;
  const newName = String(rawEn == null ? r.name : rawEn).trim();
  const newTh = String(rawTh == null ? (r.nameTh||'') : rawTh).trim();
  // English is the required field; empty English reverts the whole row.
  if(!newName){ alert(t('alert.roomNameEnRequired')); renderRoomsEditor(); return; }
  // Dedup on the English name only (the durable identity); Thai may repeat.
  if(rooms.some((x,i)=> i!==index && x.name === newName)){
    alert(t('alert.dupRoom'));
    renderRoomsEditor();
    return;
  }
  if(newName === r.name && newTh === (r.nameTh||'')) return;   // nothing changed
  r.name = newName;
  r.nameTh = newTh;
  saveRooms();
  renderRoomsEditor();
  renderSettingRoomPicker();
  renderSidebar();
}

function deleteRoom(index){
  const r = rooms[index]; if(!r) return;
  if(rooms.length <= 1){ alert(t('alert.cantDeleteLastRoom')); return; }
  if(!confirm(t('confirm.deleteRoom',{ name:roomLabel(r), cards:r.cards.length, notes:r.notes.length }))) return;

  const snap = snapshotData();                        // taken before anything moves
  const wasCurrent = (currentRoomId === r.id);
  if(settingRoomId === r.id) settingRoomId = null;   // getSettingRoom() re-picks
  // Drop the deleted room's Home preferences so they don't linger in storage.
  if(homeSettings.featured === r.id) homeSettings.featured = null;
  if(homeSettings.modes && homeSettings.modes[r.id]) delete homeSettings.modes[r.id];
  saveHomeSettings();
  const viewingDeleted = !!(currentView && currentView.type === 'room' && currentView.roomId === r.id);
  rooms.splice(index, 1);
  if(wasCurrent) currentRoomId = null;                   // rebuildBoards() re-picks the first room
  saveRooms();
  rebuildBoards();
  // If the deleted room's page was on screen, actually leave it — otherwise the
  // DOM keeps showing a page whose room no longer exists.
  if(viewingDeleted){
    navigateTo({ type:'setting' });
    offerUndo(t('undo.room', { name: roomLabel(r) }), snap);
    return;
  }
  renderRoomsEditor();
  refreshSettingEditors();
  renderSidebar();
  offerUndo(t('undo.room', { name: roomLabel(r) }), snap);
}

let roomDragFromIndex = null;
function reorderRoom(from, to){
  if(from === null || to === null || from === to) return;
  if(from < 0 || to < 0 || from >= rooms.length || to >= rooms.length) return;
  const [moved] = rooms.splice(from, 1);
  rooms.splice(to, 0, moved);
  saveRooms();
  rebuildBoards();
  renderRoomsEditor();
  renderSettingRoomPicker();
  renderSidebar();
}

function renderRoomsEditor(){
  renderExportRooms();   // the export picker lists rooms too
  const list = document.getElementById('roomsEditorList');
  if(!list) return;
  const canDelete = rooms.length > 1;

  // Written from JS (not data-i18n) because the copy interpolates MAX_ROOMS.
  const desc = document.getElementById('settingRoomsDesc');
  if(desc) desc.textContent = t('setting.rooms.desc',{n:MAX_ROOMS});

  list.innerHTML = rooms.map((r,i)=>`
    <div class="room-editor-row" data-index="${i}" draggable="false">
      <span class="status-drag-handle" title="${t('status.dragHandle')}">⠿</span>
      <div class="room-editor-main">
        <div class="room-name-fields">
          <input type="text" class="room-name-input" data-lang="en" value="${escapeHtml(r.name)}" maxlength="40" placeholder="${escapeHtml(t('room.nameEn'))}">
          <input type="text" class="room-name-input" data-lang="th" value="${escapeHtml(r.nameTh || '')}" maxlength="40" placeholder="${escapeHtml(t('room.nameTh'))}">
        </div>
        <div class="room-editor-meta">${t('room.count',{c:r.cards.length, n:r.notes.length})}</div>
      </div>
      ${canDelete
        ? '<button class="btn-icon room-del-btn" title="'+escapeHtml(t('room.delete'))+'">🗑️</button>'
        : '<span class="status-locked" title="'+escapeHtml(t('alert.cantDeleteLastRoom'))+'">🔒</span>'}
    </div>
  `).join('');

  list.querySelectorAll('.room-name-input').forEach(inp=>{
    inp.addEventListener('change', (e)=>{
      const row = e.target.closest('.room-editor-row');
      const i = parseInt(row.dataset.index, 10);
      const en = row.querySelector('.room-name-input[data-lang="en"]').value;
      const th = row.querySelector('.room-name-input[data-lang="th"]').value;
      renameRoom(i, en, th);
    });
  });
  list.querySelectorAll('.room-del-btn').forEach(btn=>{
    btn.addEventListener('click', (e)=>{
      const i = parseInt(e.target.closest('.room-editor-row').dataset.index, 10);
      deleteRoom(i);
    });
  });

  // Drag-to-reorder: the row only becomes draggable while grabbing the handle,
  // so the name input stays clickable.
  list.querySelectorAll('.room-editor-row').forEach(row=>{
    const handle = row.querySelector('.status-drag-handle');
    handle.addEventListener('mousedown', ()=>{ row.draggable = true; });
    handle.addEventListener('touchstart', ()=>{ row.draggable = true; }, { passive:true });

    row.addEventListener('dragstart', (e)=>{
      roomDragFromIndex = parseInt(row.dataset.index, 10);
      row.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(roomDragFromIndex));
    });
    row.addEventListener('dragend', ()=>{
      row.draggable = false;
      row.classList.remove('dragging');
      list.querySelectorAll('.room-editor-row').forEach(x=> x.classList.remove('drag-over'));
    });
    row.addEventListener('dragover', (e)=>{
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      row.classList.add('drag-over');
    });
    row.addEventListener('dragleave', ()=> row.classList.remove('drag-over'));
    row.addEventListener('drop', (e)=>{
      e.preventDefault();
      row.classList.remove('drag-over');
      const to = parseInt(row.dataset.index, 10);
      reorderRoom(roomDragFromIndex, to);
      roomDragFromIndex = null;
    });
  });

  // Add button reflects the cap.
  const addBtn = document.getElementById('btnAddRoom');
  if(addBtn){
    const full = rooms.length >= MAX_ROOMS;
    addBtn.disabled = full;
    addBtn.textContent = full ? t('setting.rooms.full',{n:MAX_ROOMS}) : t('setting.rooms.add');
  }
}

/* ============================================================
   STATUS & CATEGORY CONFIG — per-room, edited from the Setting page.

   The Setting page has its own room picker (settingRoomId), which is
   independent of the room currently open in the room pages
   (currentRoomId). Board DOM is only re-rendered when the edited room
   happens to be the one on screen.

   Status: exactly one entry is flagged isComplete. It can be renamed
   and recoloured but never deleted, and it stays the "completed"
   status that syncs with the Completed view.
   Category: same shape minus isComplete. At least one must remain,
   because every card carries a category.
   ============================================================ */
let settingRoomId = null;

function getSettingRoom(){
  if(settingRoomId && BOARDS[settingRoomId]) return BOARDS[settingRoomId];
  settingRoomId = currentRoomId || (rooms[0] && rooms[0].id) || null;
  return BOARDS[settingRoomId] || null;
}
// Editing a room that isn't on screen shouldn't repaint the room pages.
function refreshIfVisible(room){
  if(room && room.id === currentRoomId) refreshBoard(room);
}
function refreshSettingEditors(){
  renderSettingRoomPicker();
  renderStatusEditor();
  renderCategoryEditor();
}

function getCompleteIndex(room){
  const i = room.statusConfig.findIndex(s=>s.isComplete);
  return i >= 0 ? i : room.statusConfig.length - 1;
}
function uniqueName(list, base){
  const names = list.map(x=>x.name);
  if(!names.includes(base)) return base;
  let i = 2;
  while(names.includes(base + ' ' + i)) i++;
  return base + ' ' + i;
}

/* ---------------- Setting page tabs ---------------- */
const SETTING_TABS = ['app','rooms','notify','theme'];
let settingTab = 'app';   // remembered for the session

function showSettingTab(tab){
  settingTab = SETTING_TABS.includes(tab) ? tab : 'app';
  SETTING_TABS.forEach(k=>{
    const pane = document.getElementById('setting-tab-' + k);
    if(pane) pane.style.display = (k === settingTab) ? 'block' : 'none';
  });
  document.querySelectorAll('.setting-tab-btn').forEach(b=>{
    b.classList.toggle('active', b.dataset.settab === settingTab);
  });
}

/* ---------------- Colour maths ----------------
   A palette gives four colours; the app needs fifteen tokens, and some of
   them carry hard legibility requirements (buttons print white text, the
   sidebar prints light text). So the four seeds are treated as intent and
   the tokens are derived, darkening a seed only as far as contrast demands.
   Ratios below are WCAG relative-luminance contrast.
   ---------------------------------------------------------------- */
function hexToRgb(hex){
  let h = String(hex).replace('#','');
  if(h.length === 3) h = h.split('').map(c=>c+c).join('');
  return [parseInt(h.slice(0,2),16), parseInt(h.slice(2,4),16), parseInt(h.slice(4,6),16)];
}
function rgbToHex(rgb){
  return '#' + rgb.map(c=> Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2,'0')).join('').toUpperCase();
}
function rgbToHsl(rgb){
  const r = rgb[0]/255, g = rgb[1]/255, b = rgb[2]/255;
  const mx = Math.max(r,g,b), mn = Math.min(r,g,b), l = (mx+mn)/2;
  let h = 0, s = 0;
  if(mx !== mn){
    const d = mx - mn;
    s = l > 0.5 ? d/(2-mx-mn) : d/(mx+mn);
    if(mx === r)      h = (g-b)/d + (g < b ? 6 : 0);
    else if(mx === g) h = (b-r)/d + 2;
    else              h = (r-g)/d + 4;
    h *= 60;
  }
  return [h, s*100, l*100];
}
function hslToRgb(h, s, l){
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(100, s)) / 100;
  l = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2*l - 1)) * s;
  const x = c * (1 - Math.abs(((h/60) % 2) - 1));
  const m = l - c/2;
  let rgb;
  if(h < 60)       rgb = [c,x,0];
  else if(h < 120) rgb = [x,c,0];
  else if(h < 180) rgb = [0,c,x];
  else if(h < 240) rgb = [0,x,c];
  else if(h < 300) rgb = [x,0,c];
  else             rgb = [c,0,x];
  return rgb.map(v=> (v+m) * 255);
}
function luminance(hex){
  return hexToRgb(hex).map(c=>{
    const v = c/255;
    return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4);
  }).reduce((a,v,i)=> a + v * [0.2126,0.7152,0.0722][i], 0);
}
function contrast(a, b){
  const l1 = luminance(a), l2 = luminance(b);
  return (Math.max(l1,l2) + 0.05) / (Math.min(l1,l2) + 0.05);
}
function mixHex(a, b, t){          // t = how much of `a`
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex([0,1,2].map(i=> B[i] + t * (A[i] - B[i])));
}
function setL(hex, L, S){
  const [h, s] = rgbToHsl(hexToRgb(hex));
  return rgbToHex(hslToRgb(h, S == null ? s : S, L));
}
// Walk the lightness down (or up) until the colour is readable against `other`.
function darkenUntil(hex, target, other){
  other = other || '#FFFFFF';
  let [h, s, l] = rgbToHsl(hexToRgb(hex));
  let out = rgbToHex(hslToRgb(h, s, l));
  while(l > 2 && contrast(out, other) < target){
    l -= 0.5;
    out = rgbToHex(hslToRgb(h, s, l));
  }
  return out;
}
function lightenUntil(hex, target, other){
  other = other || '#000000';
  let [h, s, l] = rgbToHsl(hexToRgb(hex));
  let out = rgbToHex(hslToRgb(h, s, l));
  while(l < 98 && contrast(out, other) < target){
    l += 0.5;
    out = rgbToHex(hslToRgb(h, s, l));
  }
  return out;
}

// Ink for a background we are not allowed to change — a Status or Category
// colour the user picked. Prefer a tinted near-black over flat #101010, but
// only if it actually reads; otherwise take whichever side wins.
function inkOn(bg){
  const [h, s] = rgbToHsl(hexToRgb(bg));
  const tinted = rgbToHex(hslToRgb(h, clamp(s, 0, 55), 14));
  if(contrast(bg, tinted)   >= 4.5) return tinted;
  if(contrast(bg, '#FFFFFF') >= 4.5) return '#FFFFFF';
  return contrast(bg, '#101010') >= contrast(bg, '#FFFFFF') ? '#101010' : '#FFFFFF';
}
// A data colour used as *text* on a surface: nudge it until it reads there.
function inkFor(color, surface){
  return luminance(surface) > 0.4
    ? darkenUntil(color, 4.5, surface)
    : lightenUntil(color, 4.5, surface);
}

// The notification badge is the one place --c-danger lands on --c-deep instead
// of on a panel. Brick red on Bubblegum's deep-rose sidebar is 1.85:1 — red on
// red. Push it off the sidebar colour, then pick ink for wherever it lands.
function badgeColors(){
  const tk = currentTokens();
  const deep = tk['--c-deep'];
  let bg = tk['--c-danger'];
  if(contrast(bg, deep) < 3.0){
    bg = luminance(deep) > 0.4 ? darkenUntil(bg, 3.0, deep) : lightenUntil(bg, 3.0, deep);
  }
  return { bg, ink: pickOnFill(bg) };
}

/* ---------------- Ink on Status / Category colours ----------------
   inkOn() guarantees legibility, but it takes the choice away: white text on a
   calendar chip is a look, and one this app used to have. So the automatic
   answer becomes one option among four rather than the only one.

   'theme' keeps inkOn(): the app's colour system decides per swatch.
   'dark' / 'light' / 'custom' pin the ink and accept whatever contrast follows —
   the setting screen names the swatches that go unreadable rather than silently
   overriding the choice.

   A card may override all of this for its own pills and chips.
   ---------------------------------------------------------------- */
const INK_STORAGE_KEY = 'app_ink_v1';
const INK_MODES = ['theme', 'dark', 'light', 'custom'];
const INK_DARK  = '#101010';
const INK_LIGHT = '#FFFFFF';
let inkSettings = { mode:'theme', color:'#FFFFFF' };

function loadInkSettings(){
  try{
    const raw = Store.getRaw(INK_STORAGE_KEY);
    if(!raw) return { mode:'theme', color:'#FFFFFF' };
    const p = JSON.parse(raw);
    return {
      mode:  INK_MODES.includes(p.mode) ? p.mode : 'theme',
      color: /^#[0-9a-fA-F]{6}$/.test(p.color) ? p.color.toUpperCase() : '#FFFFFF'
    };
  }catch(e){
    logAppError('โหลดสีตัวอักษรไม่สำเร็จ', e);
    return { mode:'theme', color:'#FFFFFF' };
  }
}
function saveInkSettings(){
  try{ Store.setRaw(INK_STORAGE_KEY, JSON.stringify(inkSettings)); }
  catch(e){ logAppError('บันทึกสีตัวอักษรไม่สำเร็จ', e); }
}

// `card` may be a card object or a calendar instance — both carry textMode/textColor.
function resolveInk(bg, card){
  if(card && card.textMode === 'custom' && /^#[0-9a-fA-F]{6}$/.test(card.textColor || '')){
    return card.textColor;
  }
  switch(inkSettings.mode){
    case 'dark':   return INK_DARK;
    case 'light':  return INK_LIGHT;
    case 'custom': return inkSettings.color;
    default:       return inkOn(bg);
  }
}

// Every distinct Status/Category colour across every room, with the ink the
// current setting would print on it. Used to warn, never to override.
function inkAudit(){
  const seen = new Map();
  rooms.forEach(r=>{
    (r.statusConfig || []).forEach(x=> seen.set(x.color.toUpperCase(), x.name));
    (r.categoryConfig || []).forEach(x=> seen.set(x.color.toUpperCase(), x.name));
  });
  return [...seen].map(([color, name])=>{
    const ink = resolveInk(color, null);
    return { color, name, ink, ratio: contrast(color, ink) };
  }).sort((a,b)=> a.ratio - b.ratio);
}

// The two halves of a progress bar sit edge to edge, so the unfinished half has
// to separate from the finished half — whose colour the user chose. No fixed
// token can promise that: --c-highlight collided with a Mulberry accent at
// 1.01:1, and the old beige sat at 1.09:1 against a yellow Done. So derive it.
// Keeps a trace of the Done hue, then walks away from it until 3:1 (WCAG 1.4.11).
function wipColor(done, panel){
  const light = luminance(panel) > 0.4;
  const base  = mixHex(done, panel, 0.18);
  let out = light ? lightenUntil(base, 3.0, done) : darkenUntil(base, 3.0, done);
  if(contrast(out, done) < 3.0){
    // Done is already at the surface's extreme; the only room left is the other way.
    out = light ? darkenUntil(base, 3.0, done) : lightenUntil(base, 3.0, done);
  }
  return out;
}

const clamp = (v, lo, hi)=> Math.min(Math.max(v, lo), hi);

// White first (cleanest), then the theme's own text colour, then near-black.
function pickOnAccent(fill, text){
  if(contrast(fill, '#FFFFFF') >= 4.5) return '#FFFFFF';
  if(contrast(fill, text)      >= 4.5) return text;
  if(contrast(fill, '#101010') >= 4.5) return '#101010';
  return null;
}
// For solid theme fills whose colour we control (deep, danger): whichever of
// white / near-black reads on them. Both always pass by construction.
function pickOnFill(bg){
  return contrast(bg, '#FFFFFF') >= contrast(bg, '#101010') ? '#FFFFFF' : '#101010';
}

// seeds = { deep, accent, pop, pale, button? } — the four colours of a palette.
// The same four seeds drive both modes; what changes is which direction each
// token is pushed. Dark mode is not "swap panel and text": the ink accent has
// to be *lightened* until it reads on a dark panel, danger too, while the fill
// accent stays as vivid as the palette intended.
function buildTheme(seeds, mode){
  return mode === 'dark' ? buildDarkTheme(seeds) : buildLightTheme(seeds);
}

function buildLightTheme(seeds){
  const deep   = darkenUntil(seeds.deep, 9.0);      // light text has to read on it
  const accent = darkenUntil(seeds.accent, 4.6);    // ink accent, read on a white panel
  const text   = darkenUntil(mixHex(accent, deep, 0.25), 11.0);
  const muted  = darkenUntil(mixHex(text, '#FFFFFF', 0.58), 3.4);

  // A near-grey pale colour has no meaningful hue (hue 0 reads as red once you
  // force saturation onto it), so borrow the accent's hue for the light tints.
  const paleSat = rgbToHsl(hexToRgb(seeds.pale))[1];
  const paleLit = rgbToHsl(hexToRgb(seeds.pale))[2];
  const tint = paleSat >= 6
    ? seeds.pale
    : rgbToHex(hslToRgb(rgbToHsl(hexToRgb(accent))[0], 40, paleLit));
  const ts = rgbToHsl(hexToRgb(tint))[1];
  const popSat = rgbToHsl(hexToRgb(seeds.pop))[1];

  const navText = setL(tint, 88, clamp(ts, 20, 55));
  const navStep = t => mixHex(navText, deep, t);

  // The fill accent keeps its seed as long as *some* text colour reads on it.
  // Only if white, the body text and near-black all fail do we darken it.
  let fill = seeds.button || seeds.accent;
  let onAccent = pickOnAccent(fill, text);
  if(!onAccent){
    fill = darkenUntil(fill, 4.6);
    onAccent = '#FFFFFF';
  }
  const danger = '#C6432E';   // 4.95:1 on white, both as ink and as a fill

  return {
    '--c-deep':        deep,
    '--c-on-deep':     pickOnFill(deep),
    '--c-magenta':     accent,
    '--c-accent':      fill,
    '--c-on-accent':   onAccent,
    '--c-cream':       setL(tint, 89, clamp(ts, 14, 34)),
    '--c-bg':          setL(tint, 95, Math.min(ts, 30)),
    '--c-panel':       '#FFFFFF',
    '--c-border':      setL(tint, 87, clamp(ts, 10, 26)),
    '--c-text':        text,
    '--c-muted':       muted,
    '--c-highlight':   setL(seeds.pop, 85, clamp(popSat, 18, 40)),
    '--c-danger':      danger,
    '--c-on-danger':   pickOnFill(danger),
    '--c-nav-text':    navText,
    '--c-nav-heading': navStep(0.86),
    '--c-nav-link':    navStep(0.78),
    '--c-nav-sublink': navStep(0.70),
    '--c-nav-footer':  navStep(0.62)
  };
}

function buildDarkTheme(seeds){
  const dHsl = rgbToHsl(hexToRgb(seeds.deep));
  const aHsl = rgbToHsl(hexToRgb(seeds.accent));
  const pHsl = rgbToHsl(hexToRgb(seeds.pale));

  // Surfaces carry the sidebar's hue at low saturation. A near-grey seed has no
  // usable hue, so fall back to the accent's — same trap as the light ramp.
  const surfHue = dHsl[1] >= 6 ? dHsl[0] : aHsl[0];
  const surfSat = clamp(dHsl[1], 8, 22);
  const surf = (L, sat)=> rgbToHex(hslToRgb(surfHue, sat == null ? surfSat : sat, L));

  const deep   = surf(8);     // sidebar, darkest
  const bg     = surf(12);    // page behind the panels
  const panel  = surf(17);    // the cards themselves
  const cream  = surf(22);    // hover surface
  const border = surf(28, Math.max(surfSat - 4, 6));

  const tintHue = pHsl[1] >= 6 ? pHsl[0] : surfHue;
  const text  = rgbToHex(hslToRgb(tintHue, 12, 93));
  const muted = lightenUntil(rgbToHex(hslToRgb(tintHue, 11, 60)), 3.4, panel);

  // The ink accent has to climb, not fall: it now sits on a dark panel.
  const accent = lightenUntil(seeds.accent, 4.5, panel);

  // A fill accent is a *shape* before it is a label: if it does not separate
  // from the panel it sits on, the button stops looking like a button no matter
  // how legible its text is. Ocean/Sangria/Mulberry all ship dark accents, which
  // vanish into a dark panel — so climb until the edge is visible. Lightening
  // only ever increases contrast against a dark panel, so the later ink check
  // cannot undo this.
  let fill = seeds.button || seeds.accent;
  if(contrast(fill, panel) < 3.0) fill = lightenUntil(fill, 3.0, panel);
  let onAccent = pickOnAccent(fill, '#101010');
  if(!onAccent){
    fill = lightenUntil(fill, 4.6, '#101010');
    onAccent = '#101010';
  }
  const danger = lightenUntil('#C6432E', 4.5, panel);

  const popSat = rgbToHsl(hexToRgb(seeds.pop))[1];
  const navText = rgbToHex(hslToRgb(tintHue, clamp(pHsl[1], 8, 28), 88));
  const navStep = t => mixHex(navText, deep, t);

  return {
    '--c-deep':        deep,
    '--c-on-deep':     pickOnFill(deep),
    '--c-magenta':     accent,
    '--c-accent':      fill,
    '--c-on-accent':   onAccent,
    '--c-cream':       cream,
    '--c-bg':          bg,
    '--c-panel':       panel,
    '--c-border':      border,
    '--c-text':        text,
    '--c-muted':       muted,
    '--c-highlight':   setL(seeds.pop, 31, clamp(popSat, 20, 45)),
    '--c-danger':      danger,
    '--c-on-danger':   pickOnFill(danger),
    '--c-nav-text':    navText,
    '--c-nav-heading': navStep(0.86),
    '--c-nav-link':    navStep(0.78),
    '--c-nav-sublink': navStep(0.70),
    '--c-nav-footer':  navStep(0.62)
  };
}

const THEME_STORAGE_KEY = 'app_theme_v1';

// --c-magenta is the *ink* accent: it must stay readable as text and borders on
// a white panel, so it can never be a vivid colour. --c-accent is the *fill*
// accent (buttons, the active nav pill) and may be as loud as the palette wants,
// because --c-on-accent carries whatever text colour that fill can support.
// Collapsing the two is what made Harbor's orange vanish into a drag-over tint.
const THEME_TOKENS = [
  '--c-deep', '--c-on-deep', '--c-magenta', '--c-accent', '--c-on-accent',
  '--c-cream', '--c-bg', '--c-panel', '--c-border', '--c-text', '--c-muted',
  '--c-highlight', '--c-danger', '--c-on-danger',
  '--c-nav-text', '--c-nav-heading', '--c-nav-link', '--c-nav-sublink', '--c-nav-footer'
];

const THEME_MODE_KEY = 'app_theme_mode_v1';
const THEME_MODES = ['light', 'dark'];
let themeMode = 'light';

const CUSTOM_SEED_KEY = 'app_theme_custom_v1';
const SEED_KEYS = ['deep','accent','pop','pale'];
const DEFAULT_CUSTOM_SEEDS = { deep:'#0B2733', accent:'#1F5C74', pop:'#5E958E', pale:'#DCEAE7' };

// Ocean carries explicit tokens: its sidebar ramp is hand-picked warm beige,
// which no derivation from its own four colours would ever produce. Every
// other preset is just the four colours the palette was published with.
const THEMES = [
  {
    // `lightTokens` pins the original palette exactly — its warm beige sidebar
    // ramp is hand-picked and no derivation from these seeds would reproduce it.
    // Dark mode has no such history, so it derives from the seeds like the rest.
    id: 'ocean', name: 'Ocean',
    seeds: { deep:'#0B2733', accent:'#1F5C74', pop:'#5E958E', pale:'#DCEAE7' },
    lightTokens: {
      '--c-deep':'#0B2733', '--c-on-deep':'#FFFFFF', '--c-magenta':'#1F5C74',
      '--c-accent':'#1F5C74', '--c-on-accent':'#FFFFFF',
      '--c-cream':'#DCEAE7', '--c-bg':'#F2F4F3',
      '--c-panel':'#FFFFFF', '--c-border':'#D8E3E1', '--c-text':'#16323D', '--c-muted':'#6E8B90',
      '--c-highlight':'#CFE3E0', '--c-danger':'#C6432E', '--c-on-danger':'#FFFFFF',
      '--c-nav-text':'#F0E6D8', '--c-nav-heading':'#D7CBB8', '--c-nav-link':'#C9BBA8',
      '--c-nav-sublink':'#B9AB96', '--c-nav-footer':'#A99B87'
    }
  },
  // Harbor's orange is the point of the palette, so it drives the fill accent
  // rather than the steel blue, which stays as the ink accent.
  { id:'harbor',    name:'Harbor',    seeds:{ deep:'#112B3C', accent:'#205375', pop:'#F66B0E', pale:'#EFEFEF', button:'#F66B0E' } },
  { id:'sangria',   name:'Sangria',   seeds:{ deep:'#5E244E', accent:'#AA1C41', pop:'#E68457', pale:'#FFE8B4' } },
  { id:'mulberry',  name:'Mulberry',  seeds:{ deep:'#56021F', accent:'#7D1C4A', pop:'#D17D98', pale:'#F4CCE9' } },
  { id:'fern',      name:'Fern',      seeds:{ deep:'#1A312C', accent:'#428475', pop:'#89D7B7', pale:'#FFF4E1' } },
  { id:'bubblegum', name:'Bubblegum', seeds:{ deep:'#FF90BB', accent:'#FF90BB', pop:'#8ACCD5', pale:'#F8F8E1' } },
  // --- extra palettes (derived from supplied swatches; tweak freely) ---
  { id:'terracotta', name:'Terracotta', seeds:{ deep:'#5E6A4E', accent:'#B96A4E', pop:'#E9D9C0', pale:'#F2E8DA' } },
  { id:'azure',      name:'Azure',      seeds:{ deep:'#2A3B86', accent:'#3E6FD1', pop:'#8FCBDE', pale:'#D3E7EC' } },
  { id:'blossom',    name:'Blossom',    seeds:{ deep:'#FF7CC4', accent:'#FF8FB3', pop:'#FFC79C', pale:'#FBF6C8' } },
  { id:'candy',      name:'Candy',      seeds:{ deep:'#C25E7E', accent:'#FBB6C7', pop:'#9AD4E0', pale:'#FCFAA8' } },
  { id:'sage',       name:'Sage',       seeds:{ deep:'#2C362E', accent:'#3E5045', pop:'#A17C5B', pale:'#DFDACD' } },
  { id:'plum',       name:'Plum',       seeds:{ deep:'#5C4453', accent:'#75505C', pop:'#9A8768', pale:'#D6A98B' } },
  { id:'amethyst',   name:'Amethyst',   seeds:{ deep:'#231145', accent:'#4B2160', pop:'#A0524F', pale:'#DDA05C' } },
  { id:'orchid',     name:'Orchid',     seeds:{ deep:'#3C2168', accent:'#5E3086', pop:'#E0559E', pale:'#FCA3B0' } },
  { id:'sunset',     name:'Sunset',     seeds:{ deep:'#F9515A', accent:'#FB8062', pop:'#FFBE7D', pale:'#FCF07A' } },
  { id:'sky',        name:'Sky',        seeds:{ deep:'#7FA9BA', accent:'#9DC7D6', pop:'#C0DDE4', pale:'#E3F3D9' } },
  { id:'espresso',   name:'Espresso',   seeds:{ deep:'#000000', accent:'#241810', pop:'#43301A', pale:'#E5DED0' } },
  { id:'cocoa',      name:'Cocoa',      seeds:{ deep:'#42292A', accent:'#575859', pop:'#E7D2C4', pale:'#F3E9E4' } },
  { id:'petal',      name:'Petal',      seeds:{ deep:'#C9A7C4', accent:'#FBE9EC', pop:'#FBD9DE', pale:'#F5C6D0' } },
  { id:'obsidian',   name:'Obsidian',   seeds:{ deep:'#2B2B2B', accent:'#552847', pop:'#8E3459', pale:'#F73758' } },
  { id:'crimson',    name:'Crimson',    seeds:{ deep:'#1B1717', accent:'#8B1A17', pop:'#D2402E', pale:'#EFEFEF' } },
  { id:'coral',      name:'Coral',      seeds:{ deep:'#0A1A38', accent:'#8B2144', pop:'#C13350', pale:'#E07A5F' } },
  { id:'custom',    nameKey:'theme.custom', custom:true, seeds:{ ...DEFAULT_CUSTOM_SEEDS } }
];

function themeName(th){ return th.nameKey ? t(th.nameKey) : th.name; }
function themeTokens(th, mode){
  mode = mode || themeMode;
  if(mode === 'light' && th.lightTokens) return th.lightTokens;
  return buildTheme(th.seeds, mode);
}
// Read by every render path that paints a user-chosen colour.
function currentTokens(){ return themeTokens(getTheme(currentThemeId)); }
function panelColor(){ return currentTokens()['--c-panel']; }
function fallbackColor(){ return currentTokens()['--c-muted']; }
function customTheme(){ return THEMES.find(th=> th.custom); }

function loadCustomSeeds(){
  try{
    const raw = Store.getRaw(CUSTOM_SEED_KEY);
    if(!raw) return { ...DEFAULT_CUSTOM_SEEDS };
    const p = JSON.parse(raw);
    const out = { ...DEFAULT_CUSTOM_SEEDS };
    SEED_KEYS.forEach(k=>{ if(/^#[0-9a-fA-F]{6}$/.test(p[k])) out[k] = p[k]; });
    return out;
  }catch(e){
    logAppError('โหลดธีมที่ปรับเองไม่สำเร็จ', e);
    return { ...DEFAULT_CUSTOM_SEEDS };
  }
}
function saveCustomSeeds(){
  try{ Store.setRaw(CUSTOM_SEED_KEY, JSON.stringify(customTheme().seeds)); }
  catch(e){ logAppError('บันทึกธีมที่ปรับเองไม่สำเร็จ', e); }
}

const DEFAULT_THEME_ID = THEMES[0].id;
let currentThemeId = DEFAULT_THEME_ID;

function getTheme(id){
  return THEMES.find(th=> th.id === id) || THEMES[0];
}
function loadThemeId(){
  try{
    const id = Store.getRaw(THEME_STORAGE_KEY);
    return THEMES.some(th=> th.id === id) ? id : DEFAULT_THEME_ID;
  }catch(e){
    logAppError('โหลดธีมไม่สำเร็จ', e);
    return DEFAULT_THEME_ID;
  }
}
function saveThemeId(id){
  try{ Store.setRaw(THEME_STORAGE_KEY, id); }
  catch(e){ logAppError('บันทึกธีมไม่สำเร็จ', e); }
}
function loadThemeMode(){
  try{
    const m = Store.getRaw(THEME_MODE_KEY);
    return THEME_MODES.includes(m) ? m : 'light';
  }catch(e){
    logAppError('โหลดโหมดธีมไม่สำเร็จ', e);
    return 'light';
  }
}
function saveThemeMode(){
  try{ Store.setRaw(THEME_MODE_KEY, themeMode); }
  catch(e){ logAppError('บันทึกโหมดธีมไม่สำเร็จ', e); }
}

function themeStyleEl(){
  let el = document.getElementById('themeVars');
  if(!el){
    el = document.createElement('style');
    el.id = 'themeVars';
    document.head.appendChild(el);   // after styles.css → same specificity, later wins
  }
  return el;
}

function applyTheme(id){
  const th = getTheme(id);
  const tokens = themeTokens(th, themeMode);
  const missing = THEME_TOKENS.filter(k=> !tokens[k]);
  if(missing.length){
    logAppError('ธีม "' + th.id + '" ขาดตัวแปร: ' + missing.join(', '), null);
    return;   // a half-applied palette looks broken; keep the previous one
  }
  currentThemeId = th.id;
  // Tell the browser how dark the palette is, so native controls (number-input
  // spinners, date pickers, dropdowns, scrollbars) render in a matching light/
  // dark style instead of the default white-on-dark clash. Derived per palette,
  // so it tracks all 22 presets + custom + the light/dark toggle automatically.
  const scheme = luminance(tokens['--c-bg']) < 0.4 ? 'dark' : 'light';
  themeStyleEl().textContent =
    'body.jigsaw-theme, .login-screen{\n' + THEME_TOKENS.map(k=> `  ${k}:${tokens[k]};`).join('\n') +
    '\n  color-scheme:' + scheme + ';\n}';
  saveThemeId(th.id);
}

// Ink for Status/Category colours is computed at paint time against the panel,
// so a mode switch has to redraw every surface, not just swap the CSS vars.
function setThemeMode(mode){
  if(!THEME_MODES.includes(mode) || mode === themeMode) return;
  themeMode = mode;
  saveThemeMode();
  applyTheme(currentThemeId);
  refreshAllSurfaces();
  renderInkPreview();     // 'theme' ink is derived from the palette
  renderThemeSetting();
  renderThemeCustomEditor();
}

/* ---------------- Setting ---------------- */
// The card is a shrunk-down picture of the app: dark sidebar, page background,
// two text lines, an accent button — so the palette is judged in context
// rather than as six disconnected squares.
const THEME_CHIPS = ['--c-deep', '--c-accent', '--c-magenta', '--c-highlight', '--c-cream', '--c-danger'];

function themeCardHtml(th){
  const active = th.id === currentThemeId;
  const tk = themeTokens(th);
  const chips = THEME_CHIPS.map(k=> `<span class="theme-chip" style="background:${tk[k]}"></span>`).join('');
  return `<button type="button" class="theme-card ${active ? 'active' : ''}" data-theme="${escapeHtml(th.id)}">
    <div class="theme-preview" style="background:${tk['--c-bg']}; border-color:${tk['--c-border']}">
      <div class="theme-preview-nav" style="background:${tk['--c-deep']}">
        <span class="theme-preview-navline accent" style="background:${tk['--c-accent']}"></span>
        <span class="theme-preview-navline short" style="background:${tk['--c-nav-link']}"></span>
        <span class="theme-preview-navline short" style="background:${tk['--c-nav-sublink']}"></span>
      </div>
      <div class="theme-preview-page">
        <div class="theme-preview-card" style="background:${tk['--c-panel']}; border-color:${tk['--c-border']}">
          <span class="theme-preview-line" style="background:${tk['--c-text']}"></span>
          <span class="theme-preview-line short" style="background:${tk['--c-muted']}"></span>
          <span class="theme-preview-btn" style="background:${tk['--c-accent']}"></span>
        </div>
      </div>
    </div>
    <div class="theme-card-foot">
      <span class="theme-name">${escapeHtml(themeName(th))}</span>
      ${active ? '<span class="theme-active-tag">' + escapeHtml(t('theme.active')) + '</span>' : ''}
    </div>
    <div class="theme-chips">${chips}</div>
  </button>`;
}

// Which seeds buildTheme() had to move to keep text legible. Surfacing this
// matters most in the custom editor: the picker will not always show what the
// app actually paints, and silently ignoring the difference feels like a bug.
function adjustedSeeds(seeds){
  const tk = buildTheme(seeds, themeMode);
  const moved = [];
  if(tk['--c-deep'].toUpperCase()    !== seeds.deep.toUpperCase())   moved.push({ label:t('theme.seed.deep'),   from:seeds.deep,   to:tk['--c-deep'] });
  if(tk['--c-magenta'].toUpperCase() !== seeds.accent.toUpperCase()) moved.push({ label:t('theme.seed.accent'), from:seeds.accent, to:tk['--c-magenta'] });
  return moved;
}

function renderThemeCustomEditor(){
  const wrap = document.getElementById('themeCustomEditor');
  if(!wrap) return;
  const th = customTheme();
  if(currentThemeId !== th.id){ wrap.innerHTML = ''; return; }

  wrap.innerHTML = `<div class="theme-custom">
    <div class="theme-custom-head">
      <h4 class="setting-subtitle">${escapeHtml(t('theme.custom.title'))}</h4>
      <button type="button" class="btn btn-ghost" id="themeCustomReset">${escapeHtml(t('theme.custom.reset'))}</button>
    </div>
    <p class="setting-desc">${escapeHtml(t('theme.custom.desc'))}</p>
    <div class="theme-seed-grid">
      ${SEED_KEYS.map(k=>`<label class="theme-seed">
        <span class="theme-seed-label">${escapeHtml(t('theme.seed.' + k))}</span>
        <input type="color" class="theme-seed-input" data-seed="${k}" value="${th.seeds[k]}">
        <span class="theme-seed-hex" data-hex="${k}">${escapeHtml(th.seeds[k].toUpperCase())}</span>
      </label>`).join('')}
    </div>
    <p class="theme-custom-note" id="themeCustomNote"></p>
  </div>`;

  updateCustomNote();

  wrap.querySelectorAll('.theme-seed-input').forEach(inp=>{
    // `input` fires while the picker is open — repaint live, but never rebuild
    // this editor or the open picker loses focus. Only the cards get redrawn.
    inp.addEventListener('input', ()=> updateCustomSeed(inp.dataset.seed, inp.value));
  });
  const reset = document.getElementById('themeCustomReset');
  if(reset) reset.addEventListener('click', ()=>{
    customTheme().seeds = { ...DEFAULT_CUSTOM_SEEDS };
    saveCustomSeeds();
    if(currentThemeId === 'custom') applyTheme('custom');
    renderThemeSetting();
    renderThemeCustomEditor();
  });
}

function updateCustomNote(){
  const note = document.getElementById('themeCustomNote');
  if(!note) return;
  const seeds = customTheme().seeds;
  const tk = buildTheme(seeds, themeMode);
  const lines = [];

  const moved = adjustedSeeds(seeds);
  if(moved.length){
    lines.push(t('theme.custom.adjusted', {
      t: moved.map(m=> `${m.label} ${m.from.toUpperCase()} → ${m.to}`).join(' · ')
    }));
  }
  // A pale fill keeps its colour but flips to dark text; say so, or the button
  // looks like it ignored the picker.
  if(tk['--c-on-accent'].toUpperCase() !== '#FFFFFF'){
    lines.push(t('theme.custom.darktext'));
  }

  note.style.display = lines.length ? 'block' : 'none';
  note.textContent = lines.join('  ·  ');
}

function updateCustomSeed(key, value){
  if(!SEED_KEYS.includes(key) || !/^#[0-9a-fA-F]{6}$/.test(value)) return;
  const th = customTheme();
  th.seeds[key] = value.toUpperCase();
  saveCustomSeeds();
  if(currentThemeId === th.id) applyTheme(th.id);   // CSS vars → the whole app repaints
  renderThemeSetting();                             // preview swatches follow
  const hex = document.querySelector(`.theme-seed-hex[data-hex="${key}"]`);
  if(hex) hex.textContent = value.toUpperCase();
  updateCustomNote();
}

function renderThemeMode(){
  const wrap = document.getElementById('themeModeToggle');
  if(!wrap) return;
  wrap.innerHTML = THEME_MODES.map(m=>
    `<button type="button" class="theme-mode-btn ${m === themeMode ? 'active' : ''}" data-mode="${m}">
       <span class="theme-mode-dot ${m}"></span>${escapeHtml(t('theme.mode.' + m))}
     </button>`).join('');
  wrap.querySelectorAll('.theme-mode-btn').forEach(btn=>{
    btn.addEventListener('click', ()=> setThemeMode(btn.dataset.mode));
  });
}

function renderThemeSetting(){
  renderThemeMode();
  const wrap = document.getElementById('themeList');
  if(!wrap) return;
  // Preset palettes go in the main list; the custom palette gets its own
  // section below the divider so users notice they can build their own.
  const presets = THEMES.filter(th=> !th.custom);
  const customs = THEMES.filter(th=> th.custom);
  wrap.innerHTML = presets.map(themeCardHtml).join('');
  const customWrap = document.getElementById('themeCustomList');
  if(customWrap) customWrap.innerHTML = customs.map(themeCardHtml).join('');
  document.querySelectorAll('#themeList .theme-card, #themeCustomList .theme-card').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      if(btn.dataset.theme === currentThemeId) return;
      applyTheme(btn.dataset.theme);
      renderThemeSetting();
      renderThemeCustomEditor();
    });
  });
}

/* ---------------- Save failures ----------------
   Card images were removed, so nothing here should ever come close to the
   ~5 MB origin quota — a text-only card costs roughly 750 bytes. This stays as
   depth: if a save ever does fail on quota, "try again" is the one piece of
   advice that cannot work, and offering it would send the user in circles.
   ---------------------------------------------------------------- */
function isQuotaError(e){
  if(!e) return false;
  return e.name === 'QuotaExceededError'
      || e.name === 'NS_ERROR_DOM_QUOTA_REACHED'
      || e.code === 22 || e.code === 1014;
}
function alertSaveFailure(e){
  alert(t(isQuotaError(e) ? 'alert.saveFull' : 'alert.saveFail'));
}
function formatBytes(n){
  if(n < 1024) return n + ' B';
  if(n < 1024*1024) return Math.round(n/1024) + ' KB';
  return (n/1024/1024).toFixed(2) + ' MB';
}

/* The logo is the only base64 blob left in storage. It renders at most 250px
   wide (login) and 170px (sidebar), so a 500px-wide asset already covers 2x
   screens — that is ~30 KB as a transparent PNG, or ~3 KB as SVG. The cap is
   set well above any sensible logo and well below a phone photo. base64 plus
   UTF-16 means 256 KB on disk becomes ~683 KB of the ~5 MB origin quota. */
const LOGO_MAX_BYTES = 256 * 1024;

/* ============================================================
   INTERFACE — CSV export / import.

   Export writes one row per card. Statuses differ between rooms, so the
   sheet carries a `due_<Status>` / `time_<Status>` pair for every status
   found in the exported rooms; a card simply leaves the columns of other
   rooms' statuses blank.

   Import is all-or-nothing. A single bad row aborts the whole file rather
   than writing half a migration — a partially applied import is far harder
   to recover from than a rejected one.

   ============================================================ */
const IF_BASE_COLS = [
  'action','room_id','room_name','card_id','topic','details',
  'status','category','color_mode','custom_color',
  'text_mode','text_color',
  'notify_mode','notify_days','notify_hours'
];
const IF_REQUIRED_COLS = ['room_id','card_id','topic','status'];
const IF_ACTIONS = ['', 'update', 'delete'];

/* ---------------- CSV ---------------- */
function csvEscape(v){
  const s = (v == null) ? '' : String(v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g,'""') + '"' : s;
}
function toCsv(rows){
  return rows.map(r=> r.map(csvEscape).join(',')).join('\r\n');
}
// RFC 4180-ish: doubled quotes escape a quote, CRLF or LF ends a record.
function parseCsv(text){
  const rows = [];
  let row = [], field = '', i = 0, inQuotes = false;
  while(i < text.length){
    const c = text[i];
    if(inQuotes){
      if(c === '"'){
        if(text[i+1] === '"'){ field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += c; i++; continue;
    }
    if(c === '"'){ inQuotes = true; i++; continue; }
    if(c === ','){ row.push(field); field = ''; i++; continue; }
    if(c === '\r'){ i++; continue; }
    if(c === '\n'){ row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
    field += c; i++;
  }
  if(inQuotes) throw new Error('unbalanced-quote');
  if(field.length || row.length){ row.push(field); rows.push(row); }
  return rows;
}

/* ---------------- Export ---------------- */
// Status order follows the rooms, first appearance wins, so a single-room
// export reads exactly like that room's board.
function exportStatusUnion(list){
  const seen = [];
  list.forEach(room=> room.statuses.forEach(s=>{ if(!seen.includes(s)) seen.push(s); }));
  return seen;
}
function exportHeader(statuses){
  const cols = IF_BASE_COLS.slice();
  statuses.forEach(s=>{ cols.push('due_' + s); cols.push('time_' + s); });
  return cols;
}
function buildExportCsv(roomIds){
  const list = roomIds.map(id=> BOARDS[id]).filter(Boolean);
  const statuses = exportStatusUnion(list);
  const header = exportHeader(statuses);
  const rows = [header];

  list.forEach(room=>{
    room.cards.forEach(c=>{
      const rule = c.notify && c.notify.mode === 'custom' ? c.notify : null;
      const base = [
        '',                                   // action — blank means update/create
        room.id, room.name, c.id,
        c.topic || '', c.details || '',
        c.status || '', c.category || '',
        c.colorMode || 'category', c.customColor || '',
        c.textMode === 'custom' ? 'custom' : 'default', c.textColor || '',
        rule ? 'custom' : 'default', rule ? rule.days : '', rule ? rule.hours : ''
      ];
      statuses.forEach(s=>{
        base.push((c.dueDates && c.dueDates[s]) || '');
        base.push((c.dueTimes && c.dueTimes[s]) || '');
      });
      rows.push(base);
    });
  });
  return { csv: toCsv(rows), count: rows.length - 1 };
}
// The BOM is what makes Excel read the Thai text as UTF-8 instead of mojibake.
// It must NOT go on the JSON file: JSON.parse chokes on a leading \uFEFF.
function downloadCsv(filename, csv){
  downloadFile(filename, '\uFEFF' + csv, 'text/csv;charset=utf-8;');
}
function downloadFile(filename, text, mime){
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a);
  setTimeout(()=> URL.revokeObjectURL(url), 0);
}

/* ---------------- Validation helpers ---------------- */
function isIsoDate(s){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y,m,d] = s.split('-').map(Number);
  if(m < 1 || m > 12 || d < 1) return false;
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();   // last day of month m
  return d <= dim;                                        // rejects 2026-02-31
}
function isHhMm(s){ return /^([01]\d|2[0-3]):[0-5]\d$/.test(s); }
function isHexColor(s){ return /^#[0-9a-fA-F]{6}$/.test(s); }

/* ---------------- JSON: full backup ----------------
   CSV carries cards and nothing else — not notes, not the Status/Category
   config that gives those cards meaning. Re-importing a CSV into an empty app
   would land every card on statuses that do not exist. JSON is the format that
   can actually restore this app, so it is a replace, not a merge: merging two
   room lists means reconciling two sets of Status names, and there is no answer
   to that which is not a guess.
   ---------------------------------------------------------------- */
const JSON_SCHEMA = 1;

function buildExportJson(){
  return JSON.stringify({
    app: 'task-management',
    schema: JSON_SCHEMA,
    exportedAt: new Date().toISOString(),
    rooms: rooms.map(roomToStored),
    globalNotes,
    settings: {
      lang: currentLang,
      timezone: loadTimezone(),
      theme: currentThemeId,
      themeMode,
      customSeeds: customTheme().seeds,
      ink: inkSettings,
      notify: notifySettings,
      home: homeSettings,
      logoStyle: loadLogoStyle(),
      logo: loadLogo() || ''
    },
    modules: collectModuleBackups()
  }, null, 2);
}

// Never mutates. Mirrors validateImport(): one fatal, or a list of errors that
// each name their path in the file.
function validateImportJson(text, fileName){
  const out = { kind:'json', fatal:null, errors:[], warnings:[], data:null, summary:{ rooms:0, cards:0, notes:0 } };
  const err = (msg)=> out.errors.push({ row: '—', msg });   // the table prints e.row

  let doc;
  try{ doc = JSON.parse(String(text).replace(/^\uFEFF/, '')); }
  catch(e){ out.fatal = t('if.err.jsonParse'); return out; }

  if(!doc || typeof doc !== 'object' || Array.isArray(doc)){ out.fatal = t('if.err.jsonShape'); return out; }
  if(doc.app !== 'task-management'){ out.fatal = t('if.err.jsonApp', { t: String(doc.app || '—') }); return out; }
  if(!Number.isInteger(doc.schema) || doc.schema > JSON_SCHEMA){ out.fatal = t('if.err.jsonSchema', { t: String(doc.schema) }); return out; }
  if(!Array.isArray(doc.rooms) || doc.rooms.length === 0){ out.fatal = t('if.err.jsonNoRooms'); return out; }

  const seenRoomIds = new Set();
  let cardCount = 0, noteCount = 0, completeMissing = 0;

  doc.rooms.forEach((r, ri)=>{
    const at = (extra)=> `rooms[${ri}]${extra || ''}`;
    if(!r || typeof r !== 'object'){ err(t('if.err.jsonRoom', { at: at() })); return; }
    if(typeof r.id !== 'string' || !r.id){ err(t('if.err.jsonField', { at: at('.id') })); return; }
    if(seenRoomIds.has(r.id)){ err(t('if.err.jsonDupRoom', { at: at('.id'), t: r.id })); return; }
    seenRoomIds.add(r.id);
    if(typeof r.name !== 'string' || !r.name.trim()) err(t('if.err.jsonField', { at: at('.name') }));

    if(!Array.isArray(r.statusConfig) || !r.statusConfig.length){ err(t('if.err.jsonField', { at: at('.statusConfig') })); return; }
    const statuses = [];
    r.statusConfig.forEach((st, si)=>{
      const sat = at(`.statusConfig[${si}]`);
      if(!st || typeof st.name !== 'string' || !st.name.trim()){ err(t('if.err.jsonField', { at: sat + '.name' })); return; }
      if(!isHexColor(st.color || '')) err(t('if.err.jsonColor', { at: sat + '.color', t: String(st.color) }));
      if(statuses.includes(st.name)) err(t('if.err.jsonDup', { at: sat + '.name', t: st.name }));
      statuses.push(st.name);
    });
    if(!r.statusConfig.some(st=> st && st.isComplete)){ completeMissing++; err(t('if.err.jsonNoComplete', { at: at() })); }

    const categories = [];
    if(r.categoryConfig != null){
      if(!Array.isArray(r.categoryConfig)) err(t('if.err.jsonField', { at: at('.categoryConfig') }));
      else r.categoryConfig.forEach((c, ci)=>{
        const cat = at(`.categoryConfig[${ci}]`);
        if(!c || typeof c.name !== 'string' || !c.name.trim()){ err(t('if.err.jsonField', { at: cat + '.name' })); return; }
        if(!isHexColor(c.color || '')) err(t('if.err.jsonColor', { at: cat + '.color', t: String(c.color) }));
        categories.push(c.name);
      });
    }

    if(!Array.isArray(r.cards)){ err(t('if.err.jsonField', { at: at('.cards') })); return; }
    const seenCardIds = new Set();
    r.cards.forEach((c, ci)=>{
      const cat = at(`.cards[${ci}]`);
      if(!c || typeof c !== 'object'){ err(t('if.err.jsonField', { at: cat })); return; }
      if(typeof c.id !== 'string' || !c.id){ err(t('if.err.jsonField', { at: cat + '.id' })); return; }
      if(seenCardIds.has(c.id)) err(t('if.err.jsonDup', { at: cat + '.id', t: c.id }));
      seenCardIds.add(c.id);
      if(typeof c.topic !== 'string' || !c.topic.trim()) err(t('if.err.jsonField', { at: cat + '.topic' }));
      if(!statuses.includes(c.status)) err(t('if.err.jsonStatus', { at: cat + '.status', t: String(c.status) }));
      if(c.category && !categories.includes(c.category)) err(t('if.err.jsonCategory', { at: cat + '.category', t: String(c.category) }));
      if(c.colorMode && !['category','status','custom'].includes(c.colorMode)) err(t('if.err.jsonEnum', { at: cat + '.colorMode', t: String(c.colorMode) }));
      if(c.colorMode === 'custom' && !isHexColor(c.customColor || '')) err(t('if.err.jsonColor', { at: cat + '.customColor', t: String(c.customColor) }));
      if(c.textMode && c.textMode !== 'custom') err(t('if.err.jsonEnum', { at: cat + '.textMode', t: String(c.textMode) }));
      if(c.textMode === 'custom' && !isHexColor(c.textColor || '')) err(t('if.err.jsonColor', { at: cat + '.textColor', t: String(c.textColor) }));

      Object.keys(c.dueDates || {}).forEach(k=>{
        if(!statuses.includes(k)) err(t('if.err.jsonStatus', { at: cat + '.dueDates', t: k }));
        else if(!isIsoDate(c.dueDates[k])) err(t('if.err.jsonDate', { at: `${cat}.dueDates["${k}"]`, t: String(c.dueDates[k]) }));
      });
      Object.keys(c.dueTimes || {}).forEach(k=>{
        if(!statuses.includes(k)) err(t('if.err.jsonStatus', { at: cat + '.dueTimes', t: k }));
        else if(!isHhMm(c.dueTimes[k])) err(t('if.err.jsonTime', { at: `${cat}.dueTimes["${k}"]`, t: String(c.dueTimes[k]) }));
      });
      if(c.notify != null){
        const n = c.notify;
        if(!n || n.mode !== 'custom' || !Number.isFinite(n.days) || !Number.isFinite(n.hours)){
          err(t('if.err.jsonField', { at: cat + '.notify' }));
        }
      }
      cardCount++;
    });

    if(r.notes != null && !Array.isArray(r.notes)) err(t('if.err.jsonField', { at: at('.notes') }));
    else noteCount += (r.notes || []).length;
  });

  if(doc.globalNotes != null && !Array.isArray(doc.globalNotes)) err(t('if.err.jsonField', { at: 'globalNotes' }));
  else noteCount += (doc.globalNotes || []).length;

  if(doc.schema < JSON_SCHEMA) out.warnings.push({ msg: t('if.warn.jsonOldSchema', { t: String(doc.schema) }) });
  if(!doc.settings) out.warnings.push({ msg: t('if.warn.jsonNoSettings') });

  out.data = doc;
  out.summary = { rooms: doc.rooms.length, cards: cardCount, notes: noteCount };
  return out;
}

function applyImportJson(result, withSettings){
  const doc = result.data;
  rooms = doc.rooms.map(normalizeStoredRoom);
  globalNotes = Array.isArray(doc.globalNotes) ? doc.globalNotes : [];
  currentRoomId = null;                 // rebuildBoards() re-picks the first room
  settingRoomId = null;
  saveRooms();
  saveGlobalNotes();
  // Before any setting is touched: applyLanguage() and applyTheme() repaint the
  // surfaces, and progressHtml() reads room.colors — a field only rebuildBoards()
  // puts there. Repainting first crashes on the freshly-parsed, underived rooms.
  rebuildBoards();

  const st = doc.settings;
  if(withSettings && st){
    if(st.home && typeof st.home === 'object'){ homeSettings = st.home; saveHomeSettings(); }
    if(st.notify && Number.isFinite(st.notify.days)){ notifySettings = st.notify; saveNotifySettings(); }
    if(typeof st.timezone === 'string') saveTimezone(st.timezone);
    if(st.ink && INK_MODES.includes(st.ink.mode)){ inkSettings = st.ink; saveInkSettings(); }
    if(st.customSeeds) { customTheme().seeds = st.customSeeds; saveCustomSeeds(); }
    if(THEME_MODES.includes(st.themeMode)){ themeMode = st.themeMode; saveThemeMode(); }
    if(typeof st.logoStyle === 'string') saveLogoStyle(st.logoStyle === 'original' ? 'original' : 'white');
    if(typeof st.logo === 'string'){ st.logo ? saveLogo(st.logo) : clearLogo(); }
    if(typeof st.theme === 'string') applyTheme(st.theme);
    applyLogo();
    if(st.lang === 'th' || st.lang === 'en') applyLanguage(st.lang);
  }else{
    homeSettings = { featured:null, modes:{} };
    saveHomeSettings();
  }

  // Module data rides in doc.modules; each registered module claims its slice.
  applyModuleBackups(doc.modules);
}

/* ---------------- Import ---------------- */
// Which cells of the row disagree with the stored card. Only *filled* cells
// are compared: a blank cell is "don't care", so a hand-written delete row can
// carry just a topic while an exported row matches on everything it carries.
function rowCardMismatches(card, room, get, has, dueCols, timeCols){
  const out = [];
  const cmp = (field, fileVal, storedVal, ci)=>{
    if(!has(field) || fileVal === '') return;              // blank = wildcard
    const a = ci ? fileVal.toLowerCase() : fileVal;
    const b = ci ? String(storedVal).toLowerCase() : String(storedVal);
    if(a !== b) out.push({ field, file: fileVal, stored: storedVal === '' ? '—' : storedVal });
  };
  const rule = (card.notify && card.notify.mode === 'custom') ? card.notify : null;

  cmp('topic',        get('topic'),        card.topic || '');
  cmp('details',      get('details'),      card.details || '');
  cmp('status',       get('status'),       card.status || '');
  cmp('category',     get('category'),     card.category || '');
  cmp('color_mode',   get('color_mode'),   card.colorMode || 'category', true);
  cmp('custom_color', get('custom_color'), card.customColor || '', true);
  cmp('text_mode',    get('text_mode'),    card.textMode === 'custom' ? 'custom' : 'default', true);
  cmp('text_color',   get('text_color'),   card.textColor || '', true);
  cmp('notify_mode',  get('notify_mode'),  rule ? 'custom' : 'default', true);
  cmp('notify_days',  get('notify_days'),  rule ? String(rule.days) : '');
  cmp('notify_hours', get('notify_hours'), rule ? String(rule.hours) : '');

  dueCols.forEach(st=>  cmp('due_'  + st, get('due_'  + st), (card.dueDates || {})[st] || ''));
  timeCols.forEach(st=> cmp('time_' + st, get('time_' + st), (card.dueTimes || {})[st] || ''));
  return out;
}
function mismatchLabel(list){
  const head = list.slice(0,3).map(m=> `${m.field} (${t('if.mm.file')}: ${m.file} · ${t('if.mm.stored')}: ${m.stored})`);
  return head.join(' · ') + (list.length > 3 ? ' …' : '');
}

// Returns { fatal, errors, warnings, changes, summary } — never mutates data.
function validateImport(text, fileName){
  const out = { fatal:null, errors:[], warnings:[], changes:[], summary:{ create:0, update:0, delete:0 } };

  if(/\.xlsx?$/i.test(fileName || '') || text.slice(0,2) === 'PK'){
    out.fatal = t('if.err.xlsx'); return out;
  }
  if(text.charCodeAt(0) === 0xFEFF) text = text.slice(1);   // strip BOM Excel adds
  if(!text.trim()){ out.fatal = t('if.err.empty'); return out; }

  let rows;
  try{ rows = parseCsv(text); }
  catch(e){ out.fatal = t('if.err.quote'); return out; }

  if(rows.length < 2){ out.fatal = t('if.err.noRows'); return out; }

  const header = rows[0].map(h=> h.trim());
  const missing = IF_REQUIRED_COLS.filter(c=> !header.includes(c));
  if(missing.length){ out.fatal = t('if.err.header', { t: missing.join(', ') }); return out; }

  const idx = {};
  header.forEach((h,i)=>{ if(!(h in idx)) idx[h] = i; });
  const dueCols  = header.filter(h=> h.startsWith('due_')).map(h=> h.slice(4));
  const timeCols = header.filter(h=> h.startsWith('time_')).map(h=> h.slice(5));
  const hasDueCols = dueCols.length > 0;

  const unknown = header.filter(h=> h && !IF_BASE_COLS.includes(h) && !h.startsWith('due_') && !h.startsWith('time_'));
  if(unknown.length) out.warnings.push(t('if.warn.unknownCols', { t: unknown.join(', ') }));

  // Every row that touches an existing card claims it. Two rows claiming the
  // same card (update+delete, or two topic-matched deletes) is a conflict, not
  // something to resolve by file order.
  const targeted = new Map();
  const has = c => c in idx;
  const get = (row, c) => has(c) ? String(row[idx[c]] ?? '').trim() : '';

  for(let r = 1; r < rows.length; r++){
    const row = rows[r];
    const sheetRow = r + 1;                       // what Excel shows in the gutter
    const err = m => out.errors.push({ row: sheetRow, msg: m });

    if(row.length === 1 && row[0].trim() === '') continue;   // blank line
    if(row.length !== header.length){
      err(t('if.err.cols', { n: row.length, m: header.length }));
      continue;
    }

    const action = get(row,'action').toLowerCase();
    if(!IF_ACTIONS.includes(action)){ err(t('if.err.action', { t: get(row,'action') })); continue; }

    const roomId = get(row,'room_id');
    const room = BOARDS[roomId];
    if(!room){ err(t('if.err.room', { t: roomId || '—' })); continue; }
    const roomName = get(row,'room_name');
    if(roomName && roomName !== room.name) out.warnings.push(t('if.warn.roomName', { r: sheetRow, a: roomName, b: room.name }));

    const cardId = get(row,'card_id');
    let existing = null;
    if(cardId){
      existing = room.cards.find(c=> c.id === cardId) || null;
      if(!existing){
        const elsewhere = rooms.find(x=> x.cards.some(c=> c.id === cardId));
        if(elsewhere){ err(t('if.err.cardOtherRoom', { t: cardId, r: elsewhere.name })); continue; }
        if(action === 'delete'){ err(t('if.err.delNoMatch', { t: cardId })); continue; }
        err(t('if.err.cardNotFound', { t: cardId })); continue;
      }
    }

    // Both branches below resolve to a card; claiming it twice is an error.
    const claim = (id, label)=>{
      const prev = targeted.get(id);
      if(prev){ err(t('if.err.dupTarget', { t: label, a: prev.row, b: sheetRow })); return false; }
      targeted.set(id, { row: sheetRow, action });
      return true;
    };
    const rowGet = c => get(row, c);

    /* ----- delete ----- */
    if(action === 'delete'){
      const topic = get(row,'topic');
      if(existing){
        // The row names a card. Every cell it filled in must agree with what is
        // stored, otherwise this is the wrong file or a hand-typed id.
        const mm = rowCardMismatches(existing, room, rowGet, has, dueCols, timeCols);
        if(mm.length){ err(t('if.err.delFieldMismatch', { t: mismatchLabel(mm) })); continue; }
      }else{
        if(!cardId && topic === ''){ err(t('if.err.delNeedKey')); continue; }
        // No id: the row's own data is the key. Matching on every filled cell
        // lets two cards that share a topic still be told apart.
        const hits = room.cards.filter(c=> rowCardMismatches(c, room, rowGet, has, dueCols, timeCols).length === 0);
        if(hits.length === 0){ err(t('if.err.delNoMatch', { t: topic || cardId })); continue; }
        if(hits.length > 1){ err(t('if.err.delAmbiguous', { t: topic, n: hits.length })); continue; }
        existing = hits[0];
      }
      if(!claim(existing.id, existing.topic)) continue;
      out.changes.push({ row: sheetRow, action:'delete', roomId: room.id, cardId: existing.id });
      out.summary.delete++;
      continue;
    }
    if(existing && !claim(existing.id, existing.topic)) continue;

    /* ----- create / update ----- */
    const isCreate = !existing;
    const patch = {};

    const topic = get(row,'topic');
    if(isCreate || has('topic')){
      if(!topic){ err(t('if.err.topic')); continue; }
      patch.topic = topic;
    }
    if(has('details')) patch.details = get(row,'details');

    const status = get(row,'status');
    if(isCreate || (has('status') && status !== '')){
      if(!room.statuses.includes(status)){ err(t('if.err.status', { t: status || '—', r: room.name })); continue; }
      patch.status = status;
    }
    const category = get(row,'category');
    if(has('category') && category !== ''){
      if(!room.categoryOptions.includes(category)){ err(t('if.err.category', { t: category, r: room.name })); continue; }
      patch.category = category;
    }else if(isCreate){
      patch.category = room.categoryOptions[0];
    }

    if(has('color_mode')){
      const cm = get(row,'color_mode').toLowerCase();
      if(cm !== ''){
        if(!['category','status','custom'].includes(cm)){ err(t('if.err.colorMode', { t: cm })); continue; }
        patch.colorMode = cm;
        if(cm === 'custom'){
          const cc = get(row,'custom_color');
          if(!isHexColor(cc)){ err(t('if.err.customColor', { t: cc || '—' })); continue; }
          patch.customColor = cc.toUpperCase();
        }
      }
    }

    if(has('text_mode')){
      const tm = get(row,'text_mode').toLowerCase();
      if(tm !== '' && !['default','custom'].includes(tm)){ err(t('if.err.textMode', { t: tm })); continue; }
      if(tm === 'custom'){
        const tc = get(row,'text_color');
        if(!isHexColor(tc)){ err(t('if.err.textColor', { t: tc || '—' })); continue; }
        patch.textMode = 'custom';
        patch.textColor = tc.toUpperCase();
      }else if(tm === 'default'){
        patch.textMode = null;   // drop the override
      }
    }

    if(has('notify_mode')){
      const nm = get(row,'notify_mode').toLowerCase();
      if(nm !== '' && !['default','custom'].includes(nm)){ err(t('if.err.notifyMode', { t: nm })); continue; }
      if(nm === 'custom'){
        const nd = Number(get(row,'notify_days')), nh = Number(get(row,'notify_hours'));
        if(!NOTIFY_VALUES.includes(nd) || !NOTIFY_VALUES.includes(nh)){
          err(t('if.err.notifyValue', { t: get(row,'notify_days') + '/' + get(row,'notify_hours') })); continue;
        }
        patch.notify = { mode:'custom', days:nd, hours:nh };
      }else if(nm === 'default'){
        patch.notify = null;   // drop the override
      }
    }

    /* ----- dates ----- */
    // Only touch dates if the sheet actually carries date columns; a trimmed
    // export must not silently wipe every deadline.
    if(hasDueCols){
      const dueDates = {}, dueTimes = {};
      let rowFailed = false;

      for(const s of dueCols){
        const v = get(row, 'due_' + s);
        if(v === '') continue;
        if(!room.statuses.includes(s)){ err(t('if.err.dueForeignStatus', { t: s, r: room.name })); rowFailed = true; break; }
        if(!isIsoDate(v)){ err(t('if.err.date', { c: 'due_' + s, t: v })); rowFailed = true; break; }
        dueDates[s] = v;
      }
      if(rowFailed) continue;

      for(const s of timeCols){
        const v = get(row, 'time_' + s);
        if(v === '') continue;
        if(!isHhMm(v)){ err(t('if.err.time', { c: 'time_' + s, t: v })); rowFailed = true; break; }
        if(!dueDates[s]){ err(t('if.err.timeNoDate', { t: s })); rowFailed = true; break; }
        dueTimes[s] = v;
      }
      if(rowFailed) continue;

      if(!dueDates[room.completeStatus]){
        err(t('if.err.completeDue', { t: room.completeStatus })); continue;
      }
      patch.dueDates = dueDates;
      patch.dueTimes = dueTimes;
    }else if(isCreate){
      err(t('if.err.noDueCols', { t: room.completeStatus })); continue;
    }

    out.changes.push({ row: sheetRow, action: isCreate ? 'create' : 'update', roomId: room.id, cardId: cardId || null, patch });
    if(isCreate) out.summary.create++; else out.summary.update++;
  }

  return out;
}

// Only ever called when validateImport() came back clean.
function applyImport(result){
  result.changes.forEach(ch=>{
    const room = BOARDS[ch.roomId];
    if(!room) return;
    if(ch.action === 'delete'){
      room.cards = room.cards.filter(c=> c.id !== ch.cardId);
      return;
    }
    if(ch.action === 'create'){
      const card = { id: cardUid(), details:'', dueDates:{}, dueTimes:{}, colorMode:'category', ...ch.patch };
      if(card.notify === null) delete card.notify;
      if(card.textMode === null){ delete card.textMode; delete card.textColor; }
      room.cards.push(card);
      return;
    }
    const card = room.cards.find(c=> c.id === ch.cardId);
    if(!card) return;
    Object.keys(ch.patch).forEach(k=>{
      if(k === 'notify' && ch.patch[k] === null) delete card.notify;
      else if(k === 'textMode' && ch.patch[k] === null){ delete card.textMode; delete card.textColor; }
      else card[k] = ch.patch[k];
    });
  });
  saveRooms();
  rooms = loadRooms();
  rebuildBoards();
}


/* ---------------- Storage bar ----------------
   Reads through Store.usage(), the async face — so this is the first real
   consumer proving the adapter works. When the backend becomes Firebase, the
   bar reflows to whatever unit/limit usage() returns without changes here. */
async function renderStorageBar(){
  const wrap = document.getElementById('storageBar');
  if(!wrap) return;
  let u;
  try{ u = await Store.usage(); }
  catch(e){ logAppError('อ่านพื้นที่จัดเก็บไม่สำเร็จ', e); wrap.innerHTML = ''; return; }

  const tight = u.pct >= 80;
  const fmt = (n)=>{
    if(u.unit !== 'bytes') return n + ' ' + u.unit;
    if(n < 1024) return n + ' B';
    if(n < 1024*1024) return Math.round(n/1024) + ' KB';
    return (n/1024/1024).toFixed(2) + ' MB';
  };
  const line = (u.scope === 'perDoc')
    ? t('storage.usedDoc', { k: u.biggest, a: fmt(u.used), b: fmt(u.limit), p: u.pct.toFixed(0), total: fmt(u.total) })
    : t('storage.used', { a: fmt(u.used), b: fmt(u.limit), p: u.pct.toFixed(0) });
  wrap.innerHTML = `
    <div class="storage-track"><span class="storage-used ${tight ? 'tight' : ''}" style="width:${u.pct.toFixed(1)}%"></span></div>
    <p class="setting-desc storage-line ${tight ? 'tight' : ''}">${escapeHtml(line)}</p>`;
}

/* ---------------- Ink setting UI ---------------- */
function renderInkSetting(){
  const wrap = document.getElementById('inkModeToggle');
  if(!wrap) return;
  wrap.innerHTML = INK_MODES.map(m=>
    `<button type="button" class="ink-mode-btn ${m === inkSettings.mode ? 'active' : ''}" data-ink="${m}">${escapeHtml(t('ink.mode.' + m))}</button>`
  ).join('');
  wrap.querySelectorAll('.ink-mode-btn').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      if(btn.dataset.ink === inkSettings.mode) return;
      inkSettings.mode = btn.dataset.ink;
      saveInkSettings();
      renderInkSetting();
      refreshAllSurfaces();     // ink is baked into inline styles at paint time
    });
  });

  const picker = document.getElementById('inkCustomWrap');
  if(picker) picker.style.display = (inkSettings.mode === 'custom') ? 'flex' : 'none';
  const input = document.getElementById('inkCustomColor');
  if(input) input.value = inkSettings.color;

  renderInkPreview();
}

function renderInkPreview(){
  const box = document.getElementById('inkPreview');
  if(!box) return;
  const audit = inkAudit();
  if(!audit.length){ box.innerHTML = ''; return; }

  const swatches = audit.slice(0, 12).map(a=>
    `<span class="pill" style="background:${a.color}; color:${a.ink}">${escapeHtml(a.name)}</span>`
  ).join('');

  const weak = audit.filter(a=> a.ratio < 4.5);
  const warn = weak.length
    ? `<p class="ink-warn">${escapeHtml(t('ink.warn', { n: weak.length }))}<br>` +
      weak.slice(0, 6).map(a=> `${escapeHtml(a.name)} ${a.color} — ${a.ratio.toFixed(2)}:1`).join(' · ') +
      (weak.length > 6 ? ' …' : '') + '</p>'
    : `<p class="ink-ok">${escapeHtml(t('ink.ok'))}</p>`;

  box.innerHTML = `<div class="ink-swatches">${swatches}</div>${warn}`;
}

/* ---------------- Interface page ---------------- */
let importResult = null;   // held between "validate" and "apply"

function refreshAllSurfaces(){
  renderSidebar();
  if(!currentView) return;
  if(currentView.type === 'home')        renderHomePage();
  else if(currentView.type === 'maincal') renderMainCalendar();
  else if(currentView.type === 'notify')  renderNotificationPage();
  else if(currentView.type === 'room'){
    const r = getCurrentRoom();
    if(r) refreshBoard(r);
  }
  runNotificationScan({ announceDays:false });
}

function doExportJson(){
  const safe = 'backup';
  downloadFile(`task-management-${safe}-${localIso()}.json`, buildExportJson(), 'application/json;charset=utf-8;');
  const note = document.getElementById('exportNote');
  if(note) note.textContent = t('if.export.jsonDone', { r: rooms.length });
}

function renderExportRooms(){
  const sel = document.getElementById('exportRoom');
  if(!sel) return;
  const wanted = sel.value;
  sel.innerHTML = `<option value="__all__">${escapeHtml(t('if.export.all'))}</option>` +
    rooms.map(r=>`<option value="${r.id}">${escapeHtml(roomLabel(r))}</option>`).join('');
  sel.value = (wanted && (wanted === '__all__' || BOARDS[wanted])) ? wanted : '__all__';
}

function doExport(){
  const sel = document.getElementById('exportRoom');
  const which = sel ? sel.value : '__all__';
  const ids = (which === '__all__') ? rooms.map(r=> r.id) : [which];
  if(!ids.length){ alert(t('if.err.nothingToExport')); return; }

  const { csv, count } = buildExportCsv(ids);
  const label = (which === '__all__') ? 'all' : (BOARDS[which] ? BOARDS[which].name : which);
  const safe = String(label).replace(/[^\w\u0E00-\u0E7F-]+/g,'-').slice(0,40) || 'room';
  downloadCsv(`task-management-${safe}-${localIso()}.csv`, csv);

  const note = document.getElementById('exportNote');
  if(note) note.textContent = t('if.export.done', { n: count });
}

function summaryChip(kind, n){
  return `<span class="if-chip if-chip-${kind}">${escapeHtml(t('if.chip.' + kind))} <b>${n}</b></span>`;
}

function doImportJsonApply(){
  const r = importResult, s = r.summary;
  const oldCards = rooms.reduce((n,x)=> n + x.cards.length, 0);
  if(!confirm(t('if.json.confirm', { or: rooms.length, oc: oldCards, nr: s.rooms, nc: s.cards }))) return;

  const withSettings = !!(document.getElementById('importSettings') || {}).checked;
  const snap = snapshotData();
  applyImportJson(r, withSettings);

  importResult = null;
  const input = document.getElementById('importFile');
  if(input) input.value = '';
  const wrap = document.getElementById('importSettingsWrap');
  if(wrap) wrap.style.display = 'none';
  renderImportReport();
  const note = document.getElementById('importNote');
  if(note) note.textContent = t('if.json.applied', { r: s.rooms, c: s.cards });

  navigateTo({ type:'home' });   // the room we were standing in may be gone
  renderExportRooms();
  offerUndo(t('undo.json', { r: s.rooms, c: s.cards }), snap);
}

function renderImportReport(){
  const wrap = document.getElementById('importReport');
  const applyBtn = document.getElementById('importApply');
  if(!wrap) return;

  if(!importResult){ wrap.innerHTML = ''; if(applyBtn) applyBtn.disabled = true; return; }
  const r = importResult;

  if(r.fatal){
    wrap.innerHTML = `<div class="if-fatal">${escapeHtml(r.fatal)}</div>`;
    if(applyBtn) applyBtn.disabled = true;
    return;
  }

  const s = r.summary;
  const isJson = (r.kind === 'json');
  const settingsWrap = document.getElementById('importSettingsWrap');
  if(settingsWrap) settingsWrap.style.display = isJson && !r.errors.length ? 'flex' : 'none';

  let html = isJson
    ? `<div class="if-summary">
         ${summaryChip('rooms', s.rooms)}${summaryChip('cards', s.cards)}${summaryChip('notes', s.notes)}
         ${summaryChip('error', r.errors.length)}
       </div>
       ${r.errors.length ? '' : `<div class="if-replace">${escapeHtml(t('if.json.replace', { r: rooms.length, c: rooms.reduce((n,x)=>n+x.cards.length,0) }))}</div>`}`
    : `<div class="if-summary">
         ${summaryChip('create', s.create)}${summaryChip('update', s.update)}${summaryChip('delete', s.delete)}
         ${summaryChip('error', r.errors.length)}
       </div>`;

  if(r.errors.length){
    html += `<div class="if-block">
      <div class="if-block-head">${escapeHtml(t('if.report.errors'))}</div>
      <table class="if-table"><thead><tr>
        <th>${escapeHtml(t('if.report.row'))}</th><th>${escapeHtml(t('if.report.problem'))}</th>
      </tr></thead><tbody>
      ${r.errors.slice(0,50).map(e=>`<tr><td class="if-row-no">${e.row}</td><td>${escapeHtml(e.msg)}</td></tr>`).join('')}
      </tbody></table>
      ${r.errors.length > 50 ? '<div class="if-more">' + escapeHtml(t('if.report.more',{n:r.errors.length-50})) + '</div>' : ''}
      <div class="if-abort">${escapeHtml(t('if.report.abort'))}</div>
    </div>`;
  }

  if(r.warnings.length){
    html += `<div class="if-block">
      <div class="if-block-head">${escapeHtml(t('if.report.warnings'))}</div>
      <ul class="if-warn-list">${r.warnings.slice(0,20).map(w=>`<li>${escapeHtml(w)}</li>`).join('')}</ul>
    </div>`;
  }

  if(!r.errors.length && r.changes.length === 0){
    html += `<div class="if-fatal">${escapeHtml(t('if.err.noChanges'))}</div>`;
  }

  wrap.innerHTML = html;
  if(applyBtn) applyBtn.disabled = !!r.errors.length || r.changes.length === 0;
}

function handleImportFile(file){
  const applyBtn = document.getElementById('importApply');
  if(applyBtn) applyBtn.disabled = true;
  importResult = null;

  const nameEl = document.getElementById('importFileName');
  if(nameEl) nameEl.textContent = file ? file.name : t('if.noFile');
  if(!file){ renderImportReport(); return; }
  if(!/\.(csv|txt|xlsx?|json)$/i.test(file.name)){
    importResult = { fatal: t('if.err.fileType', { t: file.name }), errors:[], warnings:[], changes:[], summary:{create:0,update:0,delete:0} };
    renderImportReport(); return;
  }
  const isJson = /\.json$/i.test(file.name);

  const reader = new FileReader();
  reader.onerror = ()=>{
    importResult = { fatal: t('if.err.read'), errors:[], warnings:[], changes:[], summary:{create:0,update:0,delete:0} };
    renderImportReport();
  };
  reader.onload = ()=>{
    try{
      importResult = isJson
        ? validateImportJson(String(reader.result || ''), file.name)
        : validateImport(String(reader.result || ''), file.name);
    }catch(e){
      logAppError('ตรวจไฟล์นำเข้าไม่สำเร็จ', e);
      importResult = { fatal: t('if.err.parse'), errors:[], warnings:[], changes:[], summary:{create:0,update:0,delete:0} };
    }
    renderImportReport();
  };
  reader.readAsText(file, 'UTF-8');
}

function doImportApply(){
  if(!importResult || importResult.fatal || importResult.errors.length) return;

  if(importResult.kind === 'json'){ doImportJsonApply(); return; }
  if(!importResult.changes.length) return;
  const s = importResult.summary;
  if(!confirm(t('if.confirm', { c:s.create, u:s.update, d:s.delete }))) return;

  const snap = snapshotData();
  applyImport(importResult);
  const done = t('if.applied', { c:s.create, u:s.update, d:s.delete });

  importResult = null;
  const input = document.getElementById('importFile');
  if(input) input.value = '';
  renderImportReport();
  const note = document.getElementById('importNote');
  if(note) note.textContent = done;

  refreshAllSurfaces();
  renderExportRooms();
  if(document.getElementById('storageBar')) renderStorageBar();
  offerUndo(t('undo.import', { c:s.create, u:s.update, d:s.delete }), snap);
}

// Each module may expose a dataTools box for the Interface page: its own
// Export/Import controls (CSV + JSON of its data). Base App never names any
// module here — it just walks whatever registered. No module = no box.
function renderModuleDataTools(){
  const host = document.getElementById('moduleDataTools');
  if(!host) return;
  host.innerHTML = '';
  MODULES.forEach(m=>{
    if(!m.dataTools || typeof m.dataTools.render !== 'function') return;
    const section = document.createElement('div');
    section.className = 'panel settings-panel module-data-box';
    try{
      section.innerHTML = m.dataTools.render();   // module returns its box HTML
      host.appendChild(section);
      if(typeof m.dataTools.bind === 'function') m.dataTools.bind(section);
    }catch(e){ logAppError('module dataTools ล้มเหลว: ' + m.id, e); }
  });
}

function renderInterfacePage(){
  renderModuleDataTools();
  renderExportRooms();
  const en = document.getElementById('exportNote');
  if(en) en.textContent = '';
  const inn = document.getElementById('importNote');
  if(inn && !importResult) inn.textContent = '';
  const cols = document.getElementById('ifColumnHint');
  if(cols) cols.textContent = t('if.columns', { t: IF_REQUIRED_COLS.join(', ') });
  renderImportReport();
}

/* ---------------- Time zone setting ---------------- */
// A curated fallback for engines without Intl.supportedValuesOf (ES2022).
const TZ_FALLBACK = [
  'Asia/Bangkok','Asia/Jakarta','Asia/Singapore','Asia/Kuala_Lumpur','Asia/Ho_Chi_Minh',
  'Asia/Manila','Asia/Hong_Kong','Asia/Shanghai','Asia/Taipei','Asia/Tokyo','Asia/Seoul',
  'Asia/Kolkata','Asia/Dubai','Europe/London','Europe/Paris','Europe/Berlin','Europe/Moscow',
  'America/New_York','America/Chicago','America/Denver','America/Los_Angeles','America/Sao_Paulo',
  'Australia/Sydney','Pacific/Auckland','UTC'
];
function timezoneList(){
  let list;
  try{
    list = (typeof Intl.supportedValuesOf === 'function') ? Intl.supportedValuesOf('timeZone') : null;
  }catch(e){ list = null; }
  if(!list || !list.length) list = TZ_FALLBACK.slice();
  // Whatever is currently selected must always be selectable.
  if(!list.includes(appTimezone)) list = [appTimezone, ...list];
  return list;
}

function renderTimezoneSetting(){
  const sel = document.getElementById('settingTimezone');
  if(!sel) return;
  if(sel.options.length === 0 || sel.dataset.built !== '1'){
    sel.innerHTML = timezoneList().map(tz=>`<option value="${escapeHtml(tz)}">${escapeHtml(tz)}</option>`).join('');
    sel.dataset.built = '1';
  }
  sel.value = appTimezone;
  const now = document.getElementById('settingTimezoneNow');
  if(now) now.textContent = t('setting.timezone.now', { t: currentZoneTimeLabel() });
}

// Changing the zone moves "today" and every deadline instant, so every
// time-derived surface has to be recomputed — not just the setting page.
function applyTimezone(tz){
  if(!isValidTimezone(tz)) return;
  appTimezone = tz;
  saveTimezone(tz);
  renderTimezoneSetting();

  const room = getCurrentRoom();
  if(room) refreshIfVisible(room);
  if(currentView && currentView.type === 'home') renderHomePage();
  if(currentView && currentView.type === 'maincal') renderMainCalendar();
  if(currentView && currentView.type === 'notify') renderNotificationPage();
  renderSidebar();                       // the Notification badge is deadline-driven
  runNotificationScan({ announceDays:false });
}

/* ---------------- Notification setting ---------------- */
function renderNotifySetting(){
  document.querySelectorAll('.notify-days-btn').forEach(b=>{
    b.classList.toggle('active', parseInt(b.dataset.notifydays,10) === notifySettings.days);
  });
  document.querySelectorAll('.notify-hours-btn').forEach(b=>{
    b.classList.toggle('active', parseInt(b.dataset.notifyhours,10) === notifySettings.hours);
  });
  const hint = document.getElementById('notifySettingHint');
  if(hint) hint.textContent = t('notify.setting.hint', { d:notifySettings.days, h:notifySettings.hours });
}
function applyNotifySetting(patch){
  notifySettings = { ...notifySettings, ...patch };
  saveNotifySettings();
  renderNotifySetting();
  renderSidebar();                                        // badge count shifts with the window
  if(currentView && currentView.type === 'notify') renderNotificationPage();
  // Widening a window can pull tasks in right away; don't make the user wait
  // for the next tick. The day ring stays silent — it only speaks at launch.
  runNotificationScan({ announceDays:false });
}

/* ---------------- Room picker (Setting) ---------------- */
function renderSettingRoomPicker(){
  const sel = document.getElementById('settingRoomSelect');
  if(!sel) return;
  const room = getSettingRoom();
  sel.innerHTML = rooms.map(r=>`<option value="${r.id}">${escapeHtml(roomLabel(r))}</option>`).join('');
  if(room) sel.value = room.id;
}

/* ---------------- Status ---------------- */
function addStatus(){
  const room = getSettingRoom(); if(!room) return;
  const idx = getCompleteIndex(room);
  room.statusConfig.splice(idx, 0, { name: uniqueName(room.statusConfig, t('status.newName')), color:'#5E958E', isComplete:false });
  saveRooms(); applyRoomDerived(room);
  refreshIfVisible(room); renderStatusEditor();
}
function recolorStatus(index, color){
  const room = getSettingRoom(); if(!room || !room.statusConfig[index]) return;
  room.statusConfig[index].color = color;
  saveRooms(); applyRoomDerived(room); refreshIfVisible(room);
}
function renameStatus(index, rawName){
  const room = getSettingRoom(); if(!room) return;
  const s = room.statusConfig[index]; if(!s) return;
  const newName = String(rawName).trim();
  const oldName = s.name;
  if(!newName){ renderStatusEditor(); return; }
  if(newName === oldName) return;
  if(room.statusConfig.some((x,i)=> i!==index && x.name === newName)){ alert(t('alert.dupStatus')); renderStatusEditor(); return; }
  room.cards.forEach(c=>{
    if(c.status === oldName) c.status = newName;
    if(c.dueDates && c.dueDates[oldName] !== undefined){ c.dueDates[newName] = c.dueDates[oldName]; delete c.dueDates[oldName]; }
    if(c.dueTimes && c.dueTimes[oldName] !== undefined){ c.dueTimes[newName] = c.dueTimes[oldName]; delete c.dueTimes[oldName]; }
  });
  s.name = newName;
  saveRooms(); applyRoomDerived(room); refreshIfVisible(room); renderStatusEditor();
}
function deleteStatus(index){
  const room = getSettingRoom(); if(!room) return;
  const s = room.statusConfig[index]; if(!s) return;
  if(s.isComplete){ alert(t('alert.cantDeleteComplete')); return; }
  const used = room.cards.filter(c=>c.status === s.name).length;
  const msg = used > 0 ? t('confirm.deleteStatusUsed',{n:used,s:s.name}) : t('confirm.deleteStatus',{s:s.name});
  if(!confirm(msg)) return;
  const removedName = s.name;
  room.statusConfig.splice(index, 1);
  applyRoomDerived(room);
  room.cards.forEach(c=>{
    if(!room.statuses.includes(c.status)) c.status = room.statuses[0];
    if(c.dueDates && c.dueDates[removedName] !== undefined) delete c.dueDates[removedName];
    if(c.dueTimes && c.dueTimes[removedName] !== undefined) delete c.dueTimes[removedName];
  });
  saveRooms(); refreshIfVisible(room); renderStatusEditor();
}
let dragFromIndex = null;
function reorderStatus(from, to){
  const room = getSettingRoom(); if(!room) return;
  const cfg = room.statusConfig;
  if(from === null || to === null || from === to) return;
  if(from < 0 || to < 0 || from >= cfg.length || to >= cfg.length) return;
  const [moved] = cfg.splice(from, 1);
  cfg.splice(to, 0, moved);
  saveRooms(); applyRoomDerived(room); refreshIfVisible(room); renderStatusEditor();
}

function renderStatusEditor(){
  const room = getSettingRoom();
  const list = document.getElementById('statusEditorList');
  if(!list || !room) return;
  const statusConfig = room.statusConfig;
  list.innerHTML = statusConfig.map((s,i)=>`
    <div class="status-editor-row" data-index="${i}" draggable="false">
      <span class="status-drag-handle" title="${t('status.dragHandle')}">⠿</span>
      <input type="color" class="status-color-input" value="${s.color}" title="${t('status.color')}">
      <input type="text" class="status-name-input" value="${escapeHtml(s.name)}" maxlength="40">
      ${s.isComplete
        ? '<span class="status-locked" title="'+escapeHtml(t('status.locked.title'))+'">🔒</span>'
        : '<button class="btn-icon status-del-btn" title="'+t('status.delete')+'">🗑️</button>'}
    </div>
  `).join('');

  list.querySelectorAll('.status-color-input').forEach(inp=>{
    inp.addEventListener('input', (e)=>{
      const i = parseInt(e.target.closest('.status-editor-row').dataset.index, 10);
      recolorStatus(i, e.target.value);
    });
  });
  list.querySelectorAll('.status-name-input').forEach(inp=>{
    inp.addEventListener('change', (e)=>{
      const i = parseInt(e.target.closest('.status-editor-row').dataset.index, 10);
      renameStatus(i, e.target.value);
    });
  });
  list.querySelectorAll('.status-del-btn').forEach(btn=>{
    btn.addEventListener('click', (e)=>{
      const i = parseInt(e.target.closest('.status-editor-row').dataset.index, 10);
      deleteStatus(i);
    });
  });

  list.querySelectorAll('.status-editor-row').forEach(row=>{
    const handle = row.querySelector('.status-drag-handle');
    handle.addEventListener('mousedown', ()=>{ row.draggable = true; });
    handle.addEventListener('touchstart', ()=>{ row.draggable = true; }, { passive:true });
    row.addEventListener('dragstart', (e)=>{
      dragFromIndex = parseInt(row.dataset.index, 10);
      row.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(dragFromIndex));
    });
    row.addEventListener('dragend', ()=>{
      row.draggable = false;
      row.classList.remove('dragging');
      list.querySelectorAll('.status-editor-row').forEach(r=> r.classList.remove('drag-over'));
    });
    row.addEventListener('dragover', (e)=>{
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      row.classList.add('drag-over');
    });
    row.addEventListener('dragleave', ()=> row.classList.remove('drag-over'));
    row.addEventListener('drop', (e)=>{
      e.preventDefault();
      row.classList.remove('drag-over');
      const to = parseInt(row.dataset.index, 10);
      reorderStatus(dragFromIndex, to);
      dragFromIndex = null;
    });
  });
}

/* ---------------- Category ---------------- */
function addCategory(){
  const room = getSettingRoom(); if(!room) return;
  room.categoryConfig.push({ name: uniqueName(room.categoryConfig, t('category.newName')), color:'#8A7A6E' });
  saveRooms(); applyRoomDerived(room);
  refreshIfVisible(room); renderCategoryEditor();
}
function recolorCategory(index, color){
  const room = getSettingRoom(); if(!room || !room.categoryConfig[index]) return;
  room.categoryConfig[index].color = color;
  saveRooms(); applyRoomDerived(room); refreshIfVisible(room);
}
function renameCategory(index, rawName){
  const room = getSettingRoom(); if(!room) return;
  const c = room.categoryConfig[index]; if(!c) return;
  const newName = String(rawName).trim();
  const oldName = c.name;
  if(!newName){ renderCategoryEditor(); return; }
  if(newName === oldName) return;
  if(room.categoryConfig.some((x,i)=> i!==index && x.name === newName)){ alert(t('alert.dupCategory')); renderCategoryEditor(); return; }
  // Propagate the rename to every card that used it.
  room.cards.forEach(card=>{ if(card.category === oldName) card.category = newName; });
  c.name = newName;
  saveRooms(); applyRoomDerived(room); refreshIfVisible(room); renderCategoryEditor();
}
function deleteCategory(index){
  const room = getSettingRoom(); if(!room) return;
  const c = room.categoryConfig[index]; if(!c) return;
  // Every card carries a category, so one must always survive.
  if(room.categoryConfig.length <= 1){ alert(t('alert.cantDeleteLastCategory')); return; }
  const used = room.cards.filter(x=>x.category === c.name).length;
  const msg = used > 0 ? t('confirm.deleteCategoryUsed',{n:used,s:c.name}) : t('confirm.deleteCategory',{s:c.name});
  if(!confirm(msg)) return;
  room.categoryConfig.splice(index, 1);
  applyRoomDerived(room);
  // Rehome orphaned cards onto the first remaining category.
  room.cards.forEach(card=>{
    if(!room.categoryOptions.includes(card.category)) card.category = room.categoryOptions[0];
  });
  saveRooms(); refreshIfVisible(room); renderCategoryEditor();
}
let catDragFromIndex = null;
function reorderCategory(from, to){
  const room = getSettingRoom(); if(!room) return;
  const cfg = room.categoryConfig;
  if(from === null || to === null || from === to) return;
  if(from < 0 || to < 0 || from >= cfg.length || to >= cfg.length) return;
  const [moved] = cfg.splice(from, 1);
  cfg.splice(to, 0, moved);
  saveRooms(); applyRoomDerived(room); refreshIfVisible(room); renderCategoryEditor();
}

function renderCategoryEditor(){
  const room = getSettingRoom();
  const list = document.getElementById('categoryEditorList');
  if(!list || !room) return;
  const canDelete = room.categoryConfig.length > 1;

  list.innerHTML = room.categoryConfig.map((c,i)=>`
    <div class="category-editor-row" data-index="${i}" draggable="false">
      <span class="status-drag-handle" title="${t('status.dragHandle')}">⠿</span>
      <input type="color" class="status-color-input category-color-input" value="${c.color}" title="${t('status.color')}">
      <input type="text" class="status-name-input category-name-input" value="${escapeHtml(c.name)}" maxlength="40">
      ${canDelete
        ? '<button class="btn-icon category-del-btn" title="'+escapeHtml(t('category.delete'))+'">🗑️</button>'
        : '<span class="status-locked" title="'+escapeHtml(t('alert.cantDeleteLastCategory'))+'">🔒</span>'}
    </div>
  `).join('');

  list.querySelectorAll('.category-color-input').forEach(inp=>{
    inp.addEventListener('input', (e)=>{
      const i = parseInt(e.target.closest('.category-editor-row').dataset.index, 10);
      recolorCategory(i, e.target.value);
    });
  });
  list.querySelectorAll('.category-name-input').forEach(inp=>{
    inp.addEventListener('change', (e)=>{
      const i = parseInt(e.target.closest('.category-editor-row').dataset.index, 10);
      renameCategory(i, e.target.value);
    });
  });
  list.querySelectorAll('.category-del-btn').forEach(btn=>{
    btn.addEventListener('click', (e)=>{
      const i = parseInt(e.target.closest('.category-editor-row').dataset.index, 10);
      deleteCategory(i);
    });
  });

  list.querySelectorAll('.category-editor-row').forEach(row=>{
    const handle = row.querySelector('.status-drag-handle');
    handle.addEventListener('mousedown', ()=>{ row.draggable = true; });
    handle.addEventListener('touchstart', ()=>{ row.draggable = true; }, { passive:true });
    row.addEventListener('dragstart', (e)=>{
      catDragFromIndex = parseInt(row.dataset.index, 10);
      row.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(catDragFromIndex));
    });
    row.addEventListener('dragend', ()=>{
      row.draggable = false;
      row.classList.remove('dragging');
      list.querySelectorAll('.category-editor-row').forEach(r=> r.classList.remove('drag-over'));
    });
    row.addEventListener('dragover', (e)=>{
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      row.classList.add('drag-over');
    });
    row.addEventListener('dragleave', ()=> row.classList.remove('drag-over'));
    row.addEventListener('drop', (e)=>{
      e.preventDefault();
      row.classList.remove('drag-over');
      const to = parseInt(row.dataset.index, 10);
      reorderCategory(catDragFromIndex, to);
      catDragFromIndex = null;
    });
  });
}

function getDueDateEligibleStatuses(board){
  return board.statuses.filter(s => !board.excludeDueDateStatuses.includes(s));
}
function getActiveDueDate(card, board){
  return (card.dueDates && card.dueDates[card.status]) || '';
}
// Times are optional metadata stored per status, parallel to dueDates.
// They never affect overdue logic (which is day-based) — only ordering + display.
function getActiveDueTime(card, board){
  return (card.dueTimes && card.dueTimes[card.status]) || '';
}
// Same day → earlier time first; a missing time sinks below any given time.
function compareByDateTime(dateA, timeA, dateB, timeB){
  if(!dateA && !dateB) return 0;
  if(!dateA) return 1;
  if(!dateB) return -1;
  if(dateA !== dateB) return dateA.localeCompare(dateB);
  if(!timeA && !timeB) return 0;
  if(!timeA) return 1;
  if(!timeB) return -1;
  return timeA.localeCompare(timeB);
}
// Chips inside one calendar cell are ordered by time, untimed ones last.
function sortDayInstances(list){
  return [...list].sort((a,b)=>{
    if(!a.time && !b.time) return 0;
    if(!a.time) return 1;
    if(!b.time) return -1;
    return a.time.localeCompare(b.time);
  });
}

let cardEditing = null;

function cardUid(){ return 'card_' + Date.now() + '_' + Math.random().toString(36).slice(2,8); }

function daysUntilDue(dateStr){
  return Math.round((isoToUtcNoon(dateStr) - isoToUtcNoon(localIso())) / 86400000);
}

/* ============================================================
   NOTES ("ความคิดสะเปะสะปะ") — simple Topic + free-text notes.
   ============================================================ */
/* ============================================================
   NOTES — two contexts share one modal + list renderer:
     • 'room'   → notes that belong to the current room
     • 'global' → the top-level, room-less Note page
   ============================================================ */
let noteEditingId = null;
let noteEditingContext = 'room';   // which list the modal is editing

function loadGlobalNotes(){
  try{ return lsLoadCollection(GLOBAL_NOTES_KEY); }
  catch(e){ logAppError('โหลดโน้ตไม่สำเร็จ', e); return []; }
}
function saveGlobalNotes(){
  try{ lsSaveCollection(GLOBAL_NOTES_KEY, globalNotes); }
  catch(e){ logAppError('บันทึกโน้ตไม่สำเร็จ', e); alertSaveFailure(e); }
}
function noteUid(){ return 'note_' + Date.now() + '_' + Math.random().toString(36).slice(2,8); }

// The note array + DOM targets for a given context.
function notesContextData(context){
  if(context === 'global'){
    return { list: globalNotes, wrapId: 'globalNotesListWrap', emptyId: 'globalNotesEmpty' };
  }
  const room = getCurrentRoom();
  return { list: room ? room.notes : [], wrapId: 'notesListWrap', emptyId: 'notesEmpty' };
}

function renderNotesList(context){
  context = context || 'room';
  const { list, wrapId, emptyId } = notesContextData(context);
  const wrap = document.getElementById(wrapId);
  const empty = document.getElementById(emptyId);
  if(!wrap) return;
  if(list.length === 0){
    wrap.innerHTML = '';
    if(empty) empty.style.display = 'block';
    return;
  }
  if(empty) empty.style.display = 'none';
  const sorted = [...list].sort((a,b)=> (b.updatedAt||'').localeCompare(a.updatedAt||''));
  wrap.innerHTML = sorted.map(n=>`
    <div class="notes-list-item" data-id="${n.id}">
      <span class="notes-list-topic">${escapeHtml(n.topic)}</span>
      <span class="notes-list-arrow">›</span>
    </div>
  `).join('');
  wrap.querySelectorAll('.notes-list-item').forEach(el=>{
    el.addEventListener('click', ()=>{
      const note = list.find(n=>n.id===el.dataset.id);
      if(note) openNoteModal(note, context);
    });
  });
}

function openNoteModal(note, context){
  noteEditingId = note ? note.id : null;
  noteEditingContext = context || 'room';
  document.getElementById('noteModalTitle').textContent = note ? t('note.edit') : t('note.add');
  document.getElementById('noteId').value = note ? note.id : '';
  document.getElementById('noteTopic').value = note ? note.topic : '';
  document.getElementById('noteContent').value = note ? (note.content || '') : '';
  document.getElementById('noteBtnDelete').style.display = note ? 'inline-flex' : 'none';
  document.getElementById('noteModalOverlay').classList.add('show');
}
function closeNoteModal(){
  document.getElementById('noteModalOverlay').classList.remove('show');
}

function saveNoteModal(){
  const topic = document.getElementById('noteTopic').value.trim();
  const content = document.getElementById('noteContent').value;
  if(!topic){ alert(t('alert.needNoteTopic')); return; }

  const id = noteEditingId || noteUid();
  const noteData = { id, topic, content, updatedAt: new Date().toISOString() };

  if(noteEditingContext === 'global'){
    if(noteEditingId) globalNotes = globalNotes.map(n=> n.id === id ? noteData : n);
    else globalNotes.push(noteData);
    saveGlobalNotes();
  }else{
    const room = getCurrentRoom(); if(!room) return;
    if(noteEditingId) room.notes = room.notes.map(n=> n.id === id ? noteData : n);
    else room.notes.push(noteData);
    saveRooms();
  }
  closeNoteModal();
  renderNotesList(noteEditingContext);
}

function deleteNoteModal(){
  if(!noteEditingId) return;
  if(!confirm(t('confirm.deleteNote'))) return;
  if(noteEditingContext === 'global'){
    globalNotes = globalNotes.filter(n=> n.id !== noteEditingId);
    saveGlobalNotes();
  }else{
    const room = getCurrentRoom(); if(!room) return;
    room.notes = room.notes.filter(n=> n.id !== noteEditingId);
    saveRooms();
  }
  closeNoteModal();
  renderNotesList(noteEditingContext);
}

/* ============================================================
   NOTIFICATIONS — a task shows up on the Notification page once its
   deadline falls inside its "lead time" (and until it is completed).

   Lead time = a unit (days | hours) × a value (1 | 3 | 5). Days and
   hours are alternatives, not added together: "warn me 3 days ahead"
   or "warn me 5 hours ahead".

   The app-wide default lives in localStorage; a card may override it
   with its own rule (card.notify = { mode:'custom', unit, value }).
   A card with no `notify` field simply follows the app default.

   A card's deadline is the due date of its *current* status — the
   same date the board treats as active. If no time was given, the
   deadline is the end of that day.
   ============================================================ */
const NOTIFY_STORAGE_KEY = 'app_notify_v2';
const NOTIFY_VALUES = [1, 3, 5];
const DAY_MS = 86400000, HOUR_MS = 3600000;

// Both windows exist at once. The day window is the wider one and decides who
// appears on the Notification page; the hour window is the urgent inner ring
// that also raises a toast while the app is open.
let notifySettings = { days:1, hours:5 };

function sanitizeNotify(p){
  return {
    days:  NOTIFY_VALUES.includes(p && p.days)  ? p.days  : 1,
    hours: NOTIFY_VALUES.includes(p && p.hours) ? p.hours : 5
  };
}
function loadNotifySettings(){
  try{
    const raw = Store.getRaw(NOTIFY_STORAGE_KEY);
    if(!raw) return { days:1, hours:5 };
    return sanitizeNotify(JSON.parse(raw));
  }catch(e){
    logAppError('โหลดการตั้งค่าแจ้งเตือนไม่สำเร็จ', e);
    return { days:1, hours:5 };
  }
}
function saveNotifySettings(){
  try{ Store.setRaw(NOTIFY_STORAGE_KEY, JSON.stringify(notifySettings)); }
  catch(e){ logAppError('บันทึกการตั้งค่าแจ้งเตือนไม่สำเร็จ', e); }
}

function dayLeadMs(rule){ return rule.days * DAY_MS; }
function hourLeadMs(rule){ return rule.hours * HOUR_MS; }
function ruleLabel(rule){
  return t('notify.ruleLabel', { d:rule.days, h:rule.hours });
}
// A card's effective rule: its own override, else the app default.
function cardNotifyRule(card){
  const n = card && card.notify;
  if(n && n.mode === 'custom' && NOTIFY_VALUES.includes(n.days) && NOTIFY_VALUES.includes(n.hours)){
    return { days:n.days, hours:n.hours, custom:true };
  }
  return { days:notifySettings.days, hours:notifySettings.hours, custom:false };
}
// Which ring is this task in? Drives both the page styling and the toasts.
function notifyBucket(msLeft, rule){
  if(msLeft < 0) return 'overdue';
  if(msLeft <= hourLeadMs(rule)) return 'hour';
  return 'day';
}
// The deadline the card is actually racing towards: the due date of its
// current status if one was set, otherwise the mandatory completed-status
// date. Most cards only fill the latter, so without this fallback almost
// nothing would ever reach the Notification page.
// Untimed deadlines land at the end of their day, so a task due "today"
// isn't already late at 00:01.
function cardDeadlineParts(card, board){
  const dates = card.dueDates || {};
  const times = card.dueTimes || {};
  if(dates[card.status]) return { date: dates[card.status], time: times[card.status] || '' };
  const cs = board.completeStatus;
  if(dates[cs]) return { date: dates[cs], time: times[cs] || '' };
  return null;
}
function cardDeadline(card, board){
  const parts = cardDeadlineParts(card, board);
  if(!parts) return null;
  const [y, mo, d] = parts.date.split('-').map(Number);
  const [hh, mm] = (parts.time || '23:59').split(':').map(Number);
  if([y,mo,d,hh,mm].some(n=> !Number.isFinite(n))) return null;
  const inst = zonedInstant(y, mo, d, hh, mm);
  return isNaN(inst.getTime()) ? null : inst;
}

function humanizeDuration(ms){
  const abs = Math.abs(ms);
  const days  = Math.floor(abs / 86400000);
  const hours = Math.floor((abs % 86400000) / 3600000);
  const mins  = Math.floor((abs % 3600000) / 60000);
  const parts = [];
  if(days)  parts.push(t('notify.nDays',  { n:days }));
  if(hours) parts.push(t('notify.nHours', { n:hours }));
  if(!days && !hours) parts.push(t('notify.nMins', { n:Math.max(mins,0) }));
  return parts.join(' ');
}

// Every non-completed card, across every room, whose deadline is within reach.
/* ============================================================
   NOTIFICATIONS — one inbox, many providers.

   The card-deadline scan below is the built-in provider. Modules (e.g.
   accounting subscriptions) register their own via registerNotifyProvider(),
   and everything funnels into one list the Notification page renders. To keep
   the page and the sidebar badge source-agnostic, every provider yields the
   same neutral item shape:

     { kind, title, subtitle, tag, when, msLeft, color, ink, onClick }

   msLeft drives sort order (most overdue first); onClick decides where a tap
   goes. The card provider fills color/ink from the card's Status; a module
   fills its own.
   ============================================================ */
const NOTIFY_PROVIDERS = [];
function registerNotifyProvider(fn){ NOTIFY_PROVIDERS.push(fn); }
window.registerNotifyProvider = registerNotifyProvider;

// Built-in: cards approaching or past their deadline, as neutral items.
function cardNotifications(){
  const now = Date.now();
  const items = [];
  rooms.forEach(room=>{
    room.cards.forEach(card=>{
      if(card.status === room.completeStatus) return;   // done = nothing to warn about
      const deadline = cardDeadline(card, room);
      if(!deadline) return;
      const rule = cardNotifyRule(card);
      const msLeft = deadline.getTime() - now;
      if(msLeft <= dayLeadMs(rule)){
        const color = room.colors[card.status] || fallbackColor();
        items.push({
          id: 'card:' + room.id + ':' + card.id,   // stable id for the announce-once set
          kind: 'card',
          bucket: notifyBucket(msLeft, rule),
          title: card.topic,
          subtitle: formatDeadline(deadline),
          tag: card.status,
          extraTag: rule.custom ? t('notify.customTag') : '',
          roomName: roomLabel(room),
          when: null,                 // computed at render from msLeft
          msLeft,
          color,
          ink: resolveInk(color, card),
          onClick: ()=> openCardModal(room, card)
        });
      }
    });
  });
  return items;
}

function collectNotifications(){
  let items = cardNotifications();
  NOTIFY_PROVIDERS.forEach(fn=>{
    try{
      const extra = fn();
      if(Array.isArray(extra)){
        // A provider may omit bucket; place it by msLeft like a card would be.
        extra.forEach(it=>{ if(!it.bucket) it.bucket = notifyBucket(it.msLeft, { days:1, hours:0 }); });
        items = items.concat(extra);
      }
    }catch(e){ logAppError('notify provider ล้มเหลว', e); }
  });
  // Most overdue first, then soonest.
  return items.sort((a,b)=> a.msLeft - b.msLeft);
}

/* ---------------- Toasts ----------------
   A toast can't be dismissed for its first 5 seconds — the ✕ is disabled
   until then. Clicking the body jumps to the Notification page.
   ---------------------------------------------------------------- */
const TOAST_LOCK_MS = 5000;
const TOAST_MAX_LINES = 3;

/* ============================================================
   UNDO

   Only destructive, hard-to-retype operations get an undo: deleting a room,
   and an import that removes or overwrites cards. One level, held for as long
   as the toast is on screen — a snackbar, not a history. Keeping a deeper
   stack would promise a Ctrl+Z the app has nowhere to put.

   The snapshot is the whole data layer rather than a diff: diffs of a diff are
   where undo bugs live, and the payload is text-only now, so it is cheap.
   ============================================================ */
const UNDO_WINDOW_MS = 20000;
let pendingUndo = null;   // { snap, el, tick, timer }

function snapshotData(){
  // Settings ride along even for a room delete, where they never change: an
  // undo that restores the cards but leaves an imported theme behind is a
  // half-undo, and the caller should not have to remember which kind it made.
  return JSON.parse(JSON.stringify({
    rooms: rooms.map(roomToStored),
    globalNotes,
    homeSettings,
    currentRoomId,
    settings: {
      lang: currentLang,
      timezone: loadTimezone(),
      theme: currentThemeId,
      themeMode,
      customSeeds: customTheme().seeds,
      ink: inkSettings,
      notify: notifySettings,
      logoStyle: loadLogoStyle(),
      logo: loadLogo() || ''
    }
  }));
}

function restoreData(snap){
  rooms = snap.rooms.map(normalizeStoredRoom);
  globalNotes = JSON.parse(JSON.stringify(snap.globalNotes));
  homeSettings = JSON.parse(JSON.stringify(snap.homeSettings));
  currentRoomId = snap.currentRoomId;
  settingRoomId = null;              // getSettingRoom() re-picks a live room
  saveRooms(); saveGlobalNotes(); saveHomeSettings();
  rebuildBoards();               // before any repaint: rooms have no derived fields yet
  restoreSettings(snap.settings);

  // An undone import may have removed the room we are standing in.
  if(currentView && currentView.type === 'room' && !BOARDS[currentView.roomId]){
    navigateTo({ type:'home' });
  }else{
    refreshAllSurfaces();
    if(document.getElementById('page-setting').style.display !== 'none'){
      renderRoomsEditor();
      refreshSettingEditors();
    }
    renderExportRooms();
  }
}

function restoreSettings(st){
  if(!st) return;
  notifySettings = st.notify; saveNotifySettings();
  inkSettings    = st.ink;    saveInkSettings();
  saveTimezone(st.timezone);
  customTheme().seeds = st.customSeeds; saveCustomSeeds();
  themeMode = st.themeMode;   saveThemeMode();
  saveLogoStyle(st.logoStyle === 'original' ? 'original' : 'white');
  if(st.logo) saveLogo(st.logo); else clearLogo();
  applyTheme(st.theme);
  applyLogo();
  if(currentLang !== st.lang) applyLanguage(st.lang);
}

function clearPendingUndo(){
  if(!pendingUndo) return;
  window.clearInterval(pendingUndo.tick);
  window.clearTimeout(pendingUndo.timer);
  if(pendingUndo.el) pendingUndo.el.remove();
  pendingUndo = null;
}

// A second destructive action replaces the first offer: two overlapping undos
// would restore the older snapshot and silently discard the newer change.
function offerUndo(message, snap){
  clearPendingUndo();
  const stack = document.getElementById('toastStack');
  if(!stack) return;

  const el = document.createElement('div');
  el.className = 'toast toast-undo';
  el.innerHTML = `
    <div class="toast-head">
      <span class="toast-title">${escapeHtml(message)}</span>
      <button class="toast-close" title="${escapeHtml(t('toast.close'))}">&times;</button>
    </div>
    <div class="toast-undo-row">
      <button type="button" class="btn btn-ghost undo-btn">${escapeHtml(t('undo.btn'))}</button>
      <span class="undo-left"></span>
    </div>`;
  stack.appendChild(el);

  let left = Math.round(UNDO_WINDOW_MS / 1000);
  const leftEl = el.querySelector('.undo-left');
  const paint = ()=> leftEl.textContent = t('undo.left', { n: left });
  paint();

  const tick = window.setInterval(()=>{ left -= 1; if(left >= 0) paint(); }, 1000);
  const timer = window.setTimeout(clearPendingUndo, UNDO_WINDOW_MS);
  pendingUndo = { snap, el, tick, timer };

  el.querySelector('.undo-btn').addEventListener('click', ()=>{
    const s = pendingUndo && pendingUndo.snap;
    clearPendingUndo();
    if(s) restoreData(s);
  });
  el.querySelector('.toast-close').addEventListener('click', clearPendingUndo);
}

function showToast(kind, title, items){
  const stack = document.getElementById('toastStack');
  if(!stack) return null;

  const lines = items.slice(0, TOAST_MAX_LINES);
  const more = items.length - lines.length;

  const el = document.createElement('div');
  el.className = 'toast toast-' + kind + ' locked';
  el.innerHTML = `
    <div class="toast-head">
      <span class="toast-title">${escapeHtml(title)}</span>
      <button class="toast-close" disabled title="${escapeHtml(t('toast.lockedHint'))}">&times;</button>
    </div>
    <div class="toast-body">
      ${lines.map(it=>`<div class="toast-line">
          ${it.roomName ? `<span class="toast-line-room">${escapeHtml(it.roomName)}</span>` : ''}
          <span class="toast-line-topic">${escapeHtml(it.title)}</span>
        </div>`).join('')}
      ${more > 0 ? '<div class="toast-more">'+escapeHtml(t('toast.more',{n:more}))+'</div>' : ''}
    </div>`;
  stack.appendChild(el);

  const closeBtn = el.querySelector('.toast-close');
  window.setTimeout(()=>{
    el.classList.remove('locked');
    closeBtn.disabled = false;
    closeBtn.title = t('toast.close');
  }, TOAST_LOCK_MS);

  closeBtn.addEventListener('click', (e)=>{
    e.stopPropagation();
    if(closeBtn.disabled) return;   // still inside the 5s lock
    el.remove();
  });
  el.addEventListener('click', ()=>{ navigateTo({ type:'notify' }); });
  return el;
}

/* Announcements are remembered per session so the 60s tick doesn't re-toast
   the same task. A task that leaves a ring is forgotten, so it can announce
   again if it comes back. */
const announced = { overdue: new Set(), hour: new Set() };

function runNotificationScan(opts){
  opts = opts || {};
  const items = collectNotifications();
  const byBucket = { overdue:[], hour:[], day:[] };
  items.forEach(it=> byBucket[it.bucket].push(it));

  // Forget anything that's no longer in that ring (date pushed back, completed, deleted).
  const idsIn = b => new Set(byBucket[b].map(it=> it.id));
  ['overdue','hour'].forEach(b=>{
    const live = idsIn(b);
    [...announced[b]].forEach(id=>{ if(!live.has(id)) announced[b].delete(id); });
  });

  const fresh = b => byBucket[b].filter(it=> !announced[b].has(it.id));

  const overdue = fresh('overdue');
  if(overdue.length){
    showToast('overdue', t('toast.overdue',{n:overdue.length}), overdue);
    overdue.forEach(it=> announced.overdue.add(it.id));
  }

  const hour = fresh('hour');
  if(hour.length){
    showToast('hour', t('toast.hour',{n:hour.length}), hour);
    hour.forEach(it=> announced.hour.add(it.id));
  }

  // The day ring only speaks at launch — otherwise it would nag all session.
  if(opts.announceDays && byBucket.day.length){
    showToast('day', t('toast.day',{n:byBucket.day.length}), byBucket.day);
  }
}

function formatDeadline(d){
  const p = zoneParts(d, appTimezone);
  return `${String(p.day).padStart(2,'0')} ${monthName(p.month)} ${p.year} · ${String(p.hour).padStart(2,'0')}:${String(p.minute).padStart(2,'0')}`;
}

function renderNotificationPage(){
  const wrap = document.getElementById('notifyListWrap');
  const empty = document.getElementById('notifyEmpty');
  if(!wrap) return;
  const items = collectNotifications();

  const hint = document.getElementById('notifyPageHint');
  if(hint) hint.textContent = t('notify.page.hint', { t: ruleLabel(notifySettings) });

  if(items.length === 0){
    wrap.innerHTML = '';
    if(empty) empty.style.display = 'block';
    return;
  }
  if(empty) empty.style.display = 'none';

  wrap.innerHTML = items.map((it,i)=>{
    const late = it.msLeft < 0;
    const when = Math.abs(it.msLeft) < 60000
      ? t('notify.now')
      : (late ? t('notify.late', { t: humanizeDuration(it.msLeft) })
              : t('notify.left', { t: humanizeDuration(it.msLeft) }));
    return `<div class="notify-item ${late?'late':''}" data-index="${i}">
      <div class="notify-item-main">
        <div class="notify-item-top">
          ${it.roomName ? `<span class="notify-room">${escapeHtml(it.roomName)}</span>` : ''}
          <span class="pill" style="background:${it.color}; color:${it.ink}">${escapeHtml(it.tag)}</span>
          ${it.extraTag ? '<span class="notify-custom-tag">'+escapeHtml(it.extraTag)+'</span>' : ''}
        </div>
        <div class="notify-topic">${escapeHtml(it.title)}</div>
        <div class="notify-deadline">${escapeHtml(it.subtitle)}</div>
      </div>
      <div class="notify-when ${late?'late':''}">${escapeHtml(when)}</div>
    </div>`;
  }).join('');

  wrap.querySelectorAll('.notify-item').forEach(el=>{
    el.addEventListener('click', ()=>{
      const it = items[parseInt(el.dataset.index, 10)];
      if(it && typeof it.onClick === 'function') it.onClick();
    });
  });
}

/* ============================================================
   HOME — a dashboard over every room.

     • one large pie for a "featured" room (you pick which)
     • four small pies for the remaining slots (MAX_ROOMS = 5 total);
       slots without a room render as an empty placeholder card
     • each pie can be grouped by Status (default) or Category, and
       always uses the colours configured for that room
     • today's tasks, gathered from every room
     • Complete vs In Progress proportions, per room and overall

   Which room is featured, and each chart's grouping, are view
   preferences — they live in their own localStorage key rather than
   inside the rooms, so exporting rooms stays clean.
   ============================================================ */
const HOME_STORAGE_KEY = 'app_home_v1';
let homeSettings = { featured:null, modes:{} };

function loadHomeSettings(){
  try{
    const raw = Store.getRaw(HOME_STORAGE_KEY);
    if(!raw) return { featured:null, modes:{} };
    const p = JSON.parse(raw);
    return { featured: p.featured || null, modes: (p.modes && typeof p.modes === 'object') ? p.modes : {} };
  }catch(e){
    logAppError('โหลดการตั้งค่าหน้า Home ไม่สำเร็จ', e);
    return { featured:null, modes:{} };
  }
}
function saveHomeSettings(){
  try{ Store.setRaw(HOME_STORAGE_KEY, JSON.stringify(homeSettings)); }
  catch(e){ logAppError('บันทึกการตั้งค่าหน้า Home ไม่สำเร็จ', e); }
}
function homeChartMode(roomId){
  return homeSettings.modes[roomId] === 'category' ? 'category' : 'status';
}
// The featured room, falling back to the first room if the saved one is gone.
function featuredRoom(){
  if(homeSettings.featured && BOARDS[homeSettings.featured]) return BOARDS[homeSettings.featured];
  return rooms[0] || null;
}
// Featured room first, then the rest in room order, padded to MAX_ROOMS.
function homeRoomSlots(){
  const first = featuredRoom();
  const rest = rooms.filter(r=> !first || r.id !== first.id);
  const ordered = first ? [first, ...rest] : [];
  const slots = [];
  for(let i = 0; i < MAX_ROOMS; i++) slots.push(ordered[i] || null);
  return slots;
}

/* ---------------- Pie ---------------- */
// Only non-empty groups become slices; the colours come straight from the
// room's Status/Category config so the pie matches the board.
function pieData(room, mode){
  const cfg = (mode === 'category') ? room.categoryConfig : room.statusConfig;
  const counts = {};
  cfg.forEach(x=>{ counts[x.name] = 0; });
  room.cards.forEach(c=>{
    const key = (mode === 'category') ? c.category : c.status;
    if(key in counts) counts[key]++;
  });
  return cfg.map(x=>({ name:x.name, color:x.color, value:counts[x.name] })).filter(e=> e.value > 0);
}

function pieSvg(entries, size){
  const total = entries.reduce((sum,e)=> sum + e.value, 0);
  if(total === 0) return '';
  const r = size / 2;
  const inner = r * 0.58;                       // donut hole
  let body;

  if(entries.length === 1){
    // A single group would make a degenerate arc (start point === end point).
    body = `<circle cx="${r}" cy="${r}" r="${r}" fill="${entries[0].color}"></circle>`;
  }else{
    let a0 = -Math.PI / 2;                      // start at 12 o'clock
    body = entries.map(e=>{
      const a1 = a0 + (e.value / total) * Math.PI * 2;
      const x0 = r + r * Math.cos(a0), y0 = r + r * Math.sin(a0);
      const x1 = r + r * Math.cos(a1), y1 = r + r * Math.sin(a1);
      const large = (a1 - a0) > Math.PI ? 1 : 0;
      a0 = a1;
      return `<path d="M${r},${r} L${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 ${large} 1 ${x1.toFixed(2)},${y1.toFixed(2)} Z" fill="${e.color}"></path>`;
    }).join('');
  }

  return `<svg class="pie-svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img">
    ${body}
    <circle cx="${r}" cy="${r}" r="${inner}" fill="var(--c-panel)"></circle>
    <text x="${r}" y="${r - 2}" text-anchor="middle" class="pie-total">${total}</text>
    <text x="${r}" y="${r + 14}" text-anchor="middle" class="pie-total-label">${escapeHtml(t('home.cards'))}</text>
  </svg>`;
}

function pieLegend(entries, total){
  return entries.map(e=>{
    const pct = total ? Math.round((e.value / total) * 100) : 0;
    return `<div class="pie-legend-row">
      <span class="pie-legend-dot" style="background:${e.color}"></span>
      <span class="pie-legend-name">${escapeHtml(e.name)}</span>
      <span class="pie-legend-value">${e.value} · ${pct}%</span>
    </div>`;
  }).join('');
}

function chartCardHtml(room, size, featured){
  if(!room){
    return `<div class="panel home-chart home-chart-empty">
      <div class="home-empty-tag">${escapeHtml(t('home.noRoom'))}</div>
    </div>`;
  }
  const mode = homeChartMode(room.id);
  const entries = pieData(room, mode);
  const total = entries.reduce((s,e)=> s + e.value, 0);

  const modeToggle = `<div class="home-mode-toggle">
      <button type="button" class="home-mode-btn ${mode==='status'?'active':''}" data-room="${room.id}" data-mode="status">${escapeHtml(t('home.byStatus'))}</button>
      <button type="button" class="home-mode-btn ${mode==='category'?'active':''}" data-room="${room.id}" data-mode="category">${escapeHtml(t('home.byCategory'))}</button>
    </div>`;

  const featuredPicker = featured ? `<div class="home-featured-picker">
      <label for="homeFeaturedSelect">${escapeHtml(t('home.showRoom'))}</label>
      <select id="homeFeaturedSelect">
        ${rooms.map(r=>`<option value="${r.id}" ${r.id===room.id?'selected':''}>${escapeHtml(roomLabel(r))}</option>`).join('')}
      </select>
    </div>` : `<div class="home-chart-title">${escapeHtml(roomLabel(room))}</div>`;

  const body = total === 0
    ? `<div class="home-chart-nodata">${escapeHtml(t('home.noCards'))}</div>`
    : `<div class="home-chart-body">
         ${pieSvg(entries, size)}
         <div class="pie-legend">${pieLegend(entries, total)}</div>
       </div>`;

  return `<div class="panel home-chart ${featured?'home-chart-featured':''}">
    <div class="home-chart-head">${featuredPicker}${modeToggle}</div>
    ${body}
  </div>`;
}

/* ---------------- Today ---------------- */
// "Due today" uses the same effective deadline as the Notification page:
// the current status's date, falling back to the mandatory completed date.
function todayTasks(){
  const today = localIso();
  const out = [];
  rooms.forEach(room=>{
    room.cards.forEach(card=>{
      if(card.status === room.completeStatus) return;
      const parts = cardDeadlineParts(card, room);
      if(parts && parts.date === today) out.push({ room, card, time: parts.time || '' });
    });
  });
  return out.sort((a,b)=>{
    if(!a.time && !b.time) return 0;
    if(!a.time) return 1;
    if(!b.time) return -1;
    return a.time.localeCompare(b.time);
  });
}

function homeStatusColor(it){ return it.room.colors[it.card.status] || fallbackColor(); }

function todayHtml(){
  const items = todayTasks();
  if(items.length === 0){
    return `<div class="home-today-empty">
      <div class="big">☀️</div>
      <span>${escapeHtml(t('home.today.empty'))}</span>
    </div>`;
  }
  return `<div class="home-today-list">${items.map((it,i)=>`
    <div class="home-today-item" data-index="${i}">
      <span class="home-today-time">${it.time ? escapeHtml(it.time) : '—'}</span>
      <span class="home-today-main">
        <span class="home-today-room">${escapeHtml(roomLabel(it.room))}</span>
        <span class="home-today-topic">${escapeHtml(it.card.topic)}</span>
      </span>
      <span class="pill" style="background:${homeStatusColor(it)}; color:${resolveInk(homeStatusColor(it), it.card)}">${escapeHtml(it.card.status)}</span>
    </div>`).join('')}</div>`;
}

/* ---------------- Progress ---------------- */
// The locked "complete" status counts as done; every other status is In Progress.
function roomProgress(room){
  const total = room.cards.length;
  const done = room.cards.filter(c=> c.status === room.completeStatus).length;
  return { total, done, wip: total - done, pct: total ? Math.round((done / total) * 100) : 0 };
}

function progressRow(label, p, doneColor){
  const donePct = p.total ? (p.done / p.total) * 100 : 0;
  const wip = wipColor(doneColor, panelColor());
  return `<div class="home-progress-row">
    <div class="home-progress-head">
      <span class="home-progress-label">${escapeHtml(label)}</span>
      <span class="home-progress-pct">${p.pct}%</span>
    </div>
    <div class="home-progress-bar" title="${p.done}/${p.total}">
      ${p.total === 0
        ? `<div class="home-progress-none"></div>`
        : `<div class="home-progress-done" style="width:${donePct}%; background:${doneColor}"></div>
           <div class="home-progress-wip" style="width:${100-donePct}%; background:${wip}"></div>`}
    </div>
    <div class="home-progress-meta">
      ${p.total === 0
        ? escapeHtml(t('home.noCards'))
        : `${escapeHtml(t('home.complete'))} ${p.done} · ${escapeHtml(t('home.inProgress'))} ${p.wip} · ${escapeHtml(t('home.total'))} ${p.total}`}
    </div>
  </div>`;
}

function progressHtml(){
  const all = { total:0, done:0, wip:0, pct:0 };
  rooms.forEach(r=>{ const p = roomProgress(r); all.total += p.total; all.done += p.done; all.wip += p.wip; });
  all.pct = all.total ? Math.round((all.done / all.total) * 100) : 0;

  // The all-rooms row has no owning room to take a complete-status colour from.
  // Resolved to a hex, not left as var(): wipColor() has to do maths on it.
  return progressRow(t('home.allRooms'), all, currentTokens()['--c-accent']) +
    rooms.map(r=> progressRow(r.name, roomProgress(r), r.colors[r.completeStatus] || fallbackColor())).join('');
}

/* ---------------- Page ---------------- */
function renderHomePage(){
  const featWrap = document.getElementById('homeFeaturedChart');
  if(!featWrap) return;
  const slots = homeRoomSlots();

  featWrap.innerHTML = chartCardHtml(slots[0], 200, true);
  document.getElementById('homeSmallCharts').innerHTML =
    slots.slice(1).map(r=> chartCardHtml(r, 120, false)).join('');

  document.getElementById('homeTodayBody').innerHTML = todayHtml();
  document.getElementById('homeProgressBody').innerHTML = progressHtml();

  // Featured picker
  const sel = document.getElementById('homeFeaturedSelect');
  if(sel){
    sel.addEventListener('change', (e)=>{
      homeSettings.featured = e.target.value;
      saveHomeSettings();
      renderHomePage();
    });
  }
  // Per-chart grouping
  document.querySelectorAll('.home-mode-btn').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      homeSettings.modes[btn.dataset.room] = btn.dataset.mode;
      saveHomeSettings();
      renderHomePage();
    });
  });
  // Today's items open their card
  const items = todayTasks();
  document.querySelectorAll('.home-today-item').forEach(el=>{
    el.addEventListener('click', ()=>{
      const it = items[parseInt(el.dataset.index, 10)];
      if(it) openCardModal(it.room, it.card);
    });
  });
}

/* ============================================================
   BOARD ENGINE — cards, kanban, calendar, list, completed.
   Cards live inside their room object, so persisting a board's
   cards means writing the whole rooms list.
   ============================================================ */
async function saveBoardCards(board){
  try{
    saveRooms();
  }catch(e){
    // Unreachable in practice: saveRooms() swallows and reports its own errors.
    logAppError('บันทึกการ์ดไม่สำเร็จ', e);
    alertSaveFailure(e);
  }
}

function getCardTaskInstances(board){
  const instances = [];
  const eligible = getDueDateEligibleStatuses(board);
  board.cards.forEach(c=>{
    eligible.forEach(task=>{
      const date = c.dueDates && c.dueDates[task];
      if(date){
        instances.push({
          cardId: c.id,
          topic: c.topic,
          task,
          currentStatus: c.status,
          category: c.category,
          colorMode: c.colorMode || 'category',
          customColor: c.customColor || null,
          textMode: c.textMode || 'default',
          textColor: c.textColor || null,
          date,
          time: (c.dueTimes && c.dueTimes[task]) || '',
          overdue: (task === c.status) && !board.terminal.includes(c.status) && daysUntilDue(date) < 0
        });
      }
    });
  });
  return instances;
}

// How a calendar chip is coloured is a per-card choice:
//   'category' (default) → the room's colour for that card's category
//   'status'             → the room's colour for the status this chip represents
//   'custom'             → a colour picked on the card itself
function chipColor(inst, room){
  const mode = inst.colorMode || 'category';
  if(mode === 'custom' && inst.customColor) return inst.customColor;
  if(mode === 'status') return room.colors[inst.task] || fallbackColor();
  return (room.categoryColors && room.categoryColors[inst.category]) || room.colors[inst.task] || fallbackColor();
}

function isCardOverdue(card, board){
  const due = getActiveDueDate(card, board);
  return !!(due && !board.terminal.includes(card.status) && daysUntilDue(due) < 0);
}

function migrateLegacyOverdueStatus(board){
  // Older versions overwrote card.status with the literal "Overdue" when a due date passed.
  // "Overdue" is now a computed flag, so any card carrying an unknown status is reset to the
  // board's first status. Also migrates the old single card.dueDate into the per-status map.
  let changed = false;
  board.cards.forEach(c=>{
    if(!board.statuses.includes(c.status)){
      c.status = board.statuses[0];
      changed = true;
    }
    if(!c.dueDates){
      c.dueDates = {};
      if(c.dueDate && !board.excludeDueDateStatuses.includes(c.status)){
        c.dueDates[c.status] = c.dueDate;
      }
      delete c.dueDate;
      changed = true;
    }
  });
  if(changed) saveBoardCards(board);
}

function renderKanban(board){
  const container = document.getElementById('jigsaw-kanban');
  if(!container) return;
  container.innerHTML = board.statuses.map(status=>{
    const isCompletePortal = status === board.completeStatus;
    // Cards that reach the "complete" status live in the Completed sub-page, not on the Board —
    // this column stays visible only as a drop target.
    const cards = isCompletePortal ? [] : board.cards.filter(c=>c.status===status);
    const color = board.colors[status] || fallbackColor();
    return `<div class="kcol" data-status="${escapeHtml(status)}" data-board="${board.key}">
      <div class="kcol-head">
        <span class="kcol-dot" style="background:${color}"></span>
        <span>${escapeHtml(status)}</span>
        <span class="kcol-count">${cards.length}</span>
        ${isCompletePortal ? '' : `<button class="kcol-add" data-board="${board.key}" data-status="${escapeHtml(status)}" title="${t('kanban.addInStatus')}">+</button>`}
      </div>
      ${isCompletePortal ? '<div class="kcol-hint">'+t('kanban.completeHint')+'</div>' : ''}
      <div class="kcol-body">
        ${cards.length===0 ? '<div class="kcol-empty">'+t('kanban.empty')+'</div>' : cards.map(c=>renderCardHtml(c, board)).join('')}
      </div>
    </div>`;
  }).join('');

  container.querySelectorAll('.kcard').forEach(el=>{
    el.addEventListener('dragstart', e=>{
      e.dataTransfer.setData('text/plain', el.dataset.id);
      el.classList.add('dragging');
    });
    el.addEventListener('dragend', ()=> el.classList.remove('dragging'));
  });
  container.querySelectorAll('.kcol').forEach(col=>{
    col.addEventListener('dragover', e=>{ e.preventDefault(); col.classList.add('drag-over'); });
    col.addEventListener('dragleave', ()=> col.classList.remove('drag-over'));
    col.addEventListener('drop', e=>{
      e.preventDefault();
      col.classList.remove('drag-over');
      const id = e.dataTransfer.getData('text/plain');
      const newStatus = col.dataset.status;
      const card = board.cards.find(c=>c.id===id);
      if(card && card.status !== newStatus){
        card.status = newStatus;
        saveBoardCards(board);
        renderKanban(board);
        renderCalendar(board);
      }
    });
  });
}

function renderCardHtml(c, board){
  const overdue = isCardOverdue(c, board);
  const color = board.colors[c.status] || fallbackColor();
  const activeDue = getActiveDueDate(c, board);
  const activeTime = getActiveDueTime(c, board);
  let dueLabel = '';
  if(activeDue){
    const d = new Date(activeDue+'T00:00:00');
    dueLabel = d.getDate().toString().padStart(2,'0')+' '+monthName(d.getMonth()+1);
  }
  return `<div class="kcard" draggable="true" data-id="${c.id}" data-board="${board.key}">
    <div class="kcard-actions">
      <button class="kcard-edit" title="${t('action.edit')}">✏️</button>
      <button class="kcard-del" title="${t('action.delete')}">🗑️</button>
    </div>
    <div class="kcard-topic">${escapeHtml(c.topic)}</div>
    <div class="kcard-status-row">
      <span class="kcard-status" style="color:${inkFor(color, panelColor())}">${escapeHtml(c.status)}</span>
      ${overdue ? '<span class="overdue-badge">'+t('badge.overdue')+'</span>' : ''}
      ${c.category ? (()=>{ const cc = board.categoryColors[c.category] || fallbackColor();
        return `<span class="pill" style="background:${cc}; color:${resolveInk(cc, c)}; font-size:9.5px;">${escapeHtml(c.category)}</span>`; })() : ''}
    </div>
    ${c.details ? `<div class="kcard-details">${escapeHtml(c.details)}</div>` : ''}
    ${dueLabel ? `<div class="kcard-foot"><span class="due-pill ${overdue?'overdue':''}">${dueLabel}${activeTime ? ' · '+escapeHtml(activeTime) : ''}</span></div>` : ''}
  </div>`;
}

function getMonthMatrix(date){
  const year = date.getFullYear();
  const month = date.getMonth();
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month+1, 0).getDate();
  let startOffset = firstDay.getDay() - 1;
  if(startOffset < 0) startOffset = 6;
  const cells = [];
  for(let i=0;i<startOffset;i++) cells.push(null);
  for(let d=1; d<=daysInMonth; d++){
    const iso = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    cells.push({ day:d, iso });
  }
  while(cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function renderCalendar(board){
  const label = document.getElementById('jigsaw-cal-label');
  const grid = document.getElementById('jigsaw-calendar');
  if(!grid) return;
  const y = board.calDate.getFullYear();
  const m = board.calDate.getMonth();
  label.textContent = `${monthName(m+1)} ${y}`;

  const todayIso = localIso();
  const cells = getMonthMatrix(board.calDate);
  const instances = getCardTaskInstances(board);

  grid.innerHTML = cells.map(cell=>{
    if(!cell) return `<div class="cal-cell empty"></div>`;
    const todayInstances = sortDayInstances(instances.filter(inst=> inst.date === cell.iso));
    const isToday = cell.iso === todayIso;
    return `<div class="cal-cell ${isToday?'today':''}" data-iso="${cell.iso}" data-board="${board.key}">
      <div class="cal-daynum">${cell.day}</div>
      <div class="cal-cell-chips">
      ${todayInstances.map(inst=>{
        const color = chipColor(inst, board);
        return `<div class="cal-chip ${inst.overdue?'overdue':''}" draggable="true" style="background:${color}; color:${resolveInk(color, inst)}" data-id="${inst.cardId}" data-task="${escapeHtml(inst.task)}" data-board="${board.key}" title="${escapeHtml(inst.topic)} — ${t('chip.task')} ${escapeHtml(inst.task)} — Current Status: ${escapeHtml(inst.currentStatus)}${inst.category?' — Category: '+escapeHtml(inst.category):''}${inst.overdue?' — '+t('chip.overdue'):''}">
          <div class="cal-chip-topic">${inst.time ? '<span class="cal-chip-time">'+escapeHtml(inst.time)+'</span> ' : ''}${escapeHtml(inst.topic)}</div>
          <div class="cal-chip-status-row"><span class="cal-chip-status">${t('chip.task')} ${escapeHtml(inst.task)}</span></div>
          <div class="cal-chip-status-row">
            <span class="cal-chip-status">${t('chip.current')} ${escapeHtml(inst.currentStatus)}</span>
            ${inst.overdue ? '<span class="cal-chip-overdue-badge">'+t('chip.overdue')+'</span>' : ''}
          </div>
        </div>`;
      }).join('')}
      </div>
    </div>`;
  }).join('');

  grid.querySelectorAll('.cal-chip').forEach(chip=>{
    chip.addEventListener('click', ()=>{
      const b = BOARDS[chip.dataset.board];
      const card = b.cards.find(c=>c.id===chip.dataset.id);
      if(card) openCardModal(b, card);
    });
    chip.addEventListener('dragstart', (e)=>{
      e.dataTransfer.setData('text/plain', JSON.stringify({ id: chip.dataset.id, task: chip.dataset.task }));
      chip.classList.add('dragging');
    });
    chip.addEventListener('dragend', ()=> chip.classList.remove('dragging'));
  });

  grid.querySelectorAll('.cal-cell[data-iso]').forEach(cell=>{
    cell.addEventListener('click', (e)=>{
      if(e.target.closest('.cal-chip')) return;   // chips have their own handler
      openCardModal(board, null, null, { presetDate: cell.dataset.iso });
    });
    cell.addEventListener('dragover', (e)=>{ e.preventDefault(); cell.classList.add('drag-over'); });
    cell.addEventListener('dragleave', ()=> cell.classList.remove('drag-over'));
    cell.addEventListener('drop', (e)=>{
      e.preventDefault();
      cell.classList.remove('drag-over');
      let payload;
      try{ payload = JSON.parse(e.dataTransfer.getData('text/plain')); }catch(err){ return; }
      const newIso = cell.dataset.iso;
      const card = board.cards.find(c=>c.id===payload.id);
      if(card && payload.task && card.dueDates && card.dueDates[payload.task] !== newIso){
        card.dueDates[payload.task] = newIso;
        saveBoardCards(board);
        refreshBoard(board);
      }
    });
  });
}

function populateListFilterStatus(boardKey){
  const board = getCurrentRoom(); if(!board) return;
  const sel = document.getElementById('jigsaw-list-filter-status');
  if(!sel) return;
  // Rebuilt every render because statuses can change from the Setting page.
  const current = sel.value || 'all';
  sel.innerHTML = '<option value="all">'+t('filter.all')+'</option>' +
    board.statuses.map(s=>`<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
  sel.value = (current === 'all' || board.statuses.includes(current)) ? current : 'all';
}

// Category options differ per room, so the filter dropdown is rebuilt each render.
function populateListFilterCategory(){
  const board = getCurrentRoom(); if(!board) return;
  const sel = document.getElementById('jigsaw-list-filter-category');
  if(!sel) return;
  const wanted = board.listCategoryFilter || 'all';
  sel.innerHTML = '<option value="all">'+t('filter.all')+'</option>' +
    board.categoryOptions.map(c=>`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
  sel.value = (wanted === 'all' || board.categoryOptions.includes(wanted)) ? wanted : 'all';
}

// Sort options: the two grouping sorts plus one "<status> Date" entry per status.
function populateListSort(){
  const board = getCurrentRoom(); if(!board) return;
  const sel = document.getElementById('jigsaw-list-sort');
  if(!sel) return;
  const wanted = board.listSort || 'due';
  sel.innerHTML =
    `<option value="due">${escapeHtml(t('sort.due'))}</option>` +
    `<option value="status">${escapeHtml(t('sort.status'))}</option>` +
    `<option value="category">${escapeHtml(t('sort.category'))}</option>` +
    board.statuses.map(st=>`<option value="due:${escapeHtml(st)}">${escapeHtml(t('sort.dueOf',{s:st}))}</option>`).join('');
  const valid = ['due','status','category'].includes(wanted) ||
                (wanted.startsWith('due:') && board.statuses.includes(wanted.slice(4)));
  sel.value = valid ? wanted : 'due';
  if(!valid) board.listSort = 'due';
}

function makeListComparator(board){
  const sort = board.listSort || 'due';
  // Cards falling on the same day are always broken apart by their time.
  const byActive = (a,b)=> compareByDateTime(
    getActiveDueDate(a,board), getActiveDueTime(a,board),
    getActiveDueDate(b,board), getActiveDueTime(b,board));

  if(sort === 'status'){
    return (a,b)=>{
      const d = board.statuses.indexOf(a.status) - board.statuses.indexOf(b.status);
      return d !== 0 ? d : byActive(a,b);
    };
  }
  if(sort === 'category'){
    return (a,b)=>{
      const d = board.categoryOptions.indexOf(a.category) - board.categoryOptions.indexOf(b.category);
      return d !== 0 ? d : byActive(a,b);
    };
  }
  if(sort.startsWith('due:')){
    const st = sort.slice(4);
    return (a,b)=> compareByDateTime(
      a.dueDates && a.dueDates[st], a.dueTimes && a.dueTimes[st],
      b.dueDates && b.dueDates[st], b.dueTimes && b.dueTimes[st]);
  }
  // 'due' — the due date of each card's own current status
  return byActive;
}

// The List view's date columns are one-per-status, so the header is rebuilt
// from the current statuses rather than hardcoded in HTML.
function renderListHeader(boardKey){
  const board = getCurrentRoom(); if(!board) return;
  const eligible = getDueDateEligibleStatuses(board);
  const thead = document.getElementById('jigsaw-list-thead');
  if(!thead) return;
  thead.innerHTML = `<tr>
    <th>Topic</th><th>Current Status</th>${board.categoryOptions ? '<th>Category</th>' : ''}
    ${eligible.map(s=>`<th>${escapeHtml(s)} Date</th>`).join('')}
    <th></th>
  </tr>`;
}

function renderCardList(boardKey){
  const board = getCurrentRoom(); if(!board) return;
  const eligible = getDueDateEligibleStatuses(board);
  renderListHeader(boardKey);
  populateListFilterStatus(boardKey);
  populateListFilterCategory();
  populateListSort();
  const f = board.listFilters;
  const list = board.cards.filter(c=>{
    if(c.status === board.completeStatus) return false;
    if(f.status !== 'all' && c.status !== f.status) return false;
    if(board.categoryOptions && board.listCategoryFilter !== 'all' && c.category !== board.listCategoryFilter) return false;
    const due = getActiveDueDate(c, board);
    if(f.from && (!due || due < f.from)) return false;
    if(f.to && (!due || due > f.to)) return false;
    return true;
  }).sort(makeListComparator(board));

  const tbody = document.getElementById('jigsaw-list-tbody');
  const empty = document.getElementById('jigsaw-list-empty');

  if(list.length === 0){
    tbody.innerHTML = '';
    empty.style.display = 'block';
    document.getElementById('jigsaw-list-pagination').innerHTML = '';
    document.getElementById('jigsaw-list-pagination-top').innerHTML = '';
  }else{
    empty.style.display = 'none';
    const { items: pageItems, page, totalPages } = paginate(list, board.listPage || 1);
    board.listPage = page;
    tbody.innerHTML = pageItems.map(c=>{
      const currentColor = board.colors[c.status] || fallbackColor();
      const overdue = isCardOverdue(c, board);
      const dateCells = eligible.map(status=>{
        const raw = c.dueDates && c.dueDates[status];
        if(!raw) return `<td>-</td>`;
        const d = new Date(raw+'T00:00:00');
        const label = d.getDate().toString().padStart(2,'0')+' '+monthName(d.getMonth()+1)+' '+d.getFullYear();
        const time = (c.dueTimes && c.dueTimes[status]) || '';
        const isCurrentCol = status === c.status;
        const showOverdue = isCurrentCol && overdue;
        return `<td style="${isCurrentCol ? 'background:'+board.colors[status]+'22; font-weight:700;' : ''}">
          ${label}
          ${time ? '<span class="cell-time">'+escapeHtml(time)+'</span>' : ''}
          ${showOverdue ? '<span class="overdue-badge" style="margin-left:6px;">'+t('badge.overdue')+'</span>' : ''}
        </td>`;
      }).join('');
      return `<tr data-id="${c.id}">
        <td>${escapeHtml(c.topic)}</td>
        <td>
          <select class="card-list-status-select" style="background:${currentColor}; color:${resolveInk(currentColor, c)}; border:none; font-weight:700; font-size:11.5px;">
            ${board.statuses.map(s=>`<option value="${s}" ${s===c.status?'selected':''}>${s}</option>`).join('')}
          </select>
        </td>
        ${board.categoryOptions ? `<td>${c.category ? (()=>{ const cc = board.categoryColors[c.category] || fallbackColor();
          return `<span class="pill" style="background:${cc}; color:${resolveInk(cc, c)}">${escapeHtml(c.category)}</span>`; })() : '-'}</td>` : ''}
        ${dateCells}
        <td style="white-space:nowrap;">
          <button class="btn-icon list-card-edit" title="${t('action.edit')}">✏️</button>
          <button class="btn-icon list-card-del" title="${t('action.delete')}">🗑️</button>
        </td>
      </tr>`;
    }).join('');

    tbody.querySelectorAll('.card-list-status-select').forEach(sel=>{
      sel.addEventListener('change', (e)=>{
        const id = e.target.closest('tr').dataset.id;
        const card = board.cards.find(c=>c.id===id);
        if(card){
          card.status = e.target.value;
          saveBoardCards(board);
          refreshBoard(board);
        }
      });
    });
    tbody.querySelectorAll('.list-card-edit').forEach(btn=>{
      btn.addEventListener('click', (e)=>{
        const id = e.target.closest('tr').dataset.id;
        const card = board.cards.find(c=>c.id===id);
        if(card) openCardModal(board, card);
      });
    });
    tbody.querySelectorAll('.list-card-del').forEach(btn=>{
      btn.addEventListener('click', (e)=>{
        const id = e.target.closest('tr').dataset.id;
        // deleteCard() confirms, persists and repaints the board; the List view
        // is a board surface, so re-render it too.
        const before = board.cards.length;
        deleteCard(board, id);
        if(board.cards.length !== before) renderCardList();
      });
    });
    renderPaginationControls(['jigsaw-list-pagination-top', 'jigsaw-list-pagination'], page, totalPages, (p)=>{ board.listPage = p; renderCardList(boardKey); });
  }
}

function renderCompletedList(boardKey){
  const board = getCurrentRoom(); if(!board) return;
  const f = board.completedFilters;
  const list = board.cards.filter(c=>{
    if(c.status !== board.completeStatus) return false;
    if(f.search && !c.topic.toLowerCase().includes(f.search.toLowerCase())) return false;
    const due = getActiveDueDate(c, board);
    if(f.from && (!due || due < f.from)) return false;
    if(f.to && (!due || due > f.to)) return false;
    return true;
  }).sort((a,b)=>{
    // Most recently completed first. Blanks always sink, so this can't just be
    // a negated compareByDateTime (that would float the blanks to the top).
    const dA = getActiveDueDate(a,board), dB = getActiveDueDate(b,board);
    if(!dA && !dB) return 0;
    if(!dA) return 1;
    if(!dB) return -1;
    if(dA !== dB) return dB.localeCompare(dA);
    const tA = getActiveDueTime(a,board), tB = getActiveDueTime(b,board);
    if(!tA && !tB) return 0;
    if(!tA) return 1;
    if(!tB) return -1;
    return tB.localeCompare(tA);
  });

  const tbody = document.getElementById('jigsaw-completed-tbody');
  const empty = document.getElementById('jigsaw-completed-empty');

  if(list.length === 0){
    tbody.innerHTML = '';
    empty.style.display = 'block';
    document.getElementById('jigsaw-completed-pagination').innerHTML = '';
    document.getElementById('jigsaw-completed-pagination-top').innerHTML = '';
  }else{
    empty.style.display = 'none';
    const { items: pageItems, page, totalPages } = paginate(list, board.completedPage || 1);
    board.completedPage = page;
    tbody.innerHTML = pageItems.map(c=>{
      const color = board.colors[c.status] || fallbackColor();
      const activeDue = getActiveDueDate(c, board);
      let dueLabel = '-';
      if(activeDue){
        const d = new Date(activeDue+'T00:00:00');
        dueLabel = d.getDate().toString().padStart(2,'0')+' '+monthName(d.getMonth()+1)+' '+d.getFullYear();
      }
      return `<tr data-id="${c.id}">
        <td>${escapeHtml(c.topic)}</td>
        <td>
          <select class="completed-status-select" style="background:${color}; color:${resolveInk(color, c)}; border:none; font-weight:700; font-size:11.5px;">
            ${board.statuses.map(s=>`<option value="${s}" ${s===c.status?'selected':''}>${s}</option>`).join('')}
          </select>
        </td>
        <td>${dueLabel}</td>
      </tr>`;
    }).join('');

    tbody.querySelectorAll('.completed-status-select').forEach(sel=>{
      sel.addEventListener('change', (e)=>{
        const id = e.target.closest('tr').dataset.id;
        const card = board.cards.find(c=>c.id===id);
        if(card){
          card.status = e.target.value;
          saveBoardCards(board);
          refreshBoard(board);
        }
      });
    });
    renderPaginationControls(['jigsaw-completed-pagination-top', 'jigsaw-completed-pagination'], page, totalPages, (p)=>{ board.completedPage = p; renderCompletedList(boardKey); });
  }
}

function refreshBoard(board){
  renderKanban(board);
  renderCalendar(board);
  renderCardList(board.key);
  renderCompletedList(board.key);
}

/* ============================================================
   CARD MODAL
   ============================================================ */
function renderCardDueDatesList(board, card, presetDate){
  const container = document.getElementById('cardDueDatesList');
  const eligible = getDueDateEligibleStatuses(board);
  container.innerHTML = eligible.map(status=>{
    const color = board.colors[status] || fallbackColor();
    const isComplete = status === board.completeStatus;
    // New cards created by clicking a calendar day get that day as their
    // (mandatory) completed-status due date.
    let value = '';
    if(card && card.dueDates) value = card.dueDates[status] || '';
    else if(!card && isComplete && presetDate) value = presetDate;
    const timeValue = (card && card.dueTimes) ? (card.dueTimes[status] || '') : '';
    return `<div class="card-duedate-row" data-status="${escapeHtml(status)}">
      <div class="cdr-label">
        <span class="cdr-dot" style="background:${color}"></span>
        ${escapeHtml(status)} ${isComplete ? '<span class="cdr-required">'+t('card.required')+'</span>' : ''}
      </div>
      <input type="date" class="cdr-input" data-status="${escapeHtml(status)}" value="${value}">
      <input type="time" class="cdr-time" data-status="${escapeHtml(status)}" value="${timeValue}" title="${escapeHtml(t('card.timeTitle'))}">
    </div>`;
  }).join('');
}

let cardPresetDate = null;   // remembered so switching room re-applies it
let cardColorMode = 'category';
let cardTextMode = 'default';
let cardNotifyMode = 'default';
let cardNotifyDays = 1;
let cardNotifyHours = 5;

function updateCardNotifyUI(){
  document.querySelectorAll('.notify-mode-btn').forEach(b=>{
    b.classList.toggle('active', b.dataset.notifymode === cardNotifyMode);
  });
  document.querySelectorAll('.card-notify-days-btn').forEach(b=>{
    b.classList.toggle('active', parseInt(b.dataset.notifydays,10) === cardNotifyDays);
  });
  document.querySelectorAll('.card-notify-hours-btn').forEach(b=>{
    b.classList.toggle('active', parseInt(b.dataset.notifyhours,10) === cardNotifyHours);
  });
  const custom = document.getElementById('cardNotifyCustom');
  if(custom) custom.style.display = (cardNotifyMode === 'custom') ? 'block' : 'none';
  const hint = document.getElementById('cardNotifyHint');
  if(hint){
    const rule = (cardNotifyMode === 'custom')
      ? { days:cardNotifyDays, hours:cardNotifyHours }
      : notifySettings;
    hint.textContent = t('card.notify.hint', { d:rule.days, h:rule.hours });
  }
}

function updateCardColorModeUI(){
  // Scoped: the text buttons share .color-mode-btn for styling, and a global
  // query would strip their .active (they carry no data-colormode).
  document.querySelectorAll('#cardColorField .color-mode-btn').forEach(b=>{
    b.classList.toggle('active', b.dataset.colormode === cardColorMode);
  });
  const wrap = document.getElementById('cardCustomColorWrap');
  if(wrap) wrap.style.display = (cardColorMode === 'custom') ? 'flex' : 'none';
}
function setCardColorMode(mode){
  cardColorMode = ['category','status','custom'].includes(mode) ? mode : 'category';
  updateCardColorModeUI();
}
function setCardTextMode(mode){
  cardTextMode = (mode === 'custom') ? 'custom' : 'default';
  updateCardTextModeUI();
}
function updateCardTextModeUI(){
  document.querySelectorAll('#cardTextColorField .text-mode-btn').forEach(b=>{
    b.classList.toggle('active', b.dataset.textmode === cardTextMode);
  });
  const wrap = document.getElementById('cardTextColorWrap');
  if(wrap) wrap.style.display = (cardTextMode === 'custom') ? 'flex' : 'none';
  updateCardTextColorHint();
}
// Say the ratio out loud rather than quietly fixing the colour.
function updateCardTextColorHint(){
  const hint = document.getElementById('cardTextColorHint');
  if(!hint) return;
  if(cardTextMode !== 'custom'){ hint.textContent = ''; return; }
  const board = getCurrentRoom();
  const ink = document.getElementById('cardTextColor').value;
  const status = document.getElementById('cardStatus');
  const bg = (board && status && board.colors[status.value]) || fallbackColor();
  const r = contrast(bg, ink);
  hint.textContent = t('card.textColor.hint', { r: r.toFixed(2) }) + (r < 4.5 ? ' — ' + t('card.textColor.low') : '');
  hint.style.color = r < 4.5 ? 'var(--c-danger)' : 'var(--c-muted)';
}

// Status / Category / due-date rows all come from the room, so they're rebuilt
// whenever the room behind the modal changes.
function fillCardModalRoomFields(board, card, presetStatus, presetDate){
  document.getElementById('cardBoard').value = board.key;

  const statusSel = document.getElementById('cardStatus');
  statusSel.innerHTML = board.statuses.map(s=>`<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
  statusSel.value = card ? card.status : (presetStatus || board.statuses[0]);

  const categoryField = document.getElementById('cardCategoryField');
  const categorySel = document.getElementById('cardCategory');
  if(board.categoryOptions && board.categoryOptions.length){
    categoryField.style.display = 'block';
    categorySel.innerHTML = board.categoryOptions.map(c=>`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    categorySel.value = (card && board.categoryOptions.includes(card.category)) ? card.category : board.categoryOptions[0];
  }else{
    categoryField.style.display = 'none';
  }

  renderCardDueDatesList(board, card, presetDate);
}

// opts: { presetDate:'YYYY-MM-DD', allowRoomChange:true }  — allowRoomChange is
// used by the Main Calendar, where a new card has to pick its owning room.
function openCardModal(board, card, presetStatus, opts){
  opts = opts || {};
  cardEditing = card ? { boardKey: board.key, id: card.id } : { boardKey: board.key, id: null };
  cardPresetDate = card ? null : (opts.presetDate || null);

  document.getElementById('cardModalTitle').textContent = card ? t('card.edit') : t('card.add');
  document.getElementById('cardId').value = card ? card.id : '';
  document.getElementById('cardTopic').value = card ? card.topic : '';
  document.getElementById('cardDetails').value = card ? (card.details || '') : '';

  cardColorMode = card ? (card.colorMode || 'category') : 'category';
  cardTextMode = (card && card.textMode === 'custom') ? 'custom' : 'default';
  const textInput = document.getElementById('cardTextColor');
  if(textInput) textInput.value = (card && card.textColor) || '#FFFFFF';
  const customInput = document.getElementById('cardCustomColor');
  if(customInput) customInput.value = (card && card.customColor) ? card.customColor : '#FB7562';
  updateCardColorModeUI();
  updateCardTextModeUI();   // must run per open: the state is module-level and sticks

  const rule = cardNotifyRule(card);
  cardNotifyMode  = rule.custom ? 'custom' : 'default';
  cardNotifyDays  = rule.days;
  cardNotifyHours = rule.hours;
  updateCardNotifyUI();

  // Room picker: only when creating from the Main Calendar and more than one room exists.
  const roomField = document.getElementById('cardRoomField');
  const roomSel = document.getElementById('cardRoom');
  const showRoomPicker = !!opts.allowRoomChange && !card && rooms.length > 1;
  if(roomField){
    roomField.style.display = showRoomPicker ? 'block' : 'none';
    if(showRoomPicker){
      roomSel.innerHTML = rooms.map(r=>`<option value="${r.id}">${escapeHtml(roomLabel(r))}</option>`).join('');
      roomSel.value = board.id;
    }
  }

  fillCardModalRoomFields(board, card, presetStatus, cardPresetDate);


  document.getElementById('cardModalOverlay').classList.add('show');
}
function closeCardModal(){
  document.getElementById('cardModalOverlay').classList.remove('show');
}

// A card may belong to a room that isn't the one on screen (Main Calendar),
// so repaint only the surfaces that actually show it.
function refreshAfterCardChange(board){
  refreshIfVisible(board);
  if(currentView && currentView.type === 'home') renderHomePage();
  if(currentView && currentView.type === 'maincal') renderMainCalendar();
  if(currentView && currentView.type === 'notify') renderNotificationPage();
  renderSidebar();   // the Notification badge counts across every room
}

function saveCardModal(){
  const boardKey = document.getElementById('cardBoard').value;
  const board = BOARDS[boardKey] || getCurrentRoom(); if(!board) return;
  const topic = document.getElementById('cardTopic').value.trim();
  const details = document.getElementById('cardDetails').value.trim();
  const status = document.getElementById('cardStatus').value;

  if(!topic){ alert(t('alert.needTopic')); return; }

  const dueDates = {};
  document.querySelectorAll('#cardDueDatesList .cdr-input').forEach(inp=>{
    if(inp.value) dueDates[inp.dataset.status] = inp.value;
  });
  // A time without a date has nothing to attach to, so it's dropped.
  const dueTimes = {};
  document.querySelectorAll('#cardDueDatesList .cdr-time').forEach(inp=>{
    if(inp.value && dueDates[inp.dataset.status]) dueTimes[inp.dataset.status] = inp.value;
  });

  if(!dueDates[board.completeStatus]){
    alert(t('alert.needCompleteDue',{s:board.completeStatus}));
    return;
  }

  const id = cardEditing.id || cardUid();
  const cardData = { id, topic, details, status, dueDates, dueTimes, colorMode: cardColorMode };
  if(cardColorMode === 'custom'){
    cardData.customColor = document.getElementById('cardCustomColor').value;
  }
  // "default" means the field is absent, so the app-wide setting keeps applying.
  if(cardTextMode === 'custom'){
    cardData.textMode = 'custom';
    cardData.textColor = document.getElementById('cardTextColor').value.toUpperCase();
  }
  // Only an explicit override is stored; "default" means "no notify field".
  if(cardNotifyMode === 'custom'){
    cardData.notify = { mode:'custom', days:cardNotifyDays, hours:cardNotifyHours };
  }
  if(board.categoryOptions){
    cardData.category = document.getElementById('cardCategory').value;
  }

  if(cardEditing.id){
    board.cards = board.cards.map(c=> c.id === id ? cardData : c);
  }else{
    board.cards.push(cardData);
  }
  saveBoardCards(board);
  closeCardModal();
  refreshAfterCardChange(board);
}

function deleteCard(board, id){
  if(!confirm(t('confirm.deleteCard'))) return;
  board.cards = board.cards.filter(c=>c.id!==id);
  saveBoardCards(board);
  refreshAfterCardChange(board);
}

/* ============================================================
   PAGE / VIEW SWITCHING
   ============================================================ */
function switchView(boardKey, view){
  document.querySelectorAll(`.view-tab-btn[data-board="jigsaw"]`).forEach(b=>{
    b.classList.toggle('active', b.dataset.view === view);
  });
  document.getElementById('jigsaw-view-board').style.display = view==='board' ? 'block':'none';
  document.getElementById('jigsaw-view-list').style.display = view==='list' ? 'block':'none';
  document.getElementById('jigsaw-view-completed').style.display = view==='completed' ? 'block':'none';
  if(view==='list') renderCardList(boardKey);
  if(view==='completed') renderCompletedList(boardKey);
}

/* ============================================================
   NAVIGATION — the sidebar is rendered from `rooms`:
     Main Calendar → Note (global) → [rooms, each with Task /
     Calendar / Note] → Setting.
   currentView describes what is on screen.
   ============================================================ */
let currentView = { type:'maincal' };
let mainCalDate = zoneTodayPointer();

const ALL_PAGES = ['page-home','page-maincal','page-globalnote','page-notify','page-jigsawdiary','page-calendar','page-jigsawnotes','page-interface','page-setting'];
function showOnlyPage(pageId){
  ALL_PAGES.forEach(p=>{
    const el = document.getElementById(p);
    if(el) el.style.display = (p===pageId) ? 'block' : 'none';
  });
}

function roomNavKey(view){
  if(view.type==='room') return view.roomId + ':' + view.page;
  if(view.type==='module') return 'mod:' + view.moduleId;
  return view.type;
}

function renderSidebar(){
  const nav = document.getElementById('sidebarNav');
  if(!nav) return;
  const activeKey = roomNavKey(currentView);
  let html = '';
  html += `<div class="nav-item ${activeKey==='home'?'active':''}" data-nav="home"><span class="dot"></span><span class="label">${t('nav.home')}</span></div>`;
  html += `<div class="nav-item ${activeKey==='maincal'?'active':''}" data-nav="maincal"><span class="dot"></span><span class="label">${t('nav.maincal')}</span></div>`;
  html += `<div class="nav-item ${activeKey==='globalnote'?'active':''}" data-nav="globalnote"><span class="dot"></span><span class="label">${t('nav.globalnote')}</span></div>`;
  const notifyCount = collectNotifications().length;
  const badge = badgeColors();
  html += `<div class="nav-item ${activeKey==='notify'?'active':''}" data-nav="notify"><span class="dot"></span><span class="label">${t('nav.notify')}</span>${notifyCount ? `<span class="nav-badge" style="background:${badge.bg}; color:${badge.ink}">${notifyCount}</span>` : ''}</div>`;
  html += `<div class="nav-sep"></div>`;
  rooms.forEach(r=>{
    const isCurrent = currentView.type==='room' && currentView.roomId===r.id;
    html += `<div class="nav-room ${isCurrent?'open':''}">
      <div class="nav-room-head ${isCurrent?'active':''}" data-nav="room" data-room="${r.id}" data-page="task">
        <span class="nav-room-caret">${isCurrent?'▾':'▸'}</span>
        <span class="nav-room-name">${escapeHtml(roomLabel(r))}</span>
      </div>
      <div class="nav-room-sub" style="display:${isCurrent?'block':'none'}">
        <div class="nav-subitem ${activeKey===r.id+':task'?'active':''}"     data-nav="room" data-room="${r.id}" data-page="task">${t('nav.task')}</div>
        <div class="nav-subitem ${activeKey===r.id+':calendar'?'active':''}" data-nav="room" data-room="${r.id}" data-page="calendar">${t('nav.calendar')}</div>
        <div class="nav-subitem ${activeKey===r.id+':note'?'active':''}"     data-nav="room" data-room="${r.id}" data-page="note">${t('nav.note')}</div>
      </div>
    </div>`;
  });
  html += `<div class="nav-sep"></div>`;
  // Modules form their own block between the rooms and Interface/Setting, fenced
  // by a separator on each side — but only when at least one module is present,
  // so the Base App doesn't show an empty gap with a stray rule.
  const navModules = MODULES.filter(m=> m.pageId);
  if(navModules.length){
    navModules.forEach(m=>{
      html += `<div class="nav-item ${activeKey===('mod:'+m.id)?'active':''}" data-nav="module" data-module="${m.id}"><span class="dot"></span><span class="label">${escapeHtml(moduleNavLabel(m))}</span></div>`;
    });
    html += `<div class="nav-sep"></div>`;
  }
  html += `<div class="nav-item ${activeKey==='interface'?'active':''}" data-nav="interface"><span class="dot"></span><span class="label">${t('nav.interface')}</span></div>`;
  html += `<div class="nav-item ${activeKey==='setting'?'active':''}" data-nav="setting"><span class="dot"></span><span class="label">${t('nav.setting')}</span></div>`;
  nav.innerHTML = html;

  nav.querySelectorAll('[data-nav]').forEach(el=>{
    el.addEventListener('click', ()=>{
      const type = el.dataset.nav;
      if(type==='room'){
        navigateTo({ type:'room', roomId: el.dataset.room, page: el.dataset.page });
      }else if(type==='module'){
        navigateTo({ type:'module', moduleId: el.dataset.module });
      }else{
        navigateTo({ type });
      }
    });
  });
}

function navigateTo(view){
  currentView = view;
  if(view.type==='home'){
    showOnlyPage('page-home');
    renderHomePage();
    renderSidebar();
    return;
  }
  if(view.type==='room'){
    if(BOARDS[view.roomId]) currentRoomId = view.roomId;
    const room = getCurrentRoom();
    if(view.page==='calendar'){
      showOnlyPage('page-calendar');
      if(room) renderCalendar(room);
    }else if(view.page==='note'){
      showOnlyPage('page-jigsawnotes');
      renderNotesList('room');
    }else{ // task
      showOnlyPage('page-jigsawdiary');
      if(room) refreshBoard(room);
    }
  }else if(view.type==='maincal'){
    showOnlyPage('page-maincal');
    renderMainCalendar();
  }else if(view.type==='globalnote'){
    showOnlyPage('page-globalnote');
    renderNotesList('global');
  }else if(view.type==='notify'){
    showOnlyPage('page-notify');
    renderNotificationPage();
  }else if(view.type==='interface'){
    showOnlyPage('page-interface');
    renderInterfacePage();
  }else if(view.type==='module'){
    const m = getModule(view.moduleId);
    if(m && m.pageId){
      showOnlyPage(m.pageId);
      if(typeof m.render === 'function'){
        try{ m.render(); }
        catch(e){ logAppError('module render ล้มเหลว: ' + m.id, e); }
      }
    }else{
      // Module unregistered (build without it) — fall back rather than blank.
      showOnlyPage('page-home');
      renderHomePage();
    }
  }else if(view.type==='setting'){
    showOnlyPage('page-setting');
    showSettingTab(settingTab);
    renderInkSetting();
    renderStorageBar();
    renderThemeSetting();
    renderThemeCustomEditor();
    renderTimezoneSetting();
    renderSettingLogoPreview();
    renderRoomsEditor();
    refreshSettingEditors();
    renderNotifySetting();
  }
  renderSidebar();
}

/* ---- Main Calendar: aggregates Task instances from every room ---- */
function renderMainCalendar(){
  const label = document.getElementById('maincal-cal-label');
  const grid = document.getElementById('maincal-calendar');
  if(!grid) return;
  const y = mainCalDate.getFullYear();
  const m = mainCalDate.getMonth();
  label.textContent = `${monthName(m+1)} ${y}`;

  const todayIso = localIso();
  const cells = getMonthMatrix(mainCalDate);

  // Gather instances from all rooms, tagged with their owning room.
  const instances = [];
  rooms.forEach(room=>{
    getCardTaskInstances(room).forEach(inst=>{
      instances.push({ ...inst, roomId: room.id, roomName: roomLabel(room), color: chipColor(inst, room) });
    });
  });

  grid.innerHTML = cells.map(cell=>{
    if(!cell) return `<div class="cal-cell empty"></div>`;
    const dayInstances = sortDayInstances(instances.filter(inst=> inst.date === cell.iso));
    const isToday = cell.iso === todayIso;
    return `<div class="cal-cell ${isToday?'today':''}" data-iso="${cell.iso}">
      <div class="cal-daynum">${cell.day}</div>
      <div class="cal-cell-chips">
      ${dayInstances.map(inst=>`
        <div class="cal-chip ${inst.overdue?'overdue':''}" draggable="true" style="background:${inst.color}; color:${resolveInk(inst.color, inst)}" data-id="${inst.cardId}" data-room="${inst.roomId}" data-task="${escapeHtml(inst.task)}" title="[${escapeHtml(inst.roomName)}] ${escapeHtml(inst.topic)} — ${t('chip.task')} ${escapeHtml(inst.task)} — Current Status: ${escapeHtml(inst.currentStatus)}${inst.overdue?' — '+t('chip.overdue'):''}">
          <div class="cal-chip-room">${escapeHtml(inst.roomName)}</div>
          <div class="cal-chip-topic">${inst.time ? '<span class="cal-chip-time">'+escapeHtml(inst.time)+'</span> ' : ''}${escapeHtml(inst.topic)}</div>
          <div class="cal-chip-status-row"><span class="cal-chip-status">${t('chip.task')} ${escapeHtml(inst.task)}</span></div>
          <div class="cal-chip-status-row">
            <span class="cal-chip-status">${t('chip.current')} ${escapeHtml(inst.currentStatus)}</span>
            ${inst.overdue ? '<span class="cal-chip-overdue-badge">'+t('chip.overdue')+'</span>' : ''}
          </div>
        </div>`).join('')}
      </div>
    </div>`;
  }).join('');

  // Click a chip → jump into that room's card modal. Drag it → move its due date.
  grid.querySelectorAll('.cal-chip').forEach(chip=>{
    chip.addEventListener('click', ()=>{
      const b = BOARDS[chip.dataset.room];
      if(!b) return;
      const card = b.cards.find(c=>c.id===chip.dataset.id);
      if(card) openCardModal(b, card);   // don't silently switch the current room
    });
    chip.addEventListener('dragstart', (e)=>{
      // roomId travels with the payload — chips here come from different rooms.
      e.dataTransfer.setData('text/plain', JSON.stringify({ id: chip.dataset.id, task: chip.dataset.task, roomId: chip.dataset.room }));
      e.dataTransfer.effectAllowed = 'move';
      chip.classList.add('dragging');
    });
    chip.addEventListener('dragend', ()=> chip.classList.remove('dragging'));
  });

  // Click the empty part of a day → create a card on that date. The modal shows
  // a Room picker because the Main Calendar spans every room.
  grid.querySelectorAll('.cal-cell[data-iso]').forEach(cell=>{
    cell.addEventListener('click', (e)=>{
      if(e.target.closest('.cal-chip')) return;
      const room = getCurrentRoom() || rooms[0];
      if(!room) return;
      openCardModal(room, null, null, { presetDate: cell.dataset.iso, allowRoomChange: true });
    });
    cell.addEventListener('dragover', (e)=>{ e.preventDefault(); e.dataTransfer.dropEffect='move'; cell.classList.add('drag-over'); });
    cell.addEventListener('dragleave', ()=> cell.classList.remove('drag-over'));
    cell.addEventListener('drop', (e)=>{
      e.preventDefault();
      cell.classList.remove('drag-over');
      let payload;
      try{ payload = JSON.parse(e.dataTransfer.getData('text/plain')); }catch(err){ return; }
      const room = BOARDS[payload.roomId];
      if(!room) return;
      const card = room.cards.find(c=>c.id===payload.id);
      const newIso = cell.dataset.iso;
      if(card && payload.task && card.dueDates && card.dueDates[payload.task] !== newIso){
        card.dueDates[payload.task] = newIso;
        saveRooms();
        refreshIfVisible(room);      // the room's own pages, if that room is open
        renderMainCalendar();
      }
    });
  });
}

// Called by the auth layer once the app becomes visible.
/* ============================================================
   MODULE REGISTRY

   A module is an optional feature (accounting, etc.) that lives in its own
   file and hangs itself onto the app through registerModule(). The Base App
   has no knowledge of any specific module — it only walks whatever has
   registered. Ship a build without a module by not including its <script>;
   the array stays empty and every hook below is a no-op. There is no on/off
   flag to flip and nothing to comment out.

   A module object:
     id       unique string, also its storage-key prefix
     navLabel { th, en }   sidebar label (falls back to id)
     pageId   'page-<id>'  the <div class="page"> it owns
     mount(container)      build the page DOM once (optional)
     render()              repaint on open (optional)
     onInit()              async setup at boot, e.g. warm a cache (optional)
     backup { export(), import(data) }   JSON hooks (optional)

   Modules reach storage through the async Store face, never localStorage —
   so the Firebase swap reaches them for free.
   ============================================================ */
const MODULES = [];

function registerModule(mod){
  if(!mod || !mod.id){ logAppError('registerModule: ไม่มี id', null); return; }
  if(MODULES.some(m=> m.id === mod.id)){ logAppError('registerModule: id ซ้ำ ' + mod.id, null); return; }
  MODULES.push(mod);
}
function getModule(id){ return MODULES.find(m=> m.id === id) || null; }

// app.js is an ES module, so a module file in its own <script> can't see these
// through scope. Expose the small surface a module needs on window. Everything
// else (Store internals, render pipeline) stays private.
window.registerModule = registerModule;
window.getModule = getModule;
window.escapeHtml = escapeHtml;
window.Store = Store;
window.localIso = localIso;                 // today/any date → YYYY-MM-DD in app zone
window.zoneTodayPointer = zoneTodayPointer; // a Date pointing at "today" in app zone
window.monthName = monthName;               // localized month label
window.appLang = ()=> currentLang;          // read current language
window.renderSidebar = renderSidebar;       // module can refresh the badge after posting
window.navigateToView = (v)=> navigateTo(v);
window.downloadFile = downloadFile;         // module CSV/JSON export
window.t = (k,vars)=> t(k,vars);            // module can localize its Interface box
function moduleByPage(pageId){ return MODULES.find(m=> m.pageId === pageId) || null; }
function moduleNavLabel(mod){
  const l = mod.navLabel;
  if(!l) return mod.id;
  return (currentLang === 'en' ? l.en : l.th) || l.th || l.en || mod.id;
}

// Module i18n: kept separate from the core I18N object so a module ships its
// own strings in its own file. moduleI18n(id) returns a t()-like reader that
// follows the app's current language.
const MODULE_I18N = {};
function registerModuleI18n(id, dict){
  MODULE_I18N[id] = dict || {};
}
window.registerModuleI18n = registerModuleI18n;
window.moduleI18n = (id)=> moduleI18n(id);
// A module calls this after mutating its own data to repaint its page.
window.getModuleRender = (id)=>{
  const m = getModule(id);
  return (m && typeof m.render === 'function') ? ()=> m.render() : ()=>{};
};
function moduleI18n(id){
  return (key)=>{
    const d = MODULE_I18N[id];
    if(!d) return key;
    const lang = (currentLang === 'en') ? d.en : d.th;
    return (lang && lang[key]) || (d.th && d.th[key]) || key;
  };
}
// A module page repaints on language switch like any core page.
function renderActiveModuleOnLangChange(){
  if(currentView && currentView.type === 'module'){
    const m = getModule(currentView.moduleId);
    if(m && typeof m.render === 'function'){
      try{ m.render(); }catch(e){ logAppError('module render (lang) ล้มเหลว: ' + m.id, e); }
    }
  }
}

// JSON export asks each module for a blob under its id. Modules that don't
// implement backup contribute nothing.
function collectModuleBackups(){
  const out = {};
  MODULES.forEach(m=>{
    if(!m.backup || typeof m.backup.export !== 'function') return;
    try{ out[m.id] = m.backup.export(); }
    catch(e){ logAppError('module backup export ล้มเหลว: ' + m.id, e); }
  });
  return out;
}
// On import, hand each registered module its own slice. A slice whose module
// isn't loaded in this build is skipped, not an error — importing a full
// backup into the Base App must not fail just because it carries module data.
function applyModuleBackups(modData){
  if(!modData || typeof modData !== 'object') return;
  MODULES.forEach(m=>{
    if(!m.backup || typeof m.backup.import !== 'function') return;
    if(!(m.id in modData)) return;
    try{ m.backup.import(modData[m.id]); }
    catch(e){ logAppError('module backup import ล้มเหลว: ' + m.id, e); }
  });
}

// Called once at boot, after core data is loaded. A module can warm its own
// Store-backed state here. Failure in one module must not sink the app.
async function initModules(){
  for(const m of MODULES){
    if(typeof m.onInit !== 'function') continue;
    try{ await m.onInit(); }
    catch(e){ logAppError('module onInit ล้มเหลว: ' + m.id, e); }
  }
}
// Build each module's page DOM once. The host page div is created here if the
// module didn't ship its own markup, so index.html stays module-free.
function mountModulePages(){
  // Module pages must live inside .main (the column beside the sidebar), the
  // same parent as every built-in page. Appending to #jigsawRoot instead drops
  // them outside the layout — the page renders but sits under the sidebar,
  // invisibly, which reads as a blank screen.
  const root = document.querySelector('#jigsawRoot .main')
            || document.getElementById('jigsawRoot')
            || document.body;
  MODULES.forEach(m=>{
    if(!m.pageId) return;
    let page = document.getElementById(m.pageId);
    if(!page){
      page = document.createElement('div');
      page.id = m.pageId;
      page.className = 'page';
      page.style.display = 'none';
      root.appendChild(page);
    }
    if(!ALL_PAGES.includes(m.pageId)) ALL_PAGES.push(m.pageId);
    if(typeof m.mount === 'function'){
      try{ m.mount(page); }
      catch(e){ logAppError('module mount ล้มเหลว: ' + m.id, e); }
    }
  });
}

function onJigsawRootShown(){
  navigateTo({ type:'home' });
}
window.onJigsawRootShown = onJigsawRootShown;

/* ============================================================
   INIT
   ============================================================ */
document.addEventListener('DOMContentLoaded', async ()=>{
  // Pre-login paint: the login screen shows BEFORE sign-in (and before the
  // Firestore cache hydrates), so paint theme + logo + language now from the
  // localStorage mirror. Re-applied below after hydrate in case Firestore has
  // newer values (e.g. changed on another device).
  try{
    currentLang = loadLang();
    applyStaticI18n();
    updateLangToggleUI();
    themeMode = loadThemeMode();
    customTheme().seeds = loadCustomSeeds();
    inkSettings = loadInkSettings();
    applyTheme(loadThemeId());
    applyLogo();
    updateLogoStyleToggleUI();
  }catch(e){ /* non-fatal — everything is re-applied after hydrate */ }

  // Wait for the data layer (Firestore cache) to hydrate before any Store read.
  if(window.__storeReady) await window.__storeReady;
  currentLang = loadLang();
  applyStaticI18n();
  updateLangToggleUI();
  applyLogo();
  updateLogoStyleToggleUI();
  await authReadyPromise;

  // Load rooms + global notes, build the BOARDS map, render the sidebar.
  rooms = loadRooms();
  if(strippedLegacyImages) saveRooms();   // old card images: reclaim the space now, not on the next edit
  rebuildBoards();
  globalNotes = loadGlobalNotes();
  customTheme().seeds = loadCustomSeeds();
  inkSettings = loadInkSettings();
  themeMode = loadThemeMode();
  applyTheme(loadThemeId());   // before the first paint, so nothing flashes
  appTimezone = loadTimezone();
  notifySettings = loadNotifySettings();
  homeSettings = loadHomeSettings();
  mountModulePages();       // build any module pages before the first navigate
  await initModules();      // let modules warm their own Store-backed state
  renderSidebar();
  navigateTo({ type:'home' });

  // --- error badge ---
  document.getElementById('errorBadge').addEventListener('click', (e)=>{
    if(e.target.id === 'errorBadgeClear') return;
    const panel = document.getElementById('errorBadgePanel');
    panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
  });
  document.getElementById('errorBadgeClear').addEventListener('click', (e)=>{
    e.stopPropagation();
    errorLog = [];
    renderErrorBadge();
  });

  // --- board view tabs (room Task page) ---
  document.querySelectorAll('.view-tab-btn').forEach(btn=>{
    btn.addEventListener('click', ()=> switchView(btn.dataset.board, btn.dataset.view));
  });

  // --- list filters (current room → List view) ---
  document.querySelectorAll('.list-filter-status').forEach(sel=>{
    sel.addEventListener('change', (e)=>{
      const b = getCurrentRoom(); if(!b) return;
      b.listFilters.status = e.target.value; b.listPage = 1; renderCardList();
    });
  });
  document.querySelectorAll('.list-filter-from').forEach(inp=>{
    inp.addEventListener('change', (e)=>{
      const b = getCurrentRoom(); if(!b) return;
      b.listFilters.from = e.target.value; b.listPage = 1; renderCardList();
    });
  });
  document.querySelectorAll('.list-filter-to').forEach(inp=>{
    inp.addEventListener('change', (e)=>{
      const b = getCurrentRoom(); if(!b) return;
      b.listFilters.to = e.target.value; b.listPage = 1; renderCardList();
    });
  });
  document.querySelectorAll('.list-filter-clear').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const b = getCurrentRoom(); if(!b) return;
      b.listFilters = { status:'all', from:'', to:'' };
      b.listCategoryFilter = 'all';
      b.listPage = 1;
      renderCardList();
    });
  });

  // --- category filter (current room → List view). Options are rebuilt
  //     per room inside renderCardList; here we only wire the change. ---
  const catSel = document.getElementById('jigsaw-list-filter-category');
  if(catSel){
    catSel.addEventListener('change', (e)=>{
      const b = getCurrentRoom(); if(!b) return;
      b.listCategoryFilter = e.target.value; b.listPage = 1; renderCardList();
    });
  }

  // --- list sort (current room) ---
  const sortSel = document.getElementById('jigsaw-list-sort');
  if(sortSel){
    sortSel.addEventListener('change', (e)=>{
      const b = getCurrentRoom(); if(!b) return;
      b.listSort = e.target.value; b.listPage = 1; renderCardList();
    });
  }

  // --- completed filters ---
  const compSearch = document.getElementById('jigsaw-completed-search');
  if(compSearch){
    compSearch.addEventListener('input', (e)=>{ const b=getCurrentRoom(); if(!b)return; b.completedFilters.search=e.target.value; b.completedPage=1; renderCompletedList(); });
    document.getElementById('jigsaw-completed-from').addEventListener('change', (e)=>{ const b=getCurrentRoom(); if(!b)return; b.completedFilters.from=e.target.value; b.completedPage=1; renderCompletedList(); });
    document.getElementById('jigsaw-completed-to').addEventListener('change', (e)=>{ const b=getCurrentRoom(); if(!b)return; b.completedFilters.to=e.target.value; b.completedPage=1; renderCompletedList(); });
    document.getElementById('jigsaw-completed-clear').addEventListener('click', ()=>{ const b=getCurrentRoom(); if(!b)return; b.completedFilters={search:'',from:'',to:''}; b.completedPage=1; document.getElementById('jigsaw-completed-search').value=''; document.getElementById('jigsaw-completed-from').value=''; document.getElementById('jigsaw-completed-to').value=''; renderCompletedList(); });
  }

  // --- add-card button (current room) ---
  document.querySelectorAll('[data-action="add"]').forEach(btn=>{
    btn.addEventListener('click', ()=>{ const b=getCurrentRoom(); if(b) openCardModal(b, null); });
  });

  // --- kanban click (add-in-column / edit / delete) ---
  const kb = document.getElementById('jigsaw-kanban');
  if(kb){
    kb.addEventListener('click', (e)=>{
      const addBtn = e.target.closest('.kcol-add');
      if(addBtn){ const b = BOARDS[addBtn.dataset.board] || getCurrentRoom(); if(b) openCardModal(b, null, addBtn.dataset.status); return; }
      const delBtn = e.target.closest('.kcard-del');
      const cardEl = e.target.closest('.kcard');
      if(!cardEl) return;
      const b = BOARDS[cardEl.dataset.board] || getCurrentRoom(); if(!b) return;
      const card = b.cards.find(c=>c.id===cardEl.dataset.id);
      if(!card) return;
      if(delBtn) deleteCard(b, card.id); else openCardModal(b, card);
    });
  }

  // --- room calendar nav ---
  document.querySelectorAll('#page-calendar .cal-nav').forEach(btn=>{
    if(!btn.dataset.dir) return;
    btn.addEventListener('click', ()=>{
      const b = getCurrentRoom(); if(!b) return;
      const dir = parseInt(btn.dataset.dir,10);
      b.calDate = new Date(b.calDate.getFullYear(), b.calDate.getMonth() + dir, 1);
      renderCalendar(b);
    });
  });
  document.querySelectorAll('#page-calendar .cal-today').forEach(btn=>{
    btn.addEventListener('click', ()=>{ const b=getCurrentRoom(); if(!b)return; b.calDate=zoneTodayPointer(); renderCalendar(b); });
  });

  // --- main calendar nav ---
  document.querySelectorAll('#page-maincal .cal-nav').forEach(btn=>{
    if(!btn.dataset.dir) return;
    btn.addEventListener('click', ()=>{
      const dir = parseInt(btn.dataset.dir,10);
      mainCalDate = new Date(mainCalDate.getFullYear(), mainCalDate.getMonth() + dir, 1);
      renderMainCalendar();
    });
  });
  document.querySelectorAll('#page-maincal .cal-today').forEach(btn=>{
    btn.addEventListener('click', ()=>{ mainCalDate = zoneTodayPointer(); renderMainCalendar(); });
  });

  // --- card modal ---
  document.getElementById('cardModalClose').addEventListener('click', closeCardModal);
  document.getElementById('cardBtnCancel').addEventListener('click', closeCardModal);
  document.getElementById('cardBtnSave').addEventListener('click', (e)=> withButtonLoading(e.target, t('btn.saving'), saveCardModal));
  document.getElementById('cardModalOverlay').addEventListener('click', (e)=>{ if(e.target.id==='cardModalOverlay') closeCardModal(); });

  // --- card modal: calendar colour mode ---
  document.querySelectorAll('#cardTextColorField .text-mode-btn').forEach(btn=>{
    btn.addEventListener('click', ()=> setCardTextMode(btn.dataset.textmode));
  });
  const cardTextColorEl = document.getElementById('cardTextColor');
  if(cardTextColorEl) cardTextColorEl.addEventListener('input', updateCardTextColorHint);
  const cardStatusEl = document.getElementById('cardStatus');
  if(cardStatusEl) cardStatusEl.addEventListener('change', updateCardTextColorHint);

  document.querySelectorAll('#cardColorField .color-mode-btn').forEach(btn=>{
    btn.addEventListener('click', ()=> setCardColorMode(btn.dataset.colormode));
  });

  // Switching room rebuilds Status / Category / due-date rows for that room,
  // keeping whatever the user already typed into Topic / Details.
  const cardRoomSel = document.getElementById('cardRoom');
  if(cardRoomSel){
    cardRoomSel.addEventListener('change', (e)=>{
      const room = BOARDS[e.target.value]; if(!room) return;
      cardEditing = { boardKey: room.key, id: null };
      fillCardModalRoomFields(room, null, null, cardPresetDate);
    });
  }


  // --- note modal ---
  const btnAddNote = document.getElementById('btnAddNote');
  if(btnAddNote) btnAddNote.addEventListener('click', ()=> openNoteModal(null, 'room'));
  const btnAddGlobalNote = document.getElementById('btnAddGlobalNote');
  if(btnAddGlobalNote) btnAddGlobalNote.addEventListener('click', ()=> openNoteModal(null, 'global'));
  document.getElementById('noteModalClose').addEventListener('click', closeNoteModal);
  document.getElementById('noteBtnCancel').addEventListener('click', closeNoteModal);
  document.getElementById('noteBtnSave').addEventListener('click', (e)=> withButtonLoading(e.target, t('btn.saving'), saveNoteModal));
  document.getElementById('noteBtnDelete').addEventListener('click', deleteNoteModal);
  document.getElementById('noteModalOverlay').addEventListener('click', (e)=>{ if(e.target.id==='noteModalOverlay') closeNoteModal(); });

  // --- setting: logo upload ---
  document.getElementById('settingLogoInput').addEventListener('change', (e)=>{
    const input = e.target;
    const file = input.files && input.files[0];
    input.value = '';                    // let the same file be picked again
    if(!file) return;

    // accept="image/*" only filters the picker dialog; "All Files" walks past it.
    // Some browsers hand back an empty type, so fall back to the extension.
    const looksLikeImage = /^image\//.test(file.type || '')
      || /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(file.name || '');
    if(!looksLikeImage){ alert(t('alert.logoNotImage')); return; }

    // Checked before reading: a 20 MB file should never reach memory at all.
    if(file.size > LOGO_MAX_BYTES){
      alert(t('alert.logoTooBig', { a: formatBytes(file.size), b: formatBytes(LOGO_MAX_BYTES) }));
      return;
    }

    const reader = new FileReader();
    reader.onerror = ()=>{ logAppError('อ่านไฟล์โลโก้ไม่สำเร็จ', null); alert(t('alert.logoRead')); };
    reader.onload = ()=>{
      if(!saveLogo(String(reader.result || ''))) return;   // nothing painted if nothing stored
      applyLogo();
      renderSettingLogoPreview();
    };
    reader.readAsDataURL(file);
  });
  document.getElementById('settingLogoRemove').addEventListener('click', ()=>{
    if(!loadLogo()){ return; }
    if(!confirm(t('confirm.removeLogo'))) return;
    clearLogo();
    applyLogo();
    renderSettingLogoPreview();
  });

  // --- setting: top tabs (App Setting / Room Management) ---
  document.querySelectorAll('.setting-tab-btn').forEach(btn=>{
    btn.addEventListener('click', ()=> showSettingTab(btn.dataset.settab));
  });

  // --- ink setting ---
  const inkCustom = document.getElementById('inkCustomColor');
  if(inkCustom) inkCustom.addEventListener('input', ()=>{
    inkSettings.color = inkCustom.value.toUpperCase();
    saveInkSettings();
    renderInkPreview();          // repaint swatches without rebuilding the picker
    refreshAllSurfaces();
  });

  // --- interface (import / export) ---
  const exportBtn = document.getElementById('exportBtn');
  if(exportBtn) exportBtn.addEventListener('click', doExport);
  const exportJsonBtn = document.getElementById('exportJsonBtn');
  if(exportJsonBtn) exportJsonBtn.addEventListener('click', doExportJson);
  const importFile = document.getElementById('importFile');
  if(importFile) importFile.addEventListener('change', (e)=> handleImportFile(e.target.files && e.target.files[0]));
  const importApply = document.getElementById('importApply');
  if(importApply) importApply.addEventListener('click', doImportApply);

  // --- setting: time zone ---
  const tzSel = document.getElementById('settingTimezone');
  if(tzSel) tzSel.addEventListener('change', (e)=> applyTimezone(e.target.value));

  // --- setting: notification defaults (days and hours are independent) ---
  document.querySelectorAll('.notify-days-btn').forEach(btn=>{
    btn.addEventListener('click', ()=> applyNotifySetting({ days: parseInt(btn.dataset.notifydays,10) }));
  });
  document.querySelectorAll('.notify-hours-btn').forEach(btn=>{
    btn.addEventListener('click', ()=> applyNotifySetting({ hours: parseInt(btn.dataset.notifyhours,10) }));
  });

  // --- card modal: per-card notification rule ---
  document.querySelectorAll('.notify-mode-btn').forEach(btn=>{
    btn.addEventListener('click', ()=>{ cardNotifyMode = btn.dataset.notifymode; updateCardNotifyUI(); });
  });
  document.querySelectorAll('.card-notify-days-btn').forEach(btn=>{
    btn.addEventListener('click', ()=>{ cardNotifyDays = parseInt(btn.dataset.notifydays,10); updateCardNotifyUI(); });
  });
  document.querySelectorAll('.card-notify-hours-btn').forEach(btn=>{
    btn.addEventListener('click', ()=>{ cardNotifyHours = parseInt(btn.dataset.notifyhours,10); updateCardNotifyUI(); });
  });

  // Launch announcement: both rings speak once, right after the app is up.
  runNotificationScan({ announceDays:true });

  // While the app stays open, only the hour ring (and overdue) may speak again.
  window.setInterval(()=>{
    renderSidebar();
    if(currentView && currentView.type === 'notify') renderNotificationPage();
    runNotificationScan({ announceDays:false });
  }, 60000);

  // --- setting: rooms manager ---
  const btnAddRoom = document.getElementById('btnAddRoom');
  if(btnAddRoom) btnAddRoom.addEventListener('click', addRoom);

  // --- setting: logo render style (white silhouette vs original colours) ---
  document.querySelectorAll('.logo-style-btn').forEach(btn=>{
    btn.addEventListener('click', ()=> applyLogoStyle(btn.dataset.logoStyle));
  });

  // --- setting: room picker + per-room status & category editors ---
  const settingRoomSelect = document.getElementById('settingRoomSelect');
  if(settingRoomSelect) settingRoomSelect.addEventListener('change', (e)=>{
    settingRoomId = e.target.value;
    renderStatusEditor();
    renderCategoryEditor();
  });
  const btnAddStatus = document.getElementById('btnAddStatus');
  if(btnAddStatus) btnAddStatus.addEventListener('click', addStatus);
  const btnAddCategory = document.getElementById('btnAddCategory');
  if(btnAddCategory) btnAddCategory.addEventListener('click', addCategory);

  // --- setting: language toggle ---
  document.querySelectorAll('.lang-btn').forEach(btn=>{
    btn.addEventListener('click', ()=> applyLanguage(btn.dataset.lang));
  });
});
