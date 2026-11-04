/* LifeHub — ระบบสองภาษา (ไทย/อังกฤษ)
   ใช้: t("key", {n: 3}) สำหรับข้อความ, applyI18n() สำหรับ data-i18n ใน HTML,
       fmtDate()/langLocale() สำหรับวันที่และตัวเลข */
"use strict";

const I18N = {
  th: {
    doc_title: "LifeHub — แดชบอร์ดส่วนตัว",
    login_doc_title: "เข้าสู่ระบบ — LifeHub",
    portfolio_doc_title: "พอร์ตโฟลิโอ — LifeHub",

    // แถบข้าง
    nav_dashboard: "แดชบอร์ด", nav_finance: "การเงิน", nav_schedule: "ตารางเวลา",
    nav_todo: "สิ่งที่ต้องทำ", nav_portfolio: "พอร์ตโฟลิโอ", nav_profile: "โปรไฟล์",
    notif_on: "ปิดแจ้งเตือน", notif_off: "เปิดแจ้งเตือน",
    link_portfolio: "หน้าพอร์ตโฟลิโอ", logout: "ออกจากระบบ",
    lang_label_th: "ไทย", lang_label_en: "EN",

    // แดชบอร์ด
    hello: "สวัสดี, ", next_event: "กิจกรรมถัดไป",
    stat_balance: "ยอดคงเหลือ (รวมทั้งหมด)", stat_tasks: "งานที่ยังไม่เสร็จ",
    stat_events: "กิจกรรมวันนี้", stat_tasks_fmt: "{n} งาน", stat_events_fmt: "{n} กิจกรรม",
    weather_title: "🌤️ สภาพอากาศ", weather_feels: "รู้สึกเหมือน",
    weather_humidity: "ความชื้น", weather_wind: "ลม", weather_wind_unit: "กม./ชม.",
    weather_rain: "โอกาสฝน",
    market_title: "💹 อัตราแลกเปลี่ยน", news_title: "📰 ข่าวล่าสุด",
    upcoming_title: "⏰ กิจกรรมที่กำลังจะมาถึง", dash_tasks_title: "✅ งานที่ต้องทำ",
    source_live: "ข้อมูลจริง", source_fallback: "ข้อมูลสำรอง", source_offline: "เชื่อมต่อไม่ได้",
    loading: "กำลังโหลด…", today: "วันนี้", tomorrow: "พรุ่งนี้",
    baht_short: "฿", no_upcoming_24: "ไม่มีกิจกรรมในอีก 24 ชม.",
    dash_all_done: "ยินดีด้วย! ไม่มีงานค้าง 🎉", all_day: "ทั้งวัน",

    // ลิงก์ของฉันบนแดชบอร์ด
    dash_links_title: "🔗 ลิงก์ของฉัน",
    dash_links_edit: "✏️ แก้ไข", dash_links_done: "✓ เสร็จ",
    dash_links_empty: "ยังไม่มีลิงก์ — กด ✏️ แก้ไข เพื่อเพิ่มลิงก์หรือเลือกจากเทมเพลต",
    dash_links_name_ph: "ชื่อ (เช่น Google News)",
    dash_links_url_ph: "ลิงก์ (เช่น news.google.com)",
    dash_links_add_btn: "＋ เพิ่ม",
    dash_links_templates: "เทมเพลตพร้อมใช้ — กดเพื่อเพิ่มทันที",
    dash_links_dup: "มีลิงก์นี้อยู่แล้ว",
    dash_links_max_fmt: "เพิ่มได้สูงสุด {n} ลิงก์",
    toast_link_added: "เพิ่มลิงก์แล้ว ✓", toast_link_deleted: "ลบลิงก์แล้ว",

    // ตารางเวลา: โหมดสัปดาห์/เดือน
    sched_view_week: "สัปดาห์", sched_view_month: "เดือน",
    month_this: "เดือนนี้", more_fmt: "+{n} เพิ่มเติม",

    // mark สถานะอ่านในแชท
    chat_sent: "✓ ส่งแล้ว", chat_read: "✓✓ อ่านแล้ว",

    // วิดเจ็ตแดชบอร์ด
    widgets_title: "🧩 วิดเจ็ตของฉัน",
    widget_manage: "✏️ จัดการวิดเจ็ต", widget_done: "✓ เสร็จ",
    widget_add_title: "เพิ่มวิดเจ็ต — กดเพื่อเพิ่มทันที",
    widget_size: "ขนาด", widget_size_s: "เล็ก", widget_size_m: "กลาง", widget_size_l: "ใหญ่",
    widget_empty: "ยังไม่มีวิดเจ็ต — กด ✏️ จัดการวิดเจ็ต เพื่อเพิ่มการ์ดที่ต้องการ",
    confirm_del_widget: "เอาวิดเจ็ตนี้ออกจากหน้าแดชบอร์ด?",
    toast_widget_added: "เพิ่มวิดเจ็ตแล้ว ✓", toast_widget_deleted: "เอาวิดเจ็ตออกแล้ว",
    widget_new: "＋ สร้างวิดเจ็ตใหม่...",
    widget_new_title_ph: "ชื่อวิดเจ็ต (เช่น งานเด่นวันนี้)",
    widget_new_body_ph: "พิมพ์เนื้อหา...",
    widget_new_create: "สร้าง",
    widget_edit_content: "แก้ไขเนื้อหา",
    widget_move_up: "เลื่อนขึ้น", widget_move_down: "เลื่อนลง",
    widget_empty_body: "ยังไม่มีเนื้อหา — กดแก้ไขเนื้อหาเพื่อพิมพ์",

    // การเงิน
    fin_title: "💰 บันทึกรายรับ-รายจ่าย", fin_income: "รายรับเดือนนี้",
    fin_expense: "รายจ่ายเดือนนี้", fin_saved: "เงินออมเดือนนี้", fin_total: "ยอดคงเหลือรวม",
    fin_view_month: "เดือน", fin_view_year: "ปี",
    fin_income_year: "รายรับปีนี้", fin_expense_year: "รายจ่ายปีนี้", fin_saved_year: "เงินออมปีนี้",
    tx_form_title: "➕ เพิ่มรายการ", tx_type_expense: "− รายจ่าย", tx_type_income: "+ รายรับ",
    category: "หมวดหมู่", amount: "จำนวนเงิน", date: "วันที่", note: "หมายเหตุ",
    note_ph: "เช่น ค่าข้าวเที่ยง", tx_submit: "บันทึกรายการ",
    chart_cat_title: "📊 รายจ่ายตามหมวด", chart_month_title: "📈 รายรับ-รายจ่าย 6 เดือน", chart_month_title_year: "📈 รายรับ-รายจ่าย 12 เดือน",
    tx_table_title: "🧾 รายการทั้งหมด", th_date: "วันที่", th_type: "ประเภท",
    th_category: "หมวดหมู่", th_note: "หมายเหตุ", th_amount: "จำนวน",
    label_income: "รายรับ", label_expense: "รายจ่าย", label_no_data: "ไม่มีข้อมูล",
    empty_tx: "ยังไม่มีรายการในเดือนนี้", empty_tx_year: "ยังไม่มีรายการในปีนี้",
    confirm_del_tx: "ลบรายการนี้?", toast_tx_saved: "บันทึกรายการแล้ว ✓",
    toast_deleted: "ลบแล้ว",

    // ตารางเวลา
    sched_title: "📅 ตารางเรียน/งาน", btn_add_event: "+ เพิ่มกิจกรรม",
    week_this: "สัปดาห์นี้", empty_day: "ว่าง",
    modal_add_event: "เพิ่มกิจกรรม", modal_edit_event: "แก้ไขกิจกรรม",
    ev_title: "ชื่อกิจกรรม *", ev_start: "เริ่ม", ev_end: "จบ",
    location: "สถานที่", location_ph: "เช่น ห้อง 402 / ออนไลน์",
    ev_remind: "แจ้งเตือนก่อน (นาที)", remind_off: "ปิด",
    cat_class: "📚 เรียน", cat_work: "💼 งาน", cat_personal: "🏡 ส่วนตัว", cat_general: "📌 ทั่วไป",
    save: "บันทึก", cancel: "ยกเลิก", delete: "ลบ", ok: "ตกลง",
    error_title: "เกิดข้อผิดพลาด",
    empty_upcoming: "ไม่มีกิจกรรมที่กำลังจะมาถึง",
    confirm_del_ev: "ลบกิจกรรมนี้?", toast_ev_saved: "บันทึกกิจกรรมแล้ว ✓",
    toast_ev_deleted: "ลบกิจกรรมแล้ว",

    // สิ่งที่ต้องทำ
    todo_title: "✅ รายการสิ่งที่ต้องทำ", task_new: "งานใหม่", task_new_ph: "ต้องทำอะไร?",
    priority: "ความสำคัญ", prio_high: "🔴 สูง", prio_medium: "🟡 กลาง", prio_low: "🟢 ต่ำ",
    prio_high_short: "สูง", prio_medium_short: "กลาง", prio_low_short: "ต่ำ",
    due_date: "ครบกำหนด", btn_add_task: "เพิ่มงาน",
    filter_all: "ทั้งหมด", filter_active: "ยังไม่เสร็จ", filter_done: "เสร็จแล้ว",
    due_prefix: "ครบกำหนด ", overdue_prefix: "⚠ เลยกำหนด ",
    empty_tasks: "ไม่มีงานในหมวดนี้",
    toast_task_done: "เยี่ยม! ทำสำเร็จแล้ว 🎉", confirm_del_task: "ลบงานนี้?",
    toast_task_deleted: "ลบงานแล้ว",

    // พอร์ตโฟลิโอ (จัดการ)
    pf_manage_title: "🎨 จัดการพอร์ตโฟลิโอ", btn_open_pf: "🚀 เปิดหน้าพอร์ตโฟลิโอ",
    pf_about_title: "📝 แนะนำตัว", pf_about_ph: "แนะนำตัวสำหรับหน้าพอร์ตโฟลิโอ…",
    pf_skills_title: "💪 ทักษะ", skill_name: "ชื่อทักษะ", skill_name_ph: "เช่น Python",
    skill_level: "ระดับ %", btn_add: "เพิ่ม",
    empty_skills: "ยังไม่มีทักษะ — เพิ่มด้านบนได้เลย",
    pf_item_form_title: "📁 เพิ่ม/แก้ไขผลงาน", item_title_ph: "ชื่อผลงาน *",
    item_desc_ph: "คำอธิบายผลงาน", item_tags_ph: "แท็ก คั่นด้วยจุลภาค เช่น Python, Flask",
    item_link_ph: "ลิงก์ผลงาน (ไม่บังคับ)", item_image_ph: "ลิงก์รูปภาพ (ไม่บังคับ)",
    btn_save_item: "บันทึกผลงาน", btn_clear: "ล้างฟอร์ม",
    pf_all_items: "🗂️ ผลงานทั้งหมด", open_project: "🔗 เปิดผลงาน", btn_edit: "✏️ แก้ไข",
    empty_pf_items: "ยังไม่มีผลงาน — เพิ่มผลงานแรกของคุณด้านบน",
    confirm_del_pf: "ลบผลงานนี้?", toast_pf_saved: "บันทึกผลงานแล้ว ✓",
    toast_pf_deleted: "ลบผลงานแล้ว", toast_skill_deleted: "ลบทักษะแล้ว",
    toast_about_saved: "บันทึกแนะนำตัวแล้ว ✓",
    toast_need_skill_name: "กรุณาใส่ชื่อทักษะ", toast_need_item_title: "กรุณาใส่ชื่อผลงาน",

    // โปรไฟล์
    prof_title: "👤 โปรไฟล์ส่วนตัว", acc_title: "🔑 บัญชีผู้ใช้",
    acc_username: "ชื่อผู้ใช้", acc_email: "อีเมล (ใช้ล็อกอินได้)",
    pf_info_title: "ข้อมูลส่วนตัว", pf_display_name: "ชื่อ", pf_avatar: "อีโมจิ",
    pf_photo: "รูปโปรไฟล์", pf_photo_upload: "อัปโหลดรูป", pf_photo_remove: "ลบรูป",
    pf_photo_hint: "มีรูปโปรไฟล์ — emoji จะแสดงเมื่อไม่มีรูป",
    pf_job_title: "คำนิยาม", pf_job_title_ph: "เช่น นักเรียน / นักพัฒนา",
    pf_bio: "คำโปรย", pf_city: "เมือง (สภาพอากาศ)", pf_currency: "สกุลเงิน",
    pf_interests: "ความสนใจ (สำหรับข่าว — คั่นด้วยจุลภาค)",
    pf_interests_ph: "เทคโนโลยี, การเงิน, กีฬา",
    currency_thb: "THB — บาท", currency_usd: "USD — ดอลลาร์สหรัฐ",
    currency_eur: "EUR — ยูโร", currency_jpy: "JPY — เยนญี่ปุ่น",
    theme_title: "🌗 ธีม", theme_light: "☀️ สว่าง", theme_dark: "🌙 มืด",
    accent_title: "🎨 สีหลัก", pf_save: "💾 บันทึกโปรไฟล์",
    toast_profile_saved: "บันทึกโปรไฟล์แล้ว ✓", lang_title: "🌐 ภาษา",
    toast_lang_saved: "เปลี่ยนภาษาแล้ว",

    // หน้าตั้งค่า (รวมโปรไฟล์ + หน้าตา + แจ้งเตือน + บัญชี)
    nav_settings: "ตั้งค่า",
    settings_title: "⚙️ ตั้งค่า",
    settings_tab_profile: "โปรไฟล์", settings_tab_appearance: "หน้าตา & ภาษา",
    settings_tab_notif: "การแจ้งเตือน", settings_tab_account: "บัญชี",
    lang_name_th: "🇹🇭 ไทย", lang_name_en: "🇬🇧 English",
    notif_title: "🔔 การแจ้งเตือน",
    notif_desc: "รับการแจ้งเตือนกิจกรรมที่ใกล้ถึงเวลา และงานที่ครบกำหนดวันนี้",

    // การแจ้งเตือน
    toast_notif_on: "เปิดการแจ้งเตือนแล้ว 🔔",
    notif_event_msg: "⏰ {title} เริ่มในอีก {n} นาที{loc}",
    notif_browser_title: "LifeHub — กิจกรรมใกล้เริ่ม",
    notif_tasks_due: "📋 วันนี้มีงานครบกำหนด {n} รายการ",
    conn_error: "การเชื่อมต่อเซิร์ฟเวอร์ผิดพลาด",

    // หน้าเข้าสู่ระบบ
    login_tab: "เข้าสู่ระบบ", register_tab: "สมัครสมาชิก",
    app_subtitle: "แดชบอร์ดส่วนตัวทุกอย่างในที่เดียว",
    login_identifier: "ชื่อผู้ใช้ หรือ อีเมล", password: "รหัสผ่าน",
    btn_login: "เข้าสู่ระบบ",
    reg_email: "อีเมล", reg_username: "ชื่อผู้ใช้ (ภาษาอังกฤษ/ตัวเลข)",
    reg_display: "ชื่อที่แสดง (ไม่บังคับ)", reg_display_ph: "เช่น สมชาย ใจดี",
    reg_password: "รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)", reg_password2: "ยืนยันรหัสผ่าน",
    btn_register: "สมัครสมาชิก",
    reg_note: "สมัครเสร็จจะได้ข้อมูลตัวอย่างไว้ลองใช้งานทันที ลบหรือแก้ไขได้ทุกอย่างจากในแอป",
    password_mismatch: "รหัสผ่านทั้งสองช่องไม่ตรงกัน",

    // หน้าพอร์ตโฟลิโอสาธารณะ
    pf_heading_skills: "💪 ทักษะ", pf_heading_items: "📁 ผลงาน",
    pf_empty_skills: "ยังไม่ได้เพิ่มทักษะ", pf_empty_items: "ยังไม่มีผลงาน",
    pf_built_with: "สร้างด้วย", pf_load_error: "โหลดข้อมูลไม่สำเร็จ — กรุณาลองใหม่ภายหลัง",
    pf_name_fallback: "ชื่อของคุณ",

    // หน้าพอร์ตโฟลิโอ — โหมดเจ้าของ + หมวดใหม่
    pf_btn_add_item: "+ เพิ่มผลงาน", pf_btn_add_exp: "+ เพิ่มประสบการณ์/การศึกษา",
    pf_btn_add_contact: "+ เพิ่มช่องทางติดต่อ",
    pf_edit_toggle_hide: "🙈 ซ่อนปุ่มแก้ไข", pf_edit_toggle_show: "✏️ แสดงปุ่มแก้ไข",
    pf_heading_exp: "🗂️ ประสบการณ์ & การศึกษา", pf_heading_contact: "📞 ช่องทางติดต่อ",
    pf_empty_exp: "ยังไม่มีประสบการณ์/การศึกษา", pf_empty_contact: "ยังไม่มีช่องทางติดต่อ",
    exp_kind: "ประเภท", exp_kind_work: "💼 ประสบการณ์", exp_kind_edu: "🎓 การศึกษา",
    exp_position: "ตำแหน่ง / หลักสูตร *", exp_place: "บริษัท / สถานศึกษา",
    exp_start_year: "ปีเริ่มต้น", exp_end_year: "ปีสิ้นสุด", exp_desc: "รายละเอียด",
    contact_label: "ชื่อช่องทาง *", contact_value: "ข้อมูล / ลิงก์ *",
    contact_link: "ลิงก์เปิดดู (ไม่บังคับ)",
    pf_toast_saved: "บันทึกแล้ว ✓", pf_toast_deleted: "ลบแล้ว",
    pf_confirm_del: "ลบรายการนี้?",
    pf_owner_badge: "โหมดเจ้าของ",
    tagline: "คำโปรย",

    // ชุมชน: เพื่อน / แชท / กลุ่ม / งานกลุ่ม
    nav_community: "ชุมชน",
    tab_friends: "🧑‍🤝‍🧑 เพื่อน", tab_chat: "💬 แชท", tab_groups: "👥 กลุ่ม",
    friends_title: "เพื่อนของฉัน", add_friend: "เพิ่มเพื่อน (ชื่อผู้ใช้หรืออีเมล)",
    friend_input_ph: "ชื่อผู้ใช้หรืออีเมล",
    btn_add_friend: "ส่งคำขอ", incoming_req: "คำขอเป็นเพื่อนที่ได้รับ",
    btn_block: "บัญชีดำ", btn_unblock: "ปลดบัญชีดำ", blacklist_title: "🚫 บัญชีดำ",
    settings_tab_blocklist: "บัญชีดำ", blocklist_add_label: "เพิ่มเข้าบัญชีดำ",
    blocklist_hint: "บัญชีดำแล้วจะเลิกเป็นเพื่อน และอีกฝ่ายส่งคำขอ/แชท DM หาคุณไม่ได้",
    blocklist_empty: "ยังไม่มีรายการบัญชีดำ",
    confirm_block: "บัญชีดำผู้ใช้นี้? เลิกเป็นเพื่อนและไม่สามารถติดต่อกันได้อีก",
    toast_blocked: "บัญชีดำแล้ว ✓", toast_unblocked: "ปลดบัญชีดำแล้ว ✓",
    widget_kind_note: "โน้ตข้อความ", widget_kind_feed: "ฟีดข่าว/สื่อ (YouTube/RSS)",
    widget_feed_url_ph: "ลิงก์ช่อง YouTube หรือ URL RSS",
    widget_feed_note: "เช่น ลิงก์ช่อง YouTube ที่ติดตาม หรือ RSS ข่าว/บล็อก — การ์ดจะแสดงรายการล่าสุดเอง",
    widget_feed_loading: "กำลังโหลดฟีด…",
    widget_feed_error: "โหลดฟีดไม่สำเร็จ — ตรวจลิงก์หรืออินเทอร์เน็ต",
    widget_feed_empty: "ยังไม่มีรายการในฟีดนี้",
    widget_feed_url_label: "ลิงก์ฟีด (YouTube/RSS)",
    outgoing_req: "รอการยอมรับ", accept: "ยอมรับ", decline: "ปฏิเสธ",
    btn_chat: "💬", btn_unfriend: "เลิกเป็นเพื่อน",
    empty_friends: "ยังไม่มีเพื่อน — เพิ่มด้วยชื่อผู้ใช้ด้านบน",
    empty_incoming: "ไม่มีคำขอที่รอยืนยัน",
    toast_friend_ok: "เป็นเพื่อนกันแล้ว 🎉", toast_request_sent: "ส่งคำขอแล้ว ✓",
    confirm_unfriend: "เลิกเป็นเพื่อนกับคนนี้?",
    chat_title: "แชท", chat_pick: "เลือกเพื่อนหรือกลุ่มด้านซ้ายเพื่อเริ่มแชท",
    chat_input_ph: "พิมพ์ข้อความ…", chat_send: "ส่ง",
    chat_groups_label: "กลุ่ม", chat_me: "ฉัน",
    groups_title: "กลุ่มของฉัน", create_group: "สร้างกลุ่ม", group_name: "ชื่อกลุ่ม",
    group_desc: "คำอธิบาย", join_group: "เข้าร่วมด้วยรหัส", btn_join: "เข้าร่วม",
    btn_create: "สร้าง", members: "สมาชิก", invite_code: "รหัสเชิญ",
    btn_back: "‹ กลับ", role_owner: "เจ้าของ", role_member: "สมาชิก",
    btn_kick: "เอาออก", btn_leave: "ออกจากกลุ่ม", btn_delete_group: "ลบกลุ่ม",
    confirm_del_group: "ลบกลุ่มพร้อมงานทั้งหมด?",
    confirm_kick: "เอาสมาชิกคนนี้ออกจากกลุ่ม?",
    empty_groups: "ยังไม่มีกลุ่ม — สร้างใหม่หรือเข้าร่วมด้วยรหัส",
    gtasks_title: "งานกลุ่ม", btn_add_gtask: "+ เพิ่มงาน",
    gtask_title_f: "ชื่องาน *", gtask_desc_f: "รายละเอียด",
    gtask_assignee: "ผู้รับผิดชอบ", gtask_assignee_none: "— ไม่ระบุ —",
    gtask_due: "ครบกำหนด", empty_gtasks: "ยังไม่มีงาน — เพิ่มงานแรกได้เลย",
    stage_created: "สร้าง", stage_in_progress: "กำลังทำ", stage_done: "เสร็จแล้ว",
    stage_testing: "ทดสอบ", stage_final: "เสร็จสิ้น",
    toast_saved_short: "บันทึกแล้ว ✓", toast_gtask_deleted: "ลบงานแล้ว",
    confirm_del_gtask: "ลบงานนี้?", kick: "เอาออก",

    // แก้ไขงาน + ไฟล์แนบ
    modal_edit_gtask: "แก้ไขงาน",
    btn_save_changes: "บันทึกการแก้ไข", btn_cancel_edit: "ยกเลิกการแก้ไข",
    task_editing: "แก้ไขงาน",
    gtask_created_by: "สร้างโดย {name}", gtask_updated_by: "แก้ไขล่าสุดโดย {name}",
    gtask_not_edited: "ยังไม่มีการแก้ไข",
    task_by: "โดย {name}",
    attach_section: "ไฟล์แนบ", attach_pick: "เลือกไฟล์ (รูป/เอกสาร)",
    attach_none: "ยังไม่มีไฟล์แนบ",
    attach_count_fmt: "📎 {n} ไฟล์แนบ",
    confirm_del_attach: "ลบไฟล์แนบนี้?",
    toast_attach_deleted: "ลบไฟล์แนบแล้ว",
    toast_upload_fail_fmt: "อัปโหลด {name} ไม่สำเร็จ: {err}",

    // การแชร์พอร์ตโฟลิโอ
    pf_share_label: "การแชร์",
    pf_vis_public: "🌐 ทุกคนที่มีลิงก์", pf_vis_private: "🔒 ส่วนตัว",
    pf_copy_link: "🔗 คัดลอกลิงก์", pf_link_copied: "คัดลอกลิงก์แล้ว ✓",
    pf_private_notice: "🔒 พอร์ตโฟลิโอนี้เป็นส่วนตัว",
    pf_private_sub: "เฉพาะเจ้าของเท่านั้นที่สามารถเห็นหน้านี้ได้",
    pf_private_owner_hint: "🔒 ตอนนี้ตั้งเป็นส่วนตัว — มีเฉพาะคุณที่เห็นหน้านี้",
  },

  en: {
    doc_title: "LifeHub — Personal Dashboard",
    login_doc_title: "Log in — LifeHub",
    portfolio_doc_title: "Portfolio — LifeHub",

    nav_dashboard: "Dashboard", nav_finance: "Finance", nav_schedule: "Schedule",
    nav_todo: "To-do", nav_portfolio: "Portfolio", nav_profile: "Profile",
    notif_on: "Turn off alerts", notif_off: "Turn on alerts",
    link_portfolio: "Portfolio page", logout: "Log out",
    lang_label_th: "ไทย", lang_label_en: "EN",

    hello: "Hello, ", next_event: "Next event",
    stat_balance: "Total balance", stat_tasks: "Pending tasks",
    stat_events: "Today's events", stat_tasks_fmt: "{n} tasks", stat_events_fmt: "{n} events",
    weather_title: "🌤️ Weather", weather_feels: "Feels like",
    weather_humidity: "Humidity", weather_wind: "Wind", weather_wind_unit: "km/h",
    weather_rain: "Rain chance",
    market_title: "💹 Exchange rates", news_title: "📰 Latest news",
    upcoming_title: "⏰ Upcoming events", dash_tasks_title: "✅ Tasks",
    source_live: "Live data", source_fallback: "Fallback data", source_offline: "Offline",
    loading: "Loading…", today: "Today", tomorrow: "Tomorrow",
    baht_short: "฿", no_upcoming_24: "No events in the next 24 hours",
    dash_all_done: "All done! Nothing pending 🎉", all_day: "All day",

    dash_links_title: "🔗 My Links",
    dash_links_edit: "✏️ Edit", dash_links_done: "✓ Done",
    dash_links_empty: "No links yet — tap ✏️ Edit to add links or pick a template",
    dash_links_name_ph: "Name (e.g. Google News)",
    dash_links_url_ph: "URL (e.g. news.google.com)",
    dash_links_add_btn: "＋ Add",
    dash_links_templates: "Quick templates — tap to add instantly",
    dash_links_dup: "This link already exists",
    dash_links_max_fmt: "Maximum {n} links",
    toast_link_added: "Link added ✓", toast_link_deleted: "Link deleted",

    sched_view_week: "Week", sched_view_month: "Month",
    month_this: "This month", more_fmt: "+{n} more",

    chat_sent: "✓ Sent", chat_read: "✓✓ Seen",

    widgets_title: "🧩 My widgets",
    widget_manage: "✏️ Manage widgets", widget_done: "✓ Done",
    widget_add_title: "Add a widget — tap to add instantly",
    widget_size: "Size", widget_size_s: "S", widget_size_m: "M", widget_size_l: "L",
    widget_empty: "No widgets yet — tap ✏️ Manage widgets to add cards",
    confirm_del_widget: "Remove this widget from the dashboard?",
    toast_widget_added: "Widget added ✓", toast_widget_deleted: "Widget removed",
    widget_new: "＋ Create new widget...",
    widget_new_title_ph: "Widget name (e.g. Today's highlights)",
    widget_new_body_ph: "Type your content...",
    widget_new_create: "Create",
    widget_edit_content: "Edit content",
    widget_move_up: "Move up", widget_move_down: "Move down",
    widget_empty_body: "No content yet — tap Edit content to write",

    fin_title: "💰 Income & Expenses", fin_income: "Income this month",
    fin_view_month: "Month", fin_view_year: "Year",
    fin_income_year: "Income this year", fin_expense_year: "Expenses this year", fin_saved_year: "Saved this year",
    fin_expense: "Expenses this month", fin_saved: "Saved this month", fin_total: "Total balance",
    tx_form_title: "➕ Add transaction", tx_type_expense: "− Expense", tx_type_income: "+ Income",
    category: "Category", amount: "Amount", date: "Date", note: "Note",
    note_ph: "e.g. lunch", tx_submit: "Save transaction",
    chart_cat_title: "📊 Expenses by category", chart_month_title: "📈 Income vs Expenses (6 mo)", chart_month_title_year: "📈 Income vs Expenses (12 mo)",
    tx_table_title: "🧾 All transactions", th_date: "Date", th_type: "Type",
    th_category: "Category", th_note: "Note", th_amount: "Amount",
    label_income: "Income", label_expense: "Expense", label_no_data: "No data",
    empty_tx: "No transactions this month", empty_tx_year: "No transactions this year",
    confirm_del_tx: "Delete this transaction?", toast_tx_saved: "Transaction saved ✓",
    toast_deleted: "Deleted",

    sched_title: "📅 Class & Work Schedule", btn_add_event: "+ Add event",
    week_this: "This week", empty_day: "Free",
    modal_add_event: "Add event", modal_edit_event: "Edit event",
    ev_title: "Event title *", ev_start: "Start", ev_end: "End",
    location: "Location", location_ph: "e.g. Room 402 / Online",
    ev_remind: "Remind before (min)", remind_off: "Off",
    cat_class: "📚 Class", cat_work: "💼 Work", cat_personal: "🏡 Personal", cat_general: "📌 General",
    save: "Save", cancel: "Cancel", delete: "Delete", ok: "OK",
    error_title: "Something went wrong",
    empty_upcoming: "No upcoming events",
    confirm_del_ev: "Delete this event?", toast_ev_saved: "Event saved ✓",
    toast_ev_deleted: "Event deleted",

    todo_title: "✅ To-do List", task_new: "New task", task_new_ph: "What needs doing?",
    priority: "Priority", prio_high: "🔴 High", prio_medium: "🟡 Medium", prio_low: "🟢 Low",
    prio_high_short: "High", prio_medium_short: "Medium", prio_low_short: "Low",
    due_date: "Due date", btn_add_task: "Add task",
    filter_all: "All", filter_active: "Active", filter_done: "Done",
    due_prefix: "Due ", overdue_prefix: "⚠ Overdue ",
    empty_tasks: "No tasks here",
    toast_task_done: "Nice! Task completed 🎉", confirm_del_task: "Delete this task?",
    toast_task_deleted: "Task deleted",

    pf_manage_title: "🎨 Manage Portfolio", btn_open_pf: "🚀 Open portfolio page",
    pf_about_title: "📝 About me", pf_about_ph: "Introduce yourself for the portfolio page…",
    pf_skills_title: "💪 Skills", skill_name: "Skill name", skill_name_ph: "e.g. Python",
    skill_level: "Level %", btn_add: "Add",
    empty_skills: "No skills yet — add one above",
    pf_item_form_title: "📁 Add/Edit project", item_title_ph: "Project title *",
    item_desc_ph: "Project description", item_tags_ph: "Tags, comma-separated e.g. Python, Flask",
    item_link_ph: "Project link (optional)", item_image_ph: "Image URL (optional)",
    btn_save_item: "Save project", btn_clear: "Clear form",
    pf_all_items: "🗂️ All projects", open_project: "🔗 Open project", btn_edit: "✏️ Edit",
    empty_pf_items: "No projects yet — add your first one above",
    confirm_del_pf: "Delete this project?", toast_pf_saved: "Project saved ✓",
    toast_pf_deleted: "Project deleted", toast_skill_deleted: "Skill deleted",
    toast_about_saved: "About saved ✓",
    toast_need_skill_name: "Please enter a skill name", toast_need_item_title: "Please enter a project title",

    prof_title: "👤 My Profile", acc_title: "🔑 Account",
    acc_username: "Username", acc_email: "Email (can log in)",
    pf_info_title: "Personal info", pf_display_name: "Display name", pf_avatar: "Emoji",
    pf_photo: "Profile photo", pf_photo_upload: "Upload photo", pf_photo_remove: "Remove photo",
    pf_photo_hint: "Photo set — emoji shows when no photo",
    pf_job_title: "Title", pf_job_title_ph: "e.g. Student / Developer",
    pf_bio: "Tagline", pf_city: "City (weather)", pf_currency: "Currency",
    pf_interests: "Interests (for news — comma-separated)",
    pf_interests_ph: "technology, finance, sports",
    currency_thb: "THB — Baht", currency_usd: "USD — US Dollar",
    currency_eur: "EUR — Euro", currency_jpy: "JPY — Japanese Yen",
    theme_title: "🌗 Theme", theme_light: "☀️ Light", theme_dark: "🌙 Dark",
    accent_title: "🎨 Accent color", pf_save: "💾 Save profile",
    toast_profile_saved: "Profile saved ✓", lang_title: "🌐 Language",
    toast_lang_saved: "Language changed",

    nav_settings: "Settings",
    settings_title: "⚙️ Settings",
    settings_tab_profile: "Profile", settings_tab_appearance: "Appearance & Language",
    settings_tab_notif: "Notifications", settings_tab_account: "Account",
    lang_name_th: "🇹🇭 ไทย", lang_name_en: "🇬🇧 English",
    notif_title: "🔔 Notifications",
    notif_desc: "Get alerts for events about to start and tasks due today.",

    toast_notif_on: "Notifications on 🔔",
    notif_event_msg: "⏰ {title} starts in {n} min{loc}",
    notif_browser_title: "LifeHub — Event starting soon",
    notif_tasks_due: "📋 {n} tasks due today",
    conn_error: "Server connection failed",

    login_tab: "Log in", register_tab: "Sign up",
    app_subtitle: "Your whole life in one dashboard",
    login_identifier: "Username or email", password: "Password",
    btn_login: "Log in",
    reg_email: "Email", reg_username: "Username (letters/numbers)",
    reg_display: "Display name (optional)", reg_display_ph: "e.g. John Doe",
    reg_password: "Password (min 6 characters)", reg_password2: "Confirm password",
    btn_register: "Sign up",
    reg_note: "New accounts come with sample data to explore — everything can be edited or deleted later",
    password_mismatch: "Passwords do not match",

    pf_heading_skills: "💪 Skills", pf_heading_items: "📁 Projects",
    pf_empty_skills: "No skills added yet", pf_empty_items: "No projects yet",
    pf_built_with: "Built with", pf_load_error: "Failed to load — please try again later",
    pf_name_fallback: "Your name",

    pf_btn_add_item: "+ Add project", pf_btn_add_exp: "+ Add experience/education",
    pf_btn_add_contact: "+ Add contact",
    pf_edit_toggle_hide: "🙈 Hide edit buttons", pf_edit_toggle_show: "✏️ Show edit buttons",
    pf_heading_exp: "🗂️ Experience & Education", pf_heading_contact: "📞 Contact",
    pf_empty_exp: "No experience or education yet", pf_empty_contact: "No contact info yet",
    exp_kind: "Type", exp_kind_work: "💼 Work", exp_kind_edu: "🎓 Education",
    exp_position: "Position / Program *", exp_place: "Company / School",
    exp_start_year: "Start year", exp_end_year: "End year", exp_desc: "Description",
    contact_label: "Label *", contact_value: "Value / link *",
    contact_link: "Open link (optional)",
    pf_toast_saved: "Saved ✓", pf_toast_deleted: "Deleted",
    pf_confirm_del: "Delete this entry?",
    pf_owner_badge: "Owner mode",
    tagline: "Tagline",

    nav_community: "Community",
    tab_friends: "🧑‍🤝‍🧑 Friends", tab_chat: "💬 Chat", tab_groups: "👥 Groups",
    friends_title: "My friends", add_friend: "Add friend (username or email)",
    friend_input_ph: "Username or email",
    btn_add_friend: "Send request", incoming_req: "Incoming requests",
    btn_block: "Block", btn_unblock: "Unblock", blacklist_title: "🚫 Blocked users",
    settings_tab_blocklist: "Blocked users", blocklist_add_label: "Add to blocked list",
    blocklist_hint: "Blocking removes friendship and stops requests and DMs from them",
    blocklist_empty: "No blocked users",
    confirm_block: "Block this user? Removes friendship and blocks further contact",
    toast_blocked: "Blocked ✓", toast_unblocked: "Unblocked ✓",
    widget_kind_note: "Text note", widget_kind_feed: "News/media feed (YouTube/RSS)",
    widget_feed_url_ph: "YouTube channel link or RSS URL",
    widget_feed_note: "e.g. a YouTube channel you follow, or a news/blog RSS — the card lists the latest items automatically",
    widget_feed_loading: "Loading feed…",
    widget_feed_error: "Failed to load feed — check the link or your connection",
    widget_feed_empty: "No items in this feed yet",
    widget_feed_url_label: "Feed URL (YouTube/RSS)",
    outgoing_req: "Awaiting acceptance", accept: "Accept", decline: "Decline",
    btn_chat: "💬", btn_unfriend: "Unfriend",
    empty_friends: "No friends yet — add by username above",
    empty_incoming: "No pending requests",
    toast_friend_ok: "You are now friends 🎉", toast_request_sent: "Request sent ✓",
    confirm_unfriend: "Unfriend this person?",
    chat_title: "Chat", chat_pick: "Pick a friend or group on the left to start chatting",
    chat_input_ph: "Type a message…", chat_send: "Send",
    chat_groups_label: "Groups", chat_me: "Me",
    groups_title: "My groups", create_group: "Create group", group_name: "Group name",
    group_desc: "Description", join_group: "Join with code", btn_join: "Join",
    btn_create: "Create", members: "Members", invite_code: "Invite code",
    btn_back: "‹ Back", role_owner: "Owner", role_member: "Member",
    btn_kick: "Remove", btn_leave: "Leave group", btn_delete_group: "Delete group",
    confirm_del_group: "Delete this group and all its tasks?",
    confirm_kick: "Remove this member from the group?",
    empty_groups: "No groups yet — create one or join with a code",
    gtasks_title: "Group tasks", btn_add_gtask: "+ Add task",
    gtask_title_f: "Task title *", gtask_desc_f: "Description",
    gtask_assignee: "Assignee", gtask_assignee_none: "— unassigned —",
    gtask_due: "Due date", empty_gtasks: "No tasks yet — add the first one",
    stage_created: "Created", stage_in_progress: "In progress", stage_done: "Done",
    stage_testing: "Testing", stage_final: "Completed",
    toast_saved_short: "Saved ✓", toast_gtask_deleted: "Task deleted",
    confirm_del_gtask: "Delete this task?", kick: "Remove",

    modal_edit_gtask: "Edit task",
    btn_save_changes: "Save changes", btn_cancel_edit: "Cancel editing",
    task_editing: "Edit task",
    gtask_created_by: "Created by {name}", gtask_updated_by: "Last edited by {name}",
    gtask_not_edited: "Not edited yet",
    task_by: "by {name}",
    attach_section: "Attachments", attach_pick: "Choose files (images/documents)",
    attach_none: "No attachments yet",
    attach_count_fmt: "📎 {n} attachment(s)",
    confirm_del_attach: "Delete this attachment?",
    toast_attach_deleted: "Attachment deleted",
    toast_upload_fail_fmt: "Failed to upload {name}: {err}",

    pf_share_label: "Sharing",
    pf_vis_public: "🌐 Anyone with the link", pf_vis_private: "🔒 Private",
    pf_copy_link: "🔗 Copy link", pf_link_copied: "Link copied ✓",
    pf_private_notice: "🔒 This portfolio is private",
    pf_private_sub: "Only the owner can view this page",
    pf_private_owner_hint: "🔒 Private — only you can see this page",
  },
};

let CURRENT_LANG = "th";

function t(key, vars) {
  let text = (I18N[CURRENT_LANG] && I18N[CURRENT_LANG][key]) ?? I18N.th[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{${k}}`, v);
  return text;
}

function langLocale() {
  return CURRENT_LANG === "th" ? "th-TH" : "en-US";
}

function fmtDate(d, opts) {
  return new Intl.DateTimeFormat(langLocale(), opts).format(d);
}

/** แปลทุก element ที่มี data-i18n / data-i18n-ph / data-i18n-title */
function applyI18n(root = document) {
  root.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll("[data-i18n-ph]").forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  root.querySelectorAll("[data-i18n-title]").forEach((el) => { el.title = t(el.dataset.i18nTitle); });
}

/** ตั้งภาษาปัจจุบัน + แปลหน้าจอทันที */
function setLang(lang) {
  CURRENT_LANG = (lang === "en") ? "en" : "th";
  document.documentElement.lang = CURRENT_LANG;
  const label = $("#lang-label");
  if (label) label.textContent = t(CURRENT_LANG === "th" ? "lang_label_en" : "lang_label_th");
  applyI18n();
}

function getCookieLang() {
  const m = document.cookie.match(/(?:^|;\s*)lang=(th|en)/);
  return m ? m[1] : "th";
}

function setCookieLang(lang) {
  document.cookie = `lang=${lang};path=/;max-age=31536000;samesite=lax`;
}
