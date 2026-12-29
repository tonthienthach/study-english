# Floor plan – study-english

> Đặc tả hiện trạng (snapshot) của dự án, cập nhật 2026-12-29 (sửa adapter Azure, RLS, hạn mức, lịch sử luyện tập, ôn từ).
> Phần "Hiện có" là sự thật trong repo; phần "Chưa có" là khoảng trống đã xác minh.

## 1. Mục tiêu sản phẩm
Ứng dụng học tiếng Anh, hướng đầu tiên là **chấm phát âm** (pronunciation assessment) và **từ vựng**.
Yêu cầu tính năng tham khảo nằm ở `docs/clean-room/elsa-speech-analyzer-feature-inventory.md`
(clean-room: chỉ lấy hành vi, không sao chép code/asset/model).

## 2. Cấu trúc repo (monorepo, 2 app độc lập)

```
study-english/
├─ backend/            NestJS 12 + TypeScript 6, ESM, Vitest, oxlint
│  ├─ src/modules/
│  │   ├─ assessment/  chấm phát âm  (hexagonal đầy đủ)
│  │   └─ vocabulary/  từ vựng + ôn lặp lại ngắt quãng (hexagonal)
│  ├─ src/shared/      entity.base, use-case interface, auth, config, http, persistence
│  ├─ prisma/          schema.prisma (Word, PronunciationAssessment) + migrations/
│  ├─ test/            e2e; external-tools.e2e-spec.ts chạy ffmpeg/Azure thật khi có biến TEST_*
│  └─ Dockerfile       multi-stage node:24, cài ffmpeg, chạy user node, cổng 3000
├─ frontend/           Next.js 16.5 + React 19 + Tailwind 4 (App Router)
│  ├─ src/app/         / (giới thiệu), /practice (ghi âm + chấm), /history (lịch sử), /words (từ vựng), /review (ôn từ)
│  ├─ src/components/  AuthGate (đăng nhập Supabase), PracticeClient, HistoryClient, WordsClient, ReviewClient, ScoreView, Nav; test đặt cạnh file (*.test.tsx)
│  ├─ src/lib/         api.ts (gắn Bearer token, map lỗi theo `code`/HTTP status), use-load, use-recorder, use-session
│  ├─ wrangler.jsonc   Worker "study-english-web" (OpenNext)
│  └─ open-next.config.ts
├─ deploy/oracle/      docker-compose (backend + Caddy), Caddyfile, setup-vm.sh, .env.example
├─ .github/workflows/  backend-deploy.yml, frontend-deploy.yml
└─ docs/               clean-room inventory, tài liệu này
```

## 3. Mô hình backend (Hexagonal / Ports & Adapters)

Mỗi module chia 4 lớp, phụ thuộc chỉ hướng vào trong:
`presentation → application → domain`, `infrastructure` cài đặt các *out port*.

```mermaid
flowchart LR
  C[Client] -->|POST /assessments/pronunciation| CTRL[AssessmentController<br/>presentation]
  CTRL --> UC[AssessPronunciationUseCase<br/>application]
  UC --> PC[[AudioConverterPort]]
  UC --> PS[[SpeechAssessmentPort]]
  UC --> PR[[AssessmentRepositoryPort]]
  UC --> DOM[(Domain: PronunciationAssessment<br/>Score VO, errors)]
  PC -.-> FF[FfmpegAudioConverter]
  PC -.-> PT[PassthroughAudioConverter]
  PS -.-> AZ[AzureSpeechAssessmentAdapter]
  PS -.-> FK[FakeSpeechAssessmentAdapter]
  PR -.-> PG[PrismaAssessmentRepository → Supabase Postgres]
  PR -.-> MEM[InMemoryAssessmentRepository<br/>khi không có DATABASE_URL]
```

### Module `assessment`
| Mục | Giá trị |
|---|---|
| Endpoint | `POST /assessments/pronunciation` (chấm); `GET /assessments` (50 bài gần nhất của chính user, mới nhất trước) |
| Body | `referenceText` (tối đa 500 ký tự), `audioBase64` (JSON, không multipart), `mimeType?` (`audio/*`, mặc định `audio/wav`), `locale?` (dạng `en-US`, mặc định `en-US`) |
| Response | `id, referenceText, createdAt, overall, accuracy, fluency, completeness, words[{word,score,phonemes[]}]` (thang 0-100) |
| Luồng | audio rỗng → `InvalidAudioError`; convert → WAV 16 kHz mono (ffmpeg đọc file tạm, chỉ nhận WebM/MP4/Ogg/WAV, tối đa 15 s); dài hơn 30 s → từ chối; trừ hạn mức 24 giờ; gọi engine chấm (tối đa 20 s); tạo entity (overall = trung bình 3 điểm); lưu repo |
| Chọn adapter | `SPEECH_ASSESSMENT_PROVIDER=azure|fake` (mặc định fake); `AUDIO_CONVERTER=ffmpeg|none` (mặc định none) |
| Lưu trữ | Prisma → bảng `pronunciation_assessments` (words/phonemes là JSONB, `owner_id` = Supabase user id); in-memory nếu không có `DATABASE_URL` |
| Lỗi domain | filter trả `{statusCode, code, message}`: `INVALID_AUDIO` 400, `AUDIO_TOO_LONG` 413, `UNDECODABLE_AUDIO`/`NO_SPEECH` 422, `DAILY_QUOTA_EXCEEDED` 429, `ASSESSMENT_UNAVAILABLE` 502/503. Nguyên nhân nội bộ chỉ ghi log |
| Định dạng Azure | REST short audio trả điểm **phẳng** (`NBest[0].AccuracyScore`), khác JSON lồng `PronunciationAssessment` của Speech SDK. Thiếu điểm thì báo lỗi, không quy về 0 |

### Module `vocabulary`
`POST /words` {term, meaning} và `GET /words`. Cùng `AuthGuard` + rate-limit (60 lần/phút/user) như endpoint chấm. Mỗi từ thuộc về một chủ sở hữu (`owner_id` = Supabase user id): user chỉ thấy từ của mình, `ownerId` không lộ ra response. Dev mode (không cấu hình auth) dùng owner `anonymous`. `term` tối đa 100 ký tự, `meaning` tối đa 500. Trùng cả từ lẫn nghĩa (không phân biệt hoa thường) → 409 `DUPLICATE_WORD`; một từ vẫn có thể có nhiều nghĩa. `GET /words?limit=&cursor=` trả mới nhất trước, tối đa 100 từ mỗi trang, `cursor` = id của từ cuối trang trước. Chưa có sửa/xoá.

Ôn tập theo hộp Leitner: `GET /words/due` (tối đa 20 từ đến hạn) và `POST /words/:id/review` {remembered}. Từ mới đến hạn ngay; mỗi lần nhớ thì chờ 1, 2, 4, 8, 16, 32 ngày; quên thì về đầu và ôn lại sau 1 ngày. Từ chưa đến hạn thì bỏ qua (bấm đúp không nhảy hộp); từ của người khác trả 404.

### Health
`GET /health` = liveness (không đụng DB; Docker healthcheck dùng cái này). `GET /health/ready` = readiness, kiểm tra kết nối DB, trả 503 nếu DB chết.

### Cấu hình (env) của backend
| Biến | Ý nghĩa |
|---|---|
| `PORT` | mặc định 3000 |
| `CORS_ORIGIN` | origin cho phép, phân tách bằng dấu phẩy; **để trống = chặn mọi cross-origin** |
| `SPEECH_ASSESSMENT_PROVIDER`, `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` | engine chấm; thiếu key khi chọn azure → app lỗi lúc khởi động (fail-fast) |
| `AUDIO_CONVERTER`, `FFMPEG_PATH` | image Docker đã đặt sẵn `ffmpeg` |
| `BODY_LIMIT` | giới hạn JSON body, mặc định `10mb` (Express mặc định 100kb không đủ cho audio base64) |
| `DATABASE_URL` | chuỗi kết nối Postgres (Supabase **Session pooler** cổng 5432, hoặc Neon **pooled**). `DIRECT_URL` dùng cho migrate (Neon: chuỗi direct). Trống = in-memory. TLS tự bật và **xác minh chứng chỉ** với host không phải localhost (CA công khai + CA gốc của Supabase đi kèm mã nguồn). `DATABASE_SSL=false` để tắt, `no-verify` để mã hoá mà không xác minh. Không gắn `?sslmode=` |
| `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_SECONDS` | giới hạn tần suất chấm mỗi user, mặc định 10 lần/60 s; để trống = mặc định |
| `ASSESSMENT_DAILY_LIMIT` | số lần gọi engine chấm mỗi user trong 24 giờ, mặc định 100, `0` = không giới hạn. Tính cả lần không ra điểm (có thể vẫn bị tính phí). Đếm trong bảng `assessment_quotas` bằng một câu upsert nguyên tử nên request song song không vượt được |
| `DIRECT_URL` | chỉ cho `prisma migrate` (mặc định dùng `DATABASE_URL`) |

## 4. Mô hình deploy (free tier)

```mermaid
flowchart LR
  Dev[git push main] --> GHA[GitHub Actions]
  GHA -->|backend/**| T[tsc + lint + unit + migrate + e2e<br/>Postgres 17 + ffmpeg thật]
  T --> B[buildx amd64+arm64] --> GHCR[(ghcr.io image)]
  GHA -->|scp compose+Caddyfile, ssh pull+up| VM
  subgraph VM[Oracle Always Free VM - Ubuntu]
    CADDY[Caddy :80/:443<br/>auto HTTPS] --> BE[backend :3000<br/>Node + ffmpeg]
  end
  GHCR --> VM
  GHA -->|frontend/**| LINT[eslint + tsc + vitest + build] --> OPN[opennextjs-cloudflare build+deploy]
  OPN --> CF[Cloudflare Worker<br/>study-english-web]
  User((Trình duyệt)) --> CF
  User -->|NEXT_PUBLIC_API_URL, CORS| CADDY
  BE --> AZ[(Azure Speech API)]
```

- Backend và frontend deploy **độc lập**, kích hoạt theo `paths` (cùng `workflow_dispatch`). Pull request chỉ chạy job `test`, không deploy.
- Thiếu secret `DIRECT_URL` thì deploy backend **dừng lại** (tránh code mới chạy trên schema cũ), trừ khi đặt biến `SKIP_MIGRATIONS=true`.
- `health-check.yml` gọi `/health/ready` mỗi 6 giờ: báo lỗi qua email GitHub khi hệ thống chết và giữ project Supabase không bị pause.
- Image được deploy theo tag commit SHA (`IMAGE_TAG` trong `.env` trên VM). Rollback: sửa `IMAGE_TAG` rồi `docker compose up -d`.
- Frontend gọi API trực tiếp từ trình duyệt, nên **CORS_ORIGIN phải khớp origin của Worker**.
- `NEXT_PUBLIC_API_URL` được nhúng lúc build → đổi domain API phải build/deploy lại frontend.

## 5. Điều kiện cần để deploy

### 5.1 Tài khoản & tài nguyên
| # | Điều kiện | Ghi chú |
|---|---|---|
| 1 | Tài khoản **Oracle Cloud** + VM Always Free (Ubuntu) | Ampere arm64 hoặc AMD amd64 đều chạy được (CI build cả hai). Có thể bị "out of capacity" khi tạo VM ARM |
| 2 | **Tên miền** + bản ghi A `api.<domain>` → IP VM | Bắt buộc: Caddy cần domain thật để cấp HTTPS |
| 3 | Tài khoản **Cloudflare** | Workers free; cần `ACCOUNT_ID` + API token quyền Workers edit |
| 4 | Tài khoản **Azure** + resource Speech (vùng `southeastasia`) | Chỉ khi dùng `azure`; không có thì chạy `fake` (điểm giả) |
| 5 | Repo **GitHub** (owner `tonthienthach`) | Image: `ghcr.io/tonthienthach/study-english-backend:${IMAGE_TAG}` trong compose |

### 5.2 Cấu hình trên VM
1. Mở **TCP 80/443** ở VCN Security List (OCI console) **và** iptables (script `setup-vm.sh` lo phần iptables).
2. Chạy `setup-vm.sh` (cài Docker + compose plugin, tạo `/opt/study-english`), đăng nhập lại để có group docker.
3. Tạo `/opt/study-english/.env` từ `deploy/oracle/.env.example` (`API_DOMAIN`, `CORS_ORIGIN`, `AZURE_*`...).

### 5.3 GitHub
| Loại | Tên | Dùng cho |
|---|---|---|
| Secret | `ORACLE_HOST`, `ORACLE_USER`, `ORACLE_SSH_KEY` | scp + ssh vào VM |
| Secret | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | deploy Worker |
| Secret | `DIRECT_URL` | migrate DB trước khi deploy (bắt buộc, trừ khi `SKIP_MIGRATIONS=true`) |
| Variable | `API_URL` | `NEXT_PUBLIC_API_URL` lúc build (thiếu → workflow fail sớm) |
| Quyền | Actions `packages: write` (đã khai trong workflow) | đẩy image lên GHCR |

### 5.4 Thứ tự chạy lần đầu
VM + DNS + `.env` → push backend (tạo image + chạy) → kiểm tra `https://api.<domain>` → đặt `API_URL` → push frontend → lấy URL `*.workers.dev` → điền vào `CORS_ORIGIN` trên VM → `docker compose up -d` lại.

## 6. Rủi ro / khoảng trống đã phát hiện (cần xử lý trước khi chạy thật)

| Mức | Vấn đề | Chi tiết |
|---|---|---|
| ~~Cao~~ Đã sửa | Giới hạn body | Nâng lên `BODY_LIMIT` (mặc định 10 MB), có e2e kiểm tra 200 KB qua, >10 MB bị 413 |
| ~~Cao~~ Đã sửa (chưa thử với token Supabase thật) | Auth/rate-limit | `AuthGuard` kiểm Supabase access token (JWKS qua `SUPABASE_URL`, hoặc HS256 qua `SUPABASE_JWT_SECRET`) rồi `UserThrottlerGuard` giới hạn theo user (quá thì 429 + `Retry-After`; chưa đăng nhập thì theo IP, Express `trust proxy`=1 phía sau Caddy). Với `provider=azure` mà thiếu cấu hình auth, app **không khởi động** trừ khi `AUTH_DISABLED=true`. Luồng JWKS đã chạy với issuer giả lập. Bộ đếm tần suất nằm trong bộ nhớ nên chỉ đúng khi chạy 1 instance |
| ~~Cao~~ Đã sửa, **chưa thử với khoá Azure thật** | Điểm Azure luôn bằng 0 | Adapter từng đọc định dạng của SDK thay vì REST. Nay test bằng mẫu trong tài liệu Microsoft; `external-tools.e2e-spec.ts` có test gọi Azure thật |
| ~~Cao~~ Đã sửa | Supabase Data API | Bảng trong `public` không bật RLS có thể đọc được bằng anon key (công khai). Mọi bảng nay bật RLS, không có policy; có test chặn bảng mới quên RLS. Backend nối bằng role sở hữu bảng nên không bị ảnh hưởng |
| Trung | Chi phí Azure | Đã có hạn mức theo user, nhưng ai cũng đăng ký được nhiều tài khoản: nên đặt budget alert trên Azure |
| ~~Trung~~ Đã sửa | Dữ liệu in-memory | Model, migration và adapter Prisma đã chạy đạt trên Postgres 17 thật (chưa thử trên Supabase). CI tạo Postgres tạm nên spec này không còn bị bỏ qua |
| ~~Trung~~ Đã sửa | Không có health endpoint | `/health`, `/health/ready`, compose có `healthcheck` và Caddy chờ backend healthy |
| ~~Trung~~ Đã sửa (chưa chạy trên VM) | Deploy dùng tag `:latest` | Deploy theo tag commit SHA, giữ image một tuần để rollback |
| ~~Trung~~ Đã làm (MVP) | Frontend | Đăng nhập/đăng ký email+mật khẩu (Supabase), ghi âm tối đa 29 s (API từ chối trên 30 s), hiển thị điểm tổng/3 chỉ số/từng từ/phoneme yếu, quản lý từ vựng. `next build` và bản build OpenNext cho Cloudflare đều chạy được trên máy này; đã chạy trên Chrome với micro giả lập; **chưa thử với Supabase thật, micro thật hay trên Safari/iOS** |
| Thấp | Image GHCR mặc định private | VM đăng nhập mỗi lần deploy bằng `GITHUB_TOKEN` – token chỉ sống trong job, không dùng được để `pull` sau đó (ví dụ restart tay) |
| Thấp | Audit npm | `multer`, `glob`/`undici` – xem `deploy/README.md` |

## 7. Quy ước kiến trúc để tiếp tục phát triển
1. Module mới = 4 thư mục `domain / application(ports in,out; use-cases) / infrastructure / presentation`.
2. Use case khởi tạo bằng `useFactory` trong module, inject bằng `Symbol` token – không dùng decorator Nest trong lớp application/domain.
3. Cổng ra mới (DB, storage, engine) luôn có adapter **fake/in-memory** để test e2e không cần mạng.
4. Lỗi domain là class riêng, map HTTP bằng exception filter của module.
5. Mỗi thay đổi hành vi có unit test (use case, adapter) + e2e (controller). Frontend: test component bằng Vitest + Testing Library.
6. Bảng mới phải `ENABLE ROW LEVEL SECURITY` ngay trong migration.
7. Chuỗi người dùng nhập đi qua `IsCleanText(max)` (`src/shared/http`).

## 8. Đánh giá các hạng mục đã chọn để deploy

Thang: 🟢 hợp lý, 🟡 chấp nhận được nhưng có rủi ro, 🔴 nên đổi nếu có điều kiện.

| Hạng mục | Đánh giá | Nhận xét |
|---|---|---|
| **Supabase Postgres** (DB) | 🟢 | Free 500 MB, đủ lâu cho từ vựng + kết quả chấm. Điểm cần nhớ: project free **tự pause sau ~7 ngày không hoạt động** (cần vào bật lại), **không có backup tự động** ở gói free, host direct chỉ IPv6 nên phải dùng Session pooler. Lợi thế về sau: có sẵn Auth và Storage (1 GB) cho module `identity` và lưu bản ghi âm. Phương án thay: Neon (scale-to-zero, cold start vài giây, không pause thủ công) |
| **Prisma 7 + driver adapter `pg`** | 🟢 | Hợp với hexagonal (adapter ẩn sau port). Cần Node ≥ 20.19 cho Prisma CLI (CI/Docker dùng Node 24 nên ổn; máy dev đang mặc định Node 20.18 sẽ lỗi `prisma generate`) |
| **Oracle Always Free VM** (backend) | 🟡 | Miễn phí thật và chạy được ffmpeg, nhưng: cần thẻ để đăng ký, ARM hay hết capacity, Oracle có thể **thu hồi instance nhàn rỗi** của Always Free, và bạn tự vá lỗi/OS. Dùng cho hobby thì ổn; nếu muốn bớt vận hành, dùng nền tảng container có free tier (ví dụ Google Cloud Run, cần billing account) thì khỏi cần VM + Caddy + domain riêng |
| **Caddy + domain** | 🟢 / 🟡 | Caddy rất gọn cho HTTPS tự động. Chi phí duy nhất là tên miền (~10 USD/năm); tạm thời có thể dùng host dạng `<ip>.sslip.io` để thử |
| **Cloudflare Workers (OpenNext)** | 🟡 | Free 100k request/ngày, rất nhanh. Rủi ro: gói hiện nén khoảng 1 MiB; gói free giới hạn kích thước Worker (~3 MiB nén) nên cần theo dõi khi app lớn. |
| **Azure Speech** (engine chấm) | 🟡 | Chất lượng tốt, có phoneme-level. Free tier (F0) chỉ có vài giờ audio/tháng (xác nhận lại trên trang giá hiện hành); vượt là tính tiền. API đã có auth, rate-limit và hạn mức 24 giờ theo user |
| **GitHub Actions + GHCR + ssh** | 🟡 | Đơn giản, không cần registry riêng. Hạn chế: build đa kiến trúc bằng QEMU chậm (arm64 có thể >10 phút) → build đúng kiến trúc của VM cho nhanh; package GHCR nên để public hoặc dùng PAT riêng cho VM; repo private chỉ có 2000 phút CI/tháng |
| **Audio base64 qua JSON** | 🟡 | Phình ~33%, tốn RAM. 10 MB đủ cho vài chục giây; nếu cần clip dài thì chuyển sang upload thẳng lên Supabase Storage rồi truyền URL |

### Khuyến nghị thứ tự xử lý
0. Đặt biến GitHub `SUPABASE_URL`, `SUPABASE_ANON_KEY` cho frontend (và `SUPABASE_URL` trên VM).
1. Tạo project Supabase, lấy **Session pooler** string, đặt `DATABASE_URL` (VM) và secret `DIRECT_URL` (GitHub; tên cũ `SUPABASE_DIRECT_URL` vẫn dùng được). Dùng Neon thì xem `deploy/README.md` mục 1b để CI chạy `prisma migrate deploy`.
2. Đặt `SUPABASE_URL` trên VM (bắt buộc khi dùng `azure`).
3. Chạy thử Docker build backend và `npm run preview` frontend ở máy có Docker/Node 24.
4. Lịch ping `/health/ready` đã có (`health-check.yml`), tự chạy khi biến `API_URL` được đặt. Còn thiếu: sao lưu DB.
