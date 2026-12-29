# Mindmap phát triển – study-english

Xem được trực tiếp trên GitHub, VS Code (Markdown Preview Mermaid) hoặc mermaid.live.

## 1. Mindmap tổng thể

```mermaid
mindmap
  root((study-english))
    Hiện có
      Backend NestJS hexagonal
        assessment: chấm phát âm
        vocabulary: tạo từ, ôn từ
        Adapter Azure / Fake
        ffmpeg → WAV 16k mono
      Frontend Next.js
        luyện phát âm, lịch sử
        từ vựng, ôn từ
      Deploy
        Oracle VM + Caddy
        Cloudflare Workers
        GitHub Actions
    P0 Chặn chạy thật
      ✓ Commit phần deploy
      ✓ Đọc đúng điểm Azure REST
      ✓ RLS cho mọi bảng
      ✓ Hạn mức chấm 24 giờ
      ✓ Body limit 10MB
      ✓ Health endpoint + healthcheck
      ✓ Auth JWT Supabase + rate limit
      ✓ Frontend đăng nhập Supabase Auth
      ✓ /words bảo vệ + theo chủ sở hữu
      Điền secrets và domain
    P1 Nền tảng
      Supabase Postgres
        ✓ model Word, Assessment
        ✓ migration trong CI
        ✓ kiểm chứng trên Postgres 17
      identity
        đăng ký / đăng nhập
        guest mode
      ✓ Tag image theo SHA
      ✓ CI cho pull request
      Logging + lỗi tập trung
    P2 Frontend MVP
      ✓ Ghi âm trình duyệt MediaRecorder
      ✓ Màn nhập câu mẫu
      ✓ Màn kết quả
        điểm tổng
        từng từ tô màu
        phoneme yếu nhất
      Gọi API từ NEXT_PUBLIC_API_URL
    P3 Tính năng học
      practice
        ✓ lịch sử bài chấm
        nghe lại bản ghi
        RecordingStoragePort
      vocabulary đầy đủ
        ✓ list
        sửa / xoá
        ✓ ôn tập lặp lại SRS
      Phân tích kỹ năng
        fluency
        intonation
        grammar
    P4 Mở rộng
      lesson
        guided practice
        luyện thi IELTS
      course / tổ chức
      billing
      Engine chấm tự host thay Azure
    Vận hành
      Backup DB
      ✓ Kiểm tra sức khoẻ mỗi 6 giờ
      Rollback
      Chi phí Azure
```

## 2. Phụ thuộc giữa các hạng mục (thứ tự làm)

```mermaid
flowchart TD
  A[Commit deploy + secrets + domain] --> B[Nâng body limit + health]
  B --> C[Deploy backend lần đầu, test thật với Azure]
  C --> D[Frontend MVP: ghi âm + hiện kết quả]
  C --> E[Prisma + Postgres]
  E --> F[identity]
  E --> G[Lưu lịch sử assessment]
  E --> H[vocabulary đầy đủ]
  F --> I[Rate limit theo user / billing]
  G --> J[practice: lịch sử + tiến bộ]
  H --> K[SRS ôn từ]
  D --> J
  J --> L[lesson / guided practice]
  L --> M[Luyện thi IELTS]
```

## 3. Checklist bước tiếp theo (gợi ý làm ngay)

- [ ] Push lên `main`; xác nhận hai workflow xanh.
- [ ] Chạy test Azure thật (xem `backend/README.md`) trước khi đặt `SPEECH_ASSESSMENT_PROVIDER=azure`.
- [ ] Tạo VM Oracle, DNS `api.<domain>`, `.env` trên VM, secrets/variable trên GitHub.
- [x] `GET /health`, `/health/ready`, healthcheck trong compose, body limit 10 MB.
- [x] Chọn Supabase; model Prisma + adapter + migration đã chạy đạt trên Postgres 17.
- [ ] Tạo project Supabase, chạy `prisma migrate deploy`, kiểm tra anon key không đọc được bảng nào.
- [x] Frontend: đăng nhập, ghi âm → chấm điểm, lịch sử, từ vựng, ôn từ.
- [ ] Thử end-to-end với Supabase thật + micro thật (Chrome và Safari/iOS).

## 4. Quyết định còn mở
| Câu hỏi | Lựa chọn |
|---|---|
| DB chạy ở đâu | **Đã chọn Supabase** (Neon là phương án thay) |
| Xác thực | **Đã chọn Supabase Auth** (email + mật khẩu); còn mở: Google OAuth, guest mode |
| Engine chấm lâu dài | Giữ Azure / model mã nguồn mở tự host (cần VM mạnh hơn) |
| Gửi audio | Giữ base64 JSON / chuyển multipart (tránh phình 33%, nhưng đụng cảnh báo `multer`) |
