# قاعدة البيانات (SQLite)

ملف SQLite الوحيد للتطبيق:

```
db/block.db
```

يُنشأ تلقائياً عند أول تشغيل لخدمة Go، ويُملأ ببيانات تجريبية (مستخدمون، منتجات، فواتير، مبيعات، عروض، إعدادات).

- **الـ schema** يولّد عبر GORM `AutoMigrate` من النماذج في
  [`backend-go/internal/models/models.go`](../backend-go/internal/models/models.go).
- **بيانات الـ seed** في [`backend-go/internal/db/migrate.go`](../backend-go/internal/db/migrate.go).

لإعادة بناء قاعدة البيانات من الصفر:

```powershell
.\scripts\db-reset.ps1
```

السكربت يحذف `block.db` (مع `block.db-wal` و `block.db-shm`) فيُنشئ Go الملف من جديد عند أول طلب تالي.

## لماذا SQLite؟

- ملف واحد، صفر تكوين، لا حاجة لخادم أو Docker
- يدعم WAL لقراءات متزامنة سريعة
- متوفر في كل لغة برمجة شائعة
- مناسب لمتجر بقالة واحد (آلاف الفواتير يومياً يعمل بدون عناء)

كل من خدمة Go (الكاتبة الرئيسية) وخدمة Python للذكاء الاصطناعي (قراءة فقط) تشير إلى نفس الملف عبر `DATABASE_PATH` في `.env`.
