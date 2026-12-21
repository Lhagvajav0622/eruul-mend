# Эрүүл мэнд - Backend

AI-аар анхан шатны зөвлөгөө өгөх, эмнэлгийн цаг захиалах, эм болон цусан дахь сахарын бүртгэл хөтлөх апп-ын backend.
Харааны бэрхшээлтэй хэрэглэгчид зориулсан (үсгийн хэмжээ, өндөр ялгарал, дуугаар уншуулах, "миний өмнөөс ярих").

| | |
|---|---|
| Framework | Next.js 15 (App Router, Route Handlers) |
| Өгөгдлийн сан | PostgreSQL - [Neon](https://neon.tech) |
| ORM | Drizzle ORM + drizzle-kit (migration) |
| Нэвтрэлт | Утасны дугаар + 6 оронтой OTP → JWT (cookie эсвэл `Authorization: Bearer`) |
| Шалгалт | Zod |
| Тест | Vitest + PGlite (санах ойн Postgres, DB шаардлагагүй) |

## Эхлүүлэх

```bash
npm install
cp .env.example .env        # DATABASE_URL, AUTH_SECRET-ээ бөглөнө
npm run db:migrate          # хүснэгтүүд үүсгэх
npm run db:seed             # туршилтын эмнэлэг, эмч, хэрэглэгч
npm run dev                 # http://localhost:3000
```

`http://localhost:3000` хуудсанд бүх API-н жагсаалт харагдана.

### Орчны хувьсагч

| Нэр | Тайлбар |
|---|---|
| `DATABASE_URL` | Neon → Connection details → **Pooled** connection string |
| `DIRECT_URL` | Neon → **Direct** connection (migration-д). Хоосон бол `DATABASE_URL` ашиглана |
| `AUTH_SECRET` | JWT нууц түлхүүр, 32+ тэмдэгт (`openssl rand -base64 32`) |
| `GEMINI_API_KEY` | Байвал Gemini API-г ашиглана (туршилтад). Үнэгүй хувилбарт жинхэнэ өвчтөний мэдээлэл бүү илгээ |
| `AI_MODEL` | Загвар (Gemini-д анхдагч `gemini-3.1-flash-lite`, Gateway ашиглах бол заавал тохируулна). Vercel дээр OIDC-оор нэвтэрнэ, бусад газар `AI_GATEWAY_API_KEY`. `AI_DISABLED=true` бол унтраана |
| `PAYMENT_MODE` | `live` бол жинхэнэ QPay (`QPAY_USERNAME`, `QPAY_PASSWORD`, `QPAY_INVOICE_CODE`, sandbox-д `QPAY_BASE_URL`). Бусад үед туршилтын горим |
| `OTP_DEV_MODE` | `true` бол OTP кодыг хариунд `devCode` болгож буцаана. Production-д `false` |
| `VERIFY_MN_KEY` | Verify.MN түлхүүр. Байвал нэвтрэх кодыг SMS-ээр (Notify, `otp.login`) илгээнэ. SMS яваагүй үед `OTP_DEV_MODE=true` бол код хариунд буцна |
| `OTP_DEV_PHONES` | SMS явуулахгүй туршилтын дугаарууд (таслалаар). Туршилтын 88112233, 99119911, 99119922 үргэлж орно |

### Туршилтын хэрэглэгч (seed)

| Утас | Эрх |
|---|---|
| `88112233` | Өвчтөн - Бат Сараа (эм, сахарын бүртгэлтэй) |
| `99119911` | Админ - эмнэлгийн самбар |

## Скриптүүд

| Команд | |
|---|---|
| `npm run dev` | Хөгжүүлэлтийн сервер |
| `npm run build` / `start` | Production build |
| `npm test` | Бүх тест (unit + API integration) |
| `npm run typecheck` | TypeScript шалгах |
| `npm run db:generate` | `src/db/schema.ts` өөрчилсний дараа шинэ migration үүсгэх |
| `npm run db:migrate` | Migration-уудыг DB-д хэрэгжүүлэх |
| `npm run db:seed` | Туршилтын өгөгдөл |
| `npm run db:studio` | DB-г браузерт харах |

## API

Бүх хариу JSON. Алдаа: `{ "error": "CODE", "message": "..." }`.

### Нэвтрэх
| | | |
|---|---|---|
| `POST` | `/api/auth/otp/request` | `{ phone }` - код илгээх (1 минутад 1 удаа) |
| `POST` | `/api/auth/otp/verify` | `{ phone, code }` → `{ user, token, isNew }` + session cookie. 3 удаа буруу бол түгжинэ |
| `POST` | `/api/auth/logout` | |

### Профайл
| | | |
|---|---|---|
| `GET` | `/api/me` | Профайл, хүртээмж, гэр бүл |
| `PATCH` | `/api/me` | `name, registerNo (УБ95031212), bloodType, allergies, locale (mn/en), textSize, highContrast, readAloud, speakForMe, reduceMotion, haptics, onboardingSeen` |
| `GET` `POST` | `/api/me/family` | Гэр бүлийн гишүүд (тэдний өмнөөс цаг авна) |
| `POST` | `/api/triage/:id/chat` | AI-тай чөлөөтэй ярилцаж, тодруулах асуулт асууна. Хангалттай бол дараагийн асуулт эсвэл дүн |
| `POST` `GET` | `/api/appointments/:id/payment` | QPay нэхэмжлэл үүсгэх (QR, банкны апп) / төлөгдсөн эсэхийг шалгах |
| `POST` | `/api/appointments/:id/payment/test-pay` | Зөвхөн туршилтын горимд төлөгдсөнд тооцох |
| `GET` `POST` | `/api/payments/qpay/callback?appt=` | QPay-ийн мэдэгдэл (QPay-ээс дахин шалгаж баталгаажуулна) |
| `GET` | `/api/packages` | Багц үйлчилгээ (Бүтэн биеийн шинжилгээ гэх мэт) |
| `GET` | `/api/appointments/:id/ics?t=` | Хуанлид нэмэх (.ics). `t` нь захиалгын `calendarToken` |
| `POST` | `/api/ai/transcribe` | Дуут горим: бичсэн дууг (base64) текст болгоно (Gemini) |
| `GET` | `/api/me/history` | Өнгөрсөн үзлэг, AI үнэлгээ |
| `GET` | `/api/notifications` | Ойрын цаг, эм уух цаг, цуцлагдсан цаг |

### AI үнэлгээ
Нэвтрэлгүй ашиглаж болно. 7 хүртэл асуулт асууна; улаан тэмдэг (цээж өвдөх, амьсгаа давчдах…) илэрвэл шууд **103** гэж дүгнэнэ.

| | | |
|---|---|---|
| `POST` | `/api/triage` | Эхлүүлэх → `{ id, guestToken, question, progress: { current: 1, total: 7 } }` |
| `POST` | `/api/triage/:id/answer` | `{ questionId, value, guestToken? }` → дараагийн асуулт эсвэл `result: { urgency, specialty, reasons }` |
| `GET` | `/api/triage` | Өмнөх үнэлгээнүүд |

`urgency`: `EMERGENCY` (103) · `TODAY` (өнөөдөр эмчид) · `SOON` (ойрын өдрүүдэд) · `SELF_CARE` (гэртээ, 3 хоногийн дараа сануулна).
Одоогоор дүрэмд суурилсан (`src/lib/triage.ts`). Дараа нь LLM холбож болно.

### Цаг захиалга
| | | |
|---|---|---|
| `GET` | `/api/departments?lang=en` | Тасгууд |
| `GET` | `/api/doctors?department=internal&q=бат` | Эмч хайх |
| `GET` | `/api/doctors/:id/slots?date=2026-12-01` | Сул цаг (Улаанбаатарын цагаар) |
| `GET` | `/api/appointments?scope=upcoming\|past` | Миний захиалгууд |
| `POST` | `/api/appointments` | `{ doctorId, startsAt, reason?, familyMemberId?, assessmentId? }`. Давхар захиалга → `409 SLOT_TAKEN` |
| `GET` `DELETE` | `/api/appointments/:id` | Дэлгэрэнгүй / цуцлах |

### Эм, цусан дахь сахар
| | | |
|---|---|---|
| `GET` `POST` | `/api/medications` | Миний эмүүд / эм нэмэх (`name, form, strength, times[], days[], shape, color…`) |
| `PATCH` `DELETE` | `/api/medications/:id` | |
| `GET` | `/api/medications/today?date=` | Өдрийн хуваарь: Өглөө / Өдөр / Орой, уусан тоо |
| `POST` | `/api/medications/:id/logs` | `{ scheduledAt, status: TAKEN\|SKIPPED }` |
| `GET` `POST` | `/api/glucose` | NFC мэдрэгч эсвэл гараар. `level`: `LOW` < 3.9 ≤ `NORMAL` ≤ 10.0 < `HIGH` |

### Эмнэлгийн самбар (ADMIN / DOCTOR)
| | | |
|---|---|---|
| `GET` | `/api/admin/stats?date=` | Өдрийн KPI |
| `GET` `POST` | `/api/admin/doctors` | Эмч нар (нуусныг ч), эмч нэмэх |
| `PATCH` | `/api/admin/doctors/:id` | Эмч засах, апп-д харагдах эсэх |
| `GET` | `/api/admin/schedule?doctorId=&from=` | 7 хоногийн хуваарь (сул, захиалгатай, хаасан) |
| `POST` `DELETE` | `/api/admin/schedule-blocks[/:id]` | Цаг хаах, буцааж нээх |
| `POST` | `/api/admin/appointments` | Ресепшнээс цаг авах (утасны дугаараар) |
| `GET` `POST` `PATCH` `DELETE` | `/api/admin/packages[/:id]` | Багц үйлчилгээ удирдах |
| `GET` `POST` `DELETE` | `/api/admin/staff[/:id]` | Ажилтан, эрх |
| `GET` | `/api/admin/patients?q=&days=` | Өвчтөнүүд, сүүлийн ба дараагийн үзлэг |
| `GET` | `/api/admin/patients/:id` | Өвчтөний профайл: үзлэг, AI үнэлгээ, эм, сахар |
| `GET` | `/api/admin/reports?days=30` | Тайлан: өдрөөр, тасгаар, төлөвөөр |
| `POST` | `/api/admin/patients/:id/medications` | Эмч жор бичнэ (өвчтөний апп-д сануулга болно) |
| `GET` | `/api/admin/appointments?date=&status=&department=&doctorId=&urgency=` | Захиалгууд |
| `PATCH` | `/api/admin/appointments/:id` | `{ status, doctorNote }` |

### Бусад
| | | |
|---|---|---|
| `GET` | `/api/i18n?lang=en` | Апп-ын бүх текст |
| `GET` | `/api/health` | Сервер, DB шалгах |

## Хэл (Монгол / English)

`messages/mn.json`, `messages/en.json` нь Figma Hi-Fi файлын **Language** variable collection-той ижил текстүүд.
Figma дээр текст нэмбэл энд ижил key-ээр нэмнэ. Хэрэглэгчийн сонгосон хэл `users.locale`-д хадгалагдана.

## Бүтэц

```
src/
  app/api/…        Route handler-ууд
  db/schema.ts     Хүснэгтүүд (Drizzle)
  db/seed.ts       Туршилтын өгөгдөл
  lib/auth.ts      OTP, JWT, эрх шалгах
  lib/triage.ts    AI үнэлгээний асуулт, дүгнэлт
  lib/slots.ts     Сул цаг тооцоолох
  lib/meds.ts      Өдрийн эмийн хуваарь
drizzle/           SQL migration-ууд
messages/          mn / en текст
tests/             Vitest
```

## Vercel дээр байршуулах

1. [vercel.com/new](https://vercel.com/new) → энэ repo-г import хийнэ.
2. Environment Variables: `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `OTP_DEV_MODE=false`, `CORS_ORIGINS` (гар утасны вэб аппын домэйн, таслалаар).
3. Deploy. Schema өөрчлөгдөх бүрт `npm run db:migrate`.

## Дараагийн алхам

- SMS үйлчилгээ холбох (`src/lib/auth.ts` → `requestOtp`)
- QPay төлбөр
- AI үнэлгээнд LLM холбох
- Эмийн сануулгын push мэдэгдэл
