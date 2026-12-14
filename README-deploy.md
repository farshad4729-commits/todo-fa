# راهنمای انتشار دائمی (Render + Neon)

این پروژه اکنون «deploy-ready» است: بک‌اند Express هم UI را سرو می‌کند و هم API را، و دیتابیس در زمان اجرا خودش جدول را می‌سازد.

## ۱) ساخت دیتابیس Neon

1. به <https://neon.tech> برو و با GitHub/Google وارد شو.
2. یک Project بساز (منطقه نزدیک، مثلاً `aws-eu-central-1`).
3. از بخش **Connection Details** رشته‌ی اتصال را کپی کن؛ چیزی شبیه:
   ```
   postgresql://neondb_owner:XXXX@ep-xxx-xxx.eu-central-1.aws.neon.tech/neondb?sslmode=require
   ```
4. همین مقدار را فعلاً نگه دار (در Render به‌عنوان `CONNECTION_STRING` می‌گذاریم).

اختیاری برای تست محلی: آن را در `server/.env` بگذار، سرور را ری‌استارت کن و `npm run migrate` بزن تا داده‌های JSON فعلی منتقل شوند.

## ۲) انتشار روی Render

### گزینه A — از طریق GitHub (توصیه‌شده)
1. کد را در یک ریپازیتوری GitHub بگذار (این پوشه را push کن).
2. در <https://render.com> وارد شو → **New** → **Blueprint**.
3. ریپازیتوری را انتخاب کن؛ فایل `render.yaml` به‌طور خودکار خوانده می‌شود.
4. هنگام ساخت سرویس، مقدار `CONNECTION_STRING` را وارد کن.
5. بعد از Deploy، آدرس `https://todo-fa-xxxx.onrender.com` را می‌گیری.

### گزینه B — سرویس دستی
- **Runtime:** Node
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- **Health Check Path:** `/health`
- **Env Vars:** `CONNECTION_STRING` = رشته‌ی Neon

> پلن رایگان Render بعد از بی‌کاری خواب می‌رود؛ اولین درخواست چند ثانیه طول می‌کشد. برای همیشه بیدار ماندن به پلن پولی یا سرویس UptimeRobot نیاز است.

## ۳) بعد از انتشار

- `https://<your-app>.onrender.com/` → رابط کاربری
- `https://<your-app>.onrender.com/health` → وضعیت: باید `"db": true` و `"storage": "postgres"` باشد.
- جدول `tasks` در اولین اتصال به‌صورت خودکار ساخته می‌شود.
- دیگر نیازی به روشن ماندن سیستم شخصی نیست.

## چک‌لیست امنیتی

- [ ] فایل `server/.env` هرگز commit نشود (در `.gitignore` هست).
- [ ] لینک تانل موقت (`trycloudflare` / `lhr.life`) را عمومی نکن.
- [ ] برای استفاده چندکاربره، احراز هویت اضافه شود (در نسخه فعلی API باز است).
