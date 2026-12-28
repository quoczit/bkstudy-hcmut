import type {
  BtlProject,
  SlideDeck,
  SlideItem,
  SlideLayoutType,
  StudentUser,
} from '../types';

export const SLIDE_LAYOUT_OPTIONS: {
  id: SlideLayoutType;
  label: string;
  desc: string;
}[] = [
  { id: 'cover', label: 'Trang bìa HCMUT', desc: 'Logo BK, sọc chéo xanh, tên đề tài, lớp/nhóm & GVHD' },
  { id: 'team', label: 'Danh sách nhóm', desc: 'Bảng thành viên STT, Họ tên, MSSV, % đóng góp' },
  { id: 'agenda', label: 'Mục lục', desc: 'Tiêu đề MỤC LỤC trái + danh sách 4 chương bên phải' },
  { id: 'section-divider', label: 'Chuyển chương (Navy)', desc: 'Nền Navy đậm #0E2F76 + gạch cam + tên chương lớn' },
  { id: 'two-cards', label: '2 Thẻ song song', desc: '2 thẻ bo góc xanh nhạt, tiêu đề cam + gạch đầu dòng / công thức' },
  { id: 'three-cards', label: '3 Thẻ (Giữa Navy)', desc: '3 thẻ song song nổi bật thẻ giữa nền Navy + thanh kết luận' },
  { id: 'table', label: 'Bảng tổng hợp', desc: 'Bảng tiêu đề Navy + hàng xen kẽ + thanh kết luận dưới cùng' },
  { id: 'steps-flow', label: 'Lưu đồ các bước', desc: 'Khối dữ liệu trên + chuỗi 4–5 bước mũi tên (bước 3–4 Navy)' },
  { id: 'code-split', label: 'Mã nguồn 2 cột (Tối)', desc: '2 khung code nền tối #0F1D3A + tiêu đề vàng cam' },
  { id: 'formula-bullets', label: 'Công thức + Giải thích', desc: 'Khung công thức lớn ở trên + thẻ diễn giải bên dưới' },
  { id: 'thank-you', label: 'Trang cảm ơn (Navy)', desc: 'Nền Navy đậm #0E2F76 cảm ơn Thầy và các bạn' },
];

export function createSlideFromLayout(
  layout: SlideLayoutType,
  chapterNum = '1'
): SlideItem {
  const id = `sl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  switch (layout) {
    case 'cover':
      return {
        id,
        layout: 'cover',
        title: 'TÊN ĐỀ TÀI BÁO CÁO BÀI TẬP LỚN',
        subtitle: 'Môn học ĐHBK TP.HCM',
      };
    case 'team':
      return {
        id,
        layout: 'team',
        sectionLabel: 'THÔNG TIN NHÓM',
        chapterBadge: '0',
        title: 'Danh sách thành viên nhóm',
      };
    case 'agenda':
      return {
        id,
        layout: 'agenda',
        title: 'MỤC LỤC',
        bullets: [
          'CHƯƠNG I: MỞ ĐẦU',
          'CHƯƠNG II: CƠ SỞ LÝ THUYẾT',
          'CHƯƠNG III: MÔ PHỎNG & PHÂN TÍCH',
          'CHƯƠNG IV: KẾT LUẬN',
        ],
      };
    case 'section-divider':
      return {
        id,
        layout: 'section-divider',
        chapterBadge: `CHƯƠNG ${chapterNum === '2' ? 'II' : chapterNum === '3' ? 'III' : chapterNum === '4' ? 'IV' : 'I'}`,
        title: 'Tên chương lớn',
        subtitle: 'Mô tả ngắn gọn trọng tâm nội dung của chương',
      };
    case 'three-cards':
      return {
        id,
        layout: 'three-cards',
        sectionLabel: `${chapterNum}. NỘI DUNG`,
        chapterBadge: chapterNum,
        title: 'Ba trụ cột / Mục tiêu chính',
        cards: [
          {
            heading: 'Ý chính 1',
            bullets: ['Trình bày ngắn gọn khía cạnh thứ nhất.'],
          },
          {
            heading: 'Ý trọng tâm 2',
            bullets: ['Điểm nhấn cốt lõi hiển thị nổi bật trên nền Navy.'],
            highlight: true,
          },
          {
            heading: 'Ý chính 3',
            bullets: ['Trình bày ngắn gọn khía cạnh thứ ba.'],
          },
        ],
        callout: 'Kết luận ngắn gọn tổng hợp cả ba trụ cột trên.',
      };
    case 'table':
      return {
        id,
        layout: 'table',
        sectionLabel: `${chapterNum}. PHÂN TÍCH`,
        chapterBadge: chapterNum,
        title: 'Bảng tổng hợp & đối chiếu kết quả',
        tableHeaders: ['Tiêu chí / Giai đoạn', 'Phương pháp thực hiện', 'Kết quả & Đánh giá'],
        tableRows: [
          ['Giai đoạn 1', 'Xây dựng mô hình lý thuyết', 'Hoàn thiện công thức'],
          ['Giai đoạn 2', 'Tính toán & lập trình mô phỏng', 'Khớp số liệu đối chiếu'],
          ['Giai đoạn 3', 'Khảo sát tham số mở rộng', 'Đánh giá ưu nhược điểm'],
        ],
        callout: 'Kết quả mô phỏng trùng khớp với phân tích lý thuyết.',
      };
    case 'steps-flow':
      return {
        id,
        layout: 'steps-flow',
        sectionLabel: `${chapterNum}. QUY TRÌNH`,
        chapterBadge: chapterNum,
        title: 'Thiết lập bài toán & lưu đồ xử lý',
        formula: 'y = f(x_1, x_2, \\dots, x_n)',
        cards: [
          { heading: 'BƯỚC 1', bullets: ['Khởi tạo dữ liệu đầu vào'] },
          { heading: 'BƯỚC 2', bullets: ['Tiền xử lý & chuẩn hóa'] },
          { heading: 'BƯỚC 3', bullets: ['Tính toán mô hình chính'], highlight: true },
          { heading: 'BƯỚC 4', bullets: ['Kiểm chứng kết quả'], highlight: true },
          { heading: 'BƯỚC 5', bullets: ['Đánh giá & nhận xét'] },
        ],
      };
    case 'code-split':
      return {
        id,
        layout: 'code-split',
        sectionLabel: `${chapterNum}. MÃ NGUỒN`,
        chapterBadge: chapterNum,
        title: 'Mã nguồn chương trình mô phỏng',
        cards: [
          {
            heading: '%% CHƯƠNG TRÌNH CHÍNH',
            bullets: ['clear; clc;', '% Khởi tạo tham số', 'result = run_model(input);', 'disp(result);'],
          },
          {
            heading: '%% HÀM XỬ LÝ CỤC BỘ',
            bullets: ['function out = run_model(x)', '  % Xử lý thuật toán', '  out = x * 2;', 'end'],
          },
        ],
      };
    case 'formula-bullets':
      return {
        id,
        layout: 'formula-bullets',
        sectionLabel: `${chapterNum}. LÝ THUYẾT`,
        chapterBadge: chapterNum,
        title: 'Biểu thức toán học cốt lõi',
        formula: 'Y = \\sum_{i=1}^{n} w_i x_i',
        bullets: [
          'Ý nghĩa 1: Giải thích đại lượng đầu vào và trọng số.',
          'Ý nghĩa 2: Điều kiện ràng buộc và miền giá trị.',
          'Ý nghĩa 3: Ứng dụng trực tiếp trong bài toán của nhóm.',
        ],
      };
    case 'thank-you':
      return {
        id,
        layout: 'thank-you',
        title: 'Cảm ơn Thầy và các bạn đã lắng nghe',
        subtitle: 'Nhóm em xin nhận câu hỏi và góp ý',
      };
    case 'two-cards':
    default:
      return {
        id,
        layout: 'two-cards',
        sectionLabel: `${chapterNum}. NỘI DUNG`,
        chapterBadge: chapterNum,
        title: 'Phân tích 2 khía cạnh chính',
        cards: [
          {
            heading: 'Khía cạnh / Vấn đề A',
            bullets: [
              'Điểm nổi bật thứ nhất viết ngắn gọn.',
              'Điểm nổi bật thứ hai rõ ràng, súc tích.',
            ],
          },
          {
            heading: 'Giải pháp / Đề xuất B',
            bullets: [
              'Cách tiếp cận của nhóm để giải quyết bài toán.',
              'Ưu điểm chính về hiệu năng hoặc độ chính xác.',
            ],
          },
        ],
      };
  }
}

export function createInitialSlideDeck(
  user?: StudentUser | null,
  btl?: BtlProject | null
): SlideDeck {
  const now = new Date();
  const dateLabel = `TP.HCM, ${String(now.getMonth() + 1).padStart(
    2,
    '0'
  )}/${now.getFullYear()}`;

  const title = btl?.topicTitle || 'TÊN ĐỀ TÀI BÁO CÁO BÀI TẬP LỚN';
  const subjectName = btl?.courseName || 'Môn học ĐHBK TP.HCM';
  const classGroupLabel = btl
    ? `Lớp ${btl.classCode} – Nhóm ${btl.groupNumber}`
    : 'Lớp L01 – Nhóm 01';
  const advisorName = btl?.advisorName || 'GVHD: TS. ...';
  const members =
    btl && btl.members.length > 0
      ? btl.members.map((m) => ({
          fullName: m.fullName,
          studentId: m.studentId,
          contributionPct: m.contributionPct,
        }))
      : [
          {
            fullName: user?.fullName || 'Nguyễn Văn A',
            studentId: user?.studentId || '2610001',
            contributionPct: 100,
          },
        ];

  return {
    title,
    subjectName,
    classGroupLabel,
    advisorName,
    dateLabel,
    members,
    slides: [
      createSlideFromLayout('cover'),
      createSlideFromLayout('team'),
      createSlideFromLayout('agenda'),
      {
        ...createSlideFromLayout('two-cards', '1'),
        sectionLabel: '1. MỞ ĐẦU',
        title: '1.1. Đặt vấn đề & Cách tiếp cận',
      },
      {
        ...createSlideFromLayout('three-cards', '1'),
        sectionLabel: '1. MỞ ĐẦU',
        title: '1.2. Mục tiêu nghiên cứu đề tài',
      },
      {
        ...createSlideFromLayout('section-divider', '2'),
        chapterBadge: 'CHƯƠNG II',
        title: 'Cơ sở lý thuyết & nguyên lý',
        subtitle: 'Các kiến thức nền tảng và mô hình toán học áp dụng',
      },
      {
        ...createSlideFromLayout('formula-bullets', '2'),
        sectionLabel: '2. CƠ SỞ LÝ THUYẾT',
        title: '2.1. Công thức & Mô hình cốt lõi',
      },
      {
        ...createSlideFromLayout('steps-flow', '3'),
        sectionLabel: '3. MÔ PHỎNG & PHÂN TÍCH',
        title: '3.1. Lưu đồ quy trình thực hiện',
      },
      {
        ...createSlideFromLayout('table', '3'),
        sectionLabel: '3. MÔ PHỎNG & PHÂN TÍCH',
        title: '3.2. Bảng đối chiếu kết quả',
      },
      {
        ...createSlideFromLayout('three-cards', '4'),
        sectionLabel: '4. KẾT LUẬN',
        title: 'Chương IV. Kết luận & hướng phát triển',
      },
      createSlideFromLayout('thank-you'),
    ],
    updatedAt: Date.now(),
  };
}
