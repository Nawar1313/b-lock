# Block — لوحة تحكم متجر بقالة

تطبيق إدارة متجر متكامل: داشبورد + مخزون + فواتير + عروض + مساعد ذكي يعمل **بدون إنترنت** و**بدون Docker**.

## الهيكل

```
b-lock/
├── frontend/      React + Vite + TypeScript + Tailwind  (port 5173)
├── backend-go/    Fiber + GORM — API رئيسي + WebSocket  (port 8080)
├── backend-py/    FastAPI + Ollama — وكيل ذكي           (port 8001)
├── db/            ملف SQLite واحد (block.db) يُنشأ تلقائياً
├── design/        النموذج البصري المرجعي (HTML)
└── scripts/       سكربتات setup/dev/db-reset
```

## المتطلبات (Windows)

- **Node.js 20+** — للفرونت
- **Go 1.22+** — للباك إند الرئيسي (يستخدم SQLite Pure-Go، لا حاجة لـ GCC أو CGO)
- **Python 3.11+** — للوكيل الذكي
- **Ollama** — للنموذج المحلي (`qwen2.5:3b`). تحميل من <https://ollama.com/download/windows>

> لا حاجة لـ Docker أو MySQL. قاعدة البيانات ملف SQLite محلي ينشئه Go عند أول إقلاع.

## التشغيل لأول مرة

```powershell
.\scripts\setup.ps1
```

السكربت يقوم بـ:
1. إنشاء `.env` من `.env.example` مع `JWT_SECRET` عشوائي
2. التحقق من Ollama وسحب `qwen2.5:3b`
3. تثبيت اعتماديات الفرونت + Go modules + Python venv

## التشغيل اليومي

```powershell
.\scripts\dev.ps1
```

يفتح 3 نوافذ متوازية للخدمات الثلاث. عند أول إقلاع لخدمة Go، يُنشأ ملف `db/block.db`، يُبنى الـ schema، وتُحقن بيانات تجريبية.

افتح <http://localhost:5173> ثم سجّل دخول بـ:
- **admin** / `admin123` (صلاحيات كاملة)
- **manager** / `admin123` (إدارة المنتجات والفواتير)
- **cashier** / `admin123` (إنشاء فواتير فقط)

## أوامر مفيدة

| الأمر | الوظيفة |
|---|---|
| `.\scripts\db-reset.ps1` | حذف ملف SQLite بالكامل (يُعاد إنشاؤه + بذر بياناته عند تشغيل Go التالي) |
| `.\scripts\ollama-check.ps1` | تأكد أن Ollama يعمل والنموذج محمّل |

## معمارية مختصرة

- **Go (8080):** كل CRUD + auth + WebSocket. يكتب ويقرأ من `db/block.db`. عند الإقلاع: `AutoMigrate` لبناء الجداول ثم `Seed` لبيانات تجريبية إن كانت قاعدة البيانات فارغة.
- **Python (8001):** خدمة وكيل ذكي. تستقبل رسائل، تستدعي Ollama، تستخدم أدوات تقرأ نفس ملف SQLite مباشرة (قراءة فقط) لإعطاء النموذج سياقاً (المخزون، المبيعات، إلخ). يردّ بالعربية.
- **Frontend:** يكلم Go للبيانات والوكيل عبر Python للمحادثة. كلاهما عبر Vite proxy في التطوير.
- **قاعدة البيانات:** SQLite في وضع WAL — يدعم قارئاً متعدداً وكاتباً واحداً. Go هو الكاتب الوحيد، Python يقرأ فقط.
