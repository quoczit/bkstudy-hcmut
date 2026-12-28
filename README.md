# BKStudy — Cổng Học Tập Thông Minh HCMUT

Nền tảng hỗ trợ học tập toàn diện dành riêng cho sinh viên **Trường Đại học Bách Khoa TP.HCM (HCMUT)**.

**Tác giả:** Việt Trần

---

## Tính năng nổi bật

- **Xác thực sinh viên HCMUT**: Đăng ký & đăng nhập bằng email `@hcmut.edu.vn`, bắt buộc xác nhận hộp thư trường và ràng buộc 1 MSSV / 1 tài khoản chống tài khoản ảo (Supabase Auth + RLS).
- **Quản lý Chương trình đào tạo & Môn học**: Tích hợp chương trình đào tạo theo Khoa/Ngành ĐHBK (hỗ trợ sinh viên năm nhất *Chưa phân ngành* chọn định hướng), thêm/xóa môn linh hoạt theo từng học kỳ.
- **Thời khóa biểu thông minh**: Tự nhận diện bảng TKB MyBK & trang Đăng ký môn học (ĐKMH), quản lý nhiều bảng lịch song song, chỉnh sửa trực tiếp giờ/phòng/màu và xuất sang Google Calendar.
- **Bảng điểm & Cố vấn GPA (QĐ 2931/2933)**: Tải ảnh/PDF bảng điểm MyBK để tự tính GPA thang 10, thang 4, quy đổi điểm chữ chuẩn ĐHBK và lập lộ trình cải thiện GPA bằng Gemini AI.
- **Kho tài liệu cộng đồng & Ôn tập AI**:
  - Sinh viên tự tải lên, phân loại (*Giáo trình, Slide, Bài tập, Đề thi, Tóm tắt, BTL/Lab, Khác*), tìm kiếm không dấu, xem trước và tải về từ **Supabase Storage + Postgres**.
  - Trình đọc mục lục & chọn trang PDF hỗ trợ cả giáo trình **1000+ trang**, tóm tắt kiến thức & biên soạn bài tập tự luyện có lời giải từng bước.
- **Studio Báo cáo Bài tập lớn (BTL)**: Đúng quy chuẩn ĐHBK (bìa viền đôi, bảng phân công 7 cột, phiếu nhận xét GVHD, 4 chương La Mã), tùy biến văn phong/độ dài/công cụ mô phỏng AI, chế độ **GVHD chấm thử** và xuất file **Word (`.docx`)** chuẩn in ấn.
- **Studio Slide Thuyết trình nghệ thuật**: 12 phong cách biên tập & sân khấu, 4 kiểu bố cục bìa, 5 họa tiết đồ họa, tự do tùy biến màu chủ đạo/điểm nhấn, tạo trọn bộ slide từ **file PDF báo cáo BTL**, trình chiếu kèm lời thuyết trình và xuất **PowerPoint (`.pptx`)** đồng bộ 1-1.
- **Trợ lý học tập AI (Gemini)**: Giải bài tập Toán – Lý – Hóa – Kỹ thuật trực quan bằng LaTeX (KaTeX) có hỗ trợ ảnh đề bài.

---

## Cài đặt & Chạy local

```bash
npm install
```

Tạo file `.env.local` ở thư mục gốc:

```env
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<your-supabase-publishable-key>
GEMINI_API_KEY=<your-gemini-api-key>
```

> Lưu ý bảo mật: `GEMINI_API_KEY` **không** có tiền tố `VITE_` nên chỉ chạy ở phía server (`server/geminiMiddleware.ts` khi dev và Supabase Edge Function `gemini-assistant` khi deploy production), tuyệt đối không bị lộ ra trình duyệt.

Chạy chế độ phát triển:

```bash
npm run dev
```

Build bản production:

```bash
npm run build
```

---

## Triển khai lên Vercel

1. Import repository này vào [Vercel](https://vercel.com).
2. Khai báo 2 biến môi trường trên Vercel:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
3. Thêm `GEMINI_API_KEY` vào **Supabase Dashboard → Edge Functions → Secrets** cho function `gemini-assistant`.
4. Cập nhật **Site URL** & **Redirect URLs** trong **Supabase Dashboard → Authentication → URL Configuration** theo tên miền của bạn.
