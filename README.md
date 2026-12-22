<div align="center">

# ✏️ ألعاب الدفتر والقلم — Pen & Paper & Card Arcade (6 ألعاب)

**منصة ألعاب كلاسيكية عربية وعالمية بهوية الدفتر والقلم تضم 6 ألعاب متكاملة: النقاط والمربعات + لعبة X - O (مع الخارقة 9×9) + الشطرنج (FIDE) + السلم والثعبان المتحركة + لعبة ورق أونو (UNO) بكامل قواعدها + لعبة ورق 51 (هاند) العربية — مع غرف خاصة أونلاين، صوت ورسائل مباشرة، دعوة عبر رمز QR، ذكاء اصطناعي، وتجربة تطبيق جوال (PWA).**

[![العب الآن — Play Live](https://img.shields.io/badge/🎮_العب_الآن-Play_Live-1D4ED8?style=for-the-badge)](https://mosa0114.github.io/dots-and-boxes-game/)
[![Deploy to GitHub Pages](https://github.com/mosa0114/dots-and-boxes-game/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/mosa0114/dots-and-boxes-game/actions/workflows/deploy-pages.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![PWA Ready](https://img.shields.io/badge/PWA-Installable-15803D?style=flat-square)](https://mosa0114.github.io/dots-and-boxes-game/)

</div>

---

## 🎯 عن اللعبة (About)

**النقاط والمربعات (Dots & Boxes)** هي لعبة الورقة والقلم الكلاسيكية التي ابتكرها عالم الرياضيات الفرنسي *إدوارد لوكاس* في القرن التاسع عشر:
- يتناوب اللاعبون على رسم **خط واحد** بين نقطتين متجاورتين.
- من يغلق الضلع الرابع لأي مربع يكتب **رمزه أو حرفه** (مثل `ع` أو `M`) بداخله، يحصل على نقطة، ويأخذ **دوراً إضافياً** فوراً.
- الفائز في النهاية هو صاحب أكبر عدد من المربعات.

> 🌐 **رابط اللعبة المباشر:** [https://mosa0114.github.io/dots-and-boxes-game/](https://mosa0114.github.io/dots-and-boxes-game/)

---

## ✨ المميزات الرئيسية (Features)

| الميزة | التفاصيل |
| :--- | :--- |
| **🎲 مكتبة الألعاب (6 ألعاب متكاملة)** | قائمة منسدلة مصنّفة تجمع **ألعاب اللوح والاستراتيجية**: **النقاط والمربعات** (`Combo ×N` + `Hint` + وقت كلي)، **لعبة X - O** (4 أنماط تشمل **Ultimate 9×9**)، **الشطرنج** (FIDE + ساعة `3+2/5+0/10+0` + عرض تعادل + `Undo` + `Eval Bar` + `Replay`)، و**السلم والثعبان** (لوحة SVG متحركة بسلالم خشبية وثعابين منحنية ونرد متحرك وقفز خطوة بخطوة). و**ألعاب الورق**: **أونو (UNO)** (108 ورقة، `UNO!`، كشف `+2`، تحدّي `Wild +4`، تكديس اختياري) و**ورق 51 (هاند)** (106 ورقة + جوكران، نزول 51 نقطة، تركيب، استرجاع الجوكر، وهاند مضاعف)! |
| **👁️ وضع المُشاهد + بطولات Best of 3/5** | يمكن لأي صديق ثالث الانضمام للغرف الممتلئة كـ **مُشاهد مباشر** للدردشة والإيموجي والانضمام التلقائي بالجولة القادمة (الفائز يبقى)، مع دعم بطولات مصغّرة (`الأفضل من 3` / `الأفضل من 5`) وبطاقة نتيجة مصوّرة (`PNG`) للمشاركة في واتساب وملف إحصائيات وأوسمة محلي! |
| **📓 هوية الدفتر والقلم** | رسم يدوي طبيعي عبر **Rough.js** مع 3 ثيمات: **دفتر مسطّر بسلك أزرق**، **سبورة سوداء**، و**ورق مربعات هندسي**، وخطوط يدوية عربية وإنجليزية (`Aref Ruqaa` / `Caveat`). |
| **🌐 غرف خاصة أونلاين (2–4 لاعبين)** | إنشاء غرفة بكود قصير (`4` أحرف) + رابط دعوة مباشر + **رمز QR** للمسح من أي جوال + زر مشاركة واتساب. |
| **☁️ اتصال سحابي مستقر عبر Firebase** | يعمل على GitHub Pages عبر **Firebase Realtime Database (منفذ `443`)**؛ تُحفظ الغرفة على خوادم Google لمدة ساعتين وتعمل على أي شبكة `4G/5G/Wi-Fi` حتى لو خرج المضيف لتطبيق واتساب. |
| **👤 حساب ضيف بدون تسجيل دخول** | ينشئ التطبيق لكل جهاز معرّف حساب فريد تلقائياً (`G-XXXXXX`) يحفظ الاسم والرمز والإحصائيات (الفوز، المباريات، المربعات) بدون كلمة مرور. |
| **🛡️ منع التضارب والأخطاء** | خانتا الاسم والرمز فارغتان ليمليهما المستخدم بنفسه، مع منع تكرار الرموز أو ألوان الأقلام بين اللاعبين، ودعم إدخال الأرقام العربية (`٠-٩`) أو لصق رابط الدعوة كاملاً في خانة الكود. |
| **🏆 مجموع الجولات المتواصلة** | يحسب التطبيق تلقائياً مجموع المربعات وعدد مرات الفوز لكل لاعب عبر جميع الجولات المتواصلة (`الجولة #1، #2، #3...`) في الأونلاين والمحلي وضد الذكاء الاصطناعي. |
| **🎙️ صوت ورسائل مباشرة + حضور لحظي** | محادثة صوتية حية (`WebRTC Voice Chat`) مع كتم المايك والسماعة، شات نصي فوري مع عبارات سريعة وعداد رسائل غير مقروءة، وعلامة **`متصل` / `غير متصل`** لحظياً لكل لاعب. |
| **⚡ استجابة فورية بدون تأخير** | رسم فوري للخطوط على الشاشة (`0ms Optimistic UI`) مع مزامنة ذرية في الخلفية عبر Firebase و8 ألوان حبر مميزة. |
| **🤖 ذكاء اصطناعي بـ 3 مستويات** | **سهل**، **متوسط تكتيكي**، و**صعب** (خوارزمية Alpha-Beta ومنطق السلاسل Double-Deal) يعمل داخل `Web Worker` للحفاظ على سلاسة اللعب. |
| **👥 لعب محلي (Pass & Play)** | من 2 إلى 4 لاعبين على نفس الجوال أو التابلت بدون إنترنت. |
| **⚙️ تخصيص كامل للّعب** | أحجام شبكة متعددة (`3×3`، `4×4`، `5×5`، `6×6`)، بداية كلاسيكية أو عشوائية، مؤقت دور سريع (`Blitz`)، تفاعلات إيموجي، أصوات قلم تفاعلية، ودعم **العربية (RTL)** و**الإنجليزية (LTR)**. |
| **📱 تطبيق ويب قابل للتثبيت (PWA)** | يمكن تثبيته مباشرة على شاشة الجوال الرئيسية للعب كـ App مستقل. |

---

## 🗂️ هيكل المشروع (Project Structure)

```text
dots-and-boxes/
├── packages/
│   └── engine/          # محرك القواعد النقي لـ 6 ألعاب + الذكاء الاصطناعي + تصنيف ELO + عزل الأوراق Anti-Cheat + اختبارات Vitest (44 اختبار)
├── apps/
│   ├── web/             # واجهة React 19 + صالة Game Hub + تصميم مخصص لكل لعبة + Code-Splitting + Capacitor 7 (Android/iOS) + PWA
│   ├── server/          # خادم Node.js + Socket.IO مُعتمد مع State Projection لكل لاعب + CSPRNG + Rate Limiting + ترويسات OWASP/CSP
│   └── worker/          # خادم Cloudflare Workers + Durable Objects (SQLite + WebSockets + State Projection) جاهز للنشر الفوري
├── supabase/
│   └── migrations/      # مخطط PostgreSQL الإنتاجي + Row-Level Security (RLS) + دالة حفظ النتائج الذرية وتصنيف ELO
└── .github/workflows/
    └── deploy-pages.yml # بناء واختبار ونشر تلقائي على GitHub Pages
```

---

## 🚀 التشغيل المحلي (Local Development)

### المتطلبات
- **Node.js 20+** و **npm 10+**

### التثبيت والتشغيل
```bash
git clone https://github.com/mosa0114/dots-and-boxes-game.git
cd dots-and-boxes-game
npm install
npm run dev
```

- **واجهة التطوير (Vite):** `http://localhost:5173`
- **خادم الغرف المحلي (Socket.IO):** `http://localhost:3001`

### تشغيل الاختبارات والبناء
```bash
# بناء جميع الحزم (engine + server + web)
npm run build

# تشغيل اختبارات الوحدات (Vitest)
npm test

# تشغيل الخادم الإنتاجي محلياً (يخدم الواجهة والغرف معاً)
npm start
```

> 💡 **ملاحظة:** عند النشر على **GitHub Pages** يعمل التطبيق تلقائياً عبر **Firebase Realtime Database (Port 443)** بدون الحاجة لخادم Node.js، وعند التشغيل محلياً عبر `npm run dev` أو `npm start` يستخدم **Socket.IO** تلقائياً مع كشف عنوان الـ Wi-Fi المحلي (`LAN IP`) لمسح الـ QR من جوال آخر على نفس الشبكة.

---

## 🧰 التقنيات والمصادر المفتوحة (Tech Stack)

- **Core:** TypeScript, React 19, Vite 6, Tailwind CSS 4
- **Chess Engine:** [chess.js](https://github.com/jhlywa/chess.js) + Michniewski Piece-Square Tables & Alpha-Beta Quiescence AI
- **Hand-Drawn Graphics:** [Rough.js](https://github.com/rough-stuff/rough)
- **Realtime Multiplayer:** [Firebase Realtime Database](https://firebase.google.com/products/realtime-database) & [Socket.IO](https://github.com/socketio/socket.io)
- **QR & UX:** [qrcode.react](https://github.com/zpao/qrcode.react), [Lucide Icons](https://github.com/lucide-icons/lucide), [canvas-confetti](https://github.com/catdad/canvas-confetti)
- **Testing:** [Vitest](https://github.com/vitest-dev/vitest)
