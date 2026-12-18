(() => {
  const keys = ["page-title", "hero-title", "hero-description", "jft-title", "jft-description", "footer-programs"];
  const copy = {"id":["JLPT, JFT-Basic, dan Tokutei Ginou 1 & 2 | MANABIGON","Persiapan JLPT, JFT-Basic, dan Tokutei Ginou","Temukan materi bahasa Jepang, simulasi JFT-Basic, dan persiapan ujian sesuai bidang kerja Anda.","Simulasi JFT-Basic","50 soal · 60 menit · Tanpa login","JLPT · JFT-Basic · Tokutei Ginou 1 · Tokutei Ginou 2"],"en":["JLPT, JFT-Basic, and Specified Skilled Worker 1 & 2 | MANABIGON","Prepare for JLPT, JFT-Basic, and Specified Skilled Worker exams","Explore Japanese study materials, a JFT-Basic practice test, and exam prep for your field.","JFT-Basic Practice Test","50 questions · 60 minutes · No sign-in","JLPT · JFT-Basic · Specified Skilled Worker 1 · Specified Skilled Worker 2"],"ja":["JLPT・JFT-Basic・特定技能1号／2号 | MANABIGON","JLPT・JFT-Basic・特定技能の試験対策","日本語の学習教材、JFT-Basicの模擬試験、分野別の試験対策をご利用いただけます。","JFT-Basic 模擬試験","50問・60分・ログイン不要","JLPT・JFT-Basic・特定技能1号・特定技能2号"],"my":["JLPT၊ JFT-Basic နှင့် သတ်မှတ်ကျွမ်းကျင်လုပ်သား ၁ နှင့် ၂ | MANABIGON","JLPT၊ JFT-Basic နှင့် သတ်မှတ်ကျွမ်းကျင်လုပ်သား စာမေးပွဲပြင်ဆင်မှု","ဂျပန်ဘာသာ သင်ထောက်ကူပစ္စည်းများ၊ JFT-Basic အစမ်းစာမေးပွဲနှင့် မိမိလုပ်ငန်းကဏ္ဍအလိုက် စာမေးပွဲပြင်ဆင်မှုများကို လေ့လာပါ။","JFT-Basic အစမ်းစာမေးပွဲ","မေးခွန်း ၅၀ · မိနစ် ၆၀ · အကောင့်ဝင်ရန် မလိုပါ","JLPT · JFT-Basic · သတ်မှတ်ကျွမ်းကျင်လုပ်သား ၁ · သတ်မှတ်ကျွမ်းကျင်လုပ်သား ၂"],"th":["JLPT, JFT-Basic และทักษะเฉพาะทาง 1 และ 2 | MANABIGON","เตรียมสอบ JLPT, JFT-Basic และทักษะเฉพาะทาง","ค้นหาสื่อเรียนภาษาญี่ปุ่น แบบทดสอบจำลอง JFT-Basic และเนื้อหาเตรียมสอบตามสาขางานของคุณ","แบบทดสอบจำลอง JFT-Basic","50 ข้อ · 60 นาที · ไม่ต้องเข้าสู่ระบบ","JLPT · JFT-Basic · ทักษะเฉพาะทาง 1 · ทักษะเฉพาะทาง 2"]};
  function render(locale) {
    const values = Object.hasOwn(copy,locale) ? copy[locale] : copy.id;
    // Standalone quizzes have their own language switch, without the site translator.
    for (const el of document.querySelectorAll('[data-footer-copy]')) {
      const text = JSON.parse(el.dataset.footerCopy)[locale];
      if (!text) continue;
      if (el.hasAttribute('aria-label')) el.setAttribute('aria-label',text);
      else el.textContent=text;
    }
    keys.forEach((key,i) => {
      const el = document.querySelector('[data-home-jft-copy="' + key + '"]');
      if (el && el.textContent !== values[i]) el.textContent = values[i];
    });
  }
  document.addEventListener('mb-language-change', e => render(e.detail.lang));
  render(document.documentElement.lang);

  const whatsappMenu = document.querySelector('.whatsapp-float');
  if (!whatsappMenu) return;
  document.addEventListener('click', event => {
    if (whatsappMenu.open && !whatsappMenu.contains(event.target)) whatsappMenu.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && whatsappMenu.open) {
      if (whatsappMenu.contains(document.activeElement)) whatsappMenu.querySelector('summary').focus();
      whatsappMenu.open = false;
    }
  });
})();
