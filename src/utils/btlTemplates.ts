import type { BtlProject, BtlSection, Course, StudentUser } from '../types';

export const BTL_FORMAT_GUIDE = [
  {
    page: 'Trang bìa',
    title: 'Trang bìa khung viền đôi xanh dương + Logo BK + Bảng thành viên',
    detail:
      'ĐHQG TP.HCM → Trường ĐH Bách Khoa → Khoa → Logo BK → BÁO CÁO BÀI TẬP LỚN → Tên môn – Mã MH → Tên đề tài → Lớp – Nhóm – HK → GVHD → Bảng 4 cột (STT, Họ tên, MSSV, Nội dung đóng góp) → Ngày tháng năm.',
  },
  {
    page: 'Trang i',
    title: 'Báo cáo phân công nhiệm vụ & kết quả thực hiện (7 cột)',
    detail:
      'Bảng 7 cột: STT | HỌ VÀ TÊN | MSSV | NHIỆM VỤ | ĐÓNG GÓP (%) | ĐIỂM BTL | CHỮ KÝ; kèm thông tin liên hệ (Email, SĐT) và chữ ký xác nhận của Nhóm trưởng.',
  },
  {
    page: 'Trang ii',
    title: 'Nhận xét của Giảng viên hướng dẫn',
    detail:
      'Các dòng kẻ chấm để GVHD ghi nhận xét, ô Điểm đánh giá báo cáo bài tập lớn (số & bằng chữ), ngày tháng và chữ ký GVHD.',
  },
  {
    page: 'Trang iii – viii',
    title: 'Phần mở đầu (đánh số La Mã: iii, iv, v...)',
    detail:
      'Gồm Lời cảm ơn (iii), Tóm tắt bài báo cáo (iv), Mục lục (v–vi), Danh mục hình ảnh (vii), Danh mục bảng biểu (viii).',
  },
  {
    page: 'Trang 1 → hết',
    title: 'Nội dung chính 4 chương (đánh số Ả Rập: 1, 2, 3...)',
    detail:
      'CHƯƠNG I. MỞ ĐẦU · CHƯƠNG II. CƠ SỞ LÝ THUYẾT · CHƯƠNG III. MÔ PHỎNG / TRIỂN KHAI VÀ PHÂN TÍCH · CHƯƠNG IV. KẾT LUẬN · TÀI LIỆU THAM KHẢO (chuẩn IEEE [1], [2]...).',
  },
  {
    page: 'Định dạng chung',
    title: 'Times New Roman 13pt · Giãn dòng 1.5 · Lề 3.5 / 2.0 / 3.0 / 3.0 cm',
    detail:
      'Tiêu đề mục cấp 1 (1.) in đậm; cấp 2 (1.1.) in đậm nghiêng; hình ảnh đánh số Hình 3.1. kèm Nguồn; bảng đánh số Bảng 3.1.; mã nguồn đặt trong khung viền đen rõ ràng.',
  },
];

export function createDefaultBtlSections(
  courseName: string,
  courseCode: string,
  advisorName: string
): BtlSection[] {
  const subj = courseName || 'môn học';
  const adv = advisorName || 'Thầy/Cô giảng viên hướng dẫn';
  return [
    {
      id: 'loi-cam-on',
      title: 'LỜI CẢM ƠN',
      kind: 'front',
      content: `Trước hết, chúng em xin gửi lời cảm ơn chân thành đến ${adv}, giảng viên giảng dạy và hướng dẫn môn ${subj}${
        courseCode ? ` (${courseCode})` : ''
      }. Chúng em xin cảm ơn Thầy/Cô đã tận tâm truyền đạt những kiến thức nền tảng và phương pháp tư duy khoa học giúp nhóm hoàn thành bài tập lớn này.\n\nMặc dù nhóm đã cố gắng hoàn thành bài báo cáo với tinh thần nghiêm túc và trách nhiệm, do kiến thức và kinh nghiệm thực tế còn hạn chế nên bài làm khó tránh khỏi thiếu sót. Nhóm rất mong nhận được những ý kiến đóng góp quý báu từ Thầy/Cô để hoàn thiện hơn.\n\nChúng em xin chân thành cảm ơn!`,
    },
    {
      id: 'tom-tat',
      title: 'TÓM TẮT BÀI BÁO CÁO',
      kind: 'front',
      content: `[Trình bày khái quát bối cảnh bài toán, lý do nhóm chọn đề tài và cách tiếp cận chính trong 2 đoạn ngắn.]\n\nNội dung bài báo cáo được tổ chức thành 4 chương chính:\n• Chương I. Mở đầu\n• Chương II. Cơ sở lý thuyết\n• Chương III. Mô phỏng và phân tích bài toán\n• Chương IV. Kết luận`,
    },
    {
      id: 'chuong-1',
      title: 'CHƯƠNG I. MỞ ĐẦU',
      kind: 'chapter',
      content: `1. Giới thiệu đề tài\n[Nêu bối cảnh thực tiễn, bài toán cần giải quyết và mối liên hệ với kiến thức môn ${subj}.]\n\n2. Mục tiêu\nBáo cáo hướng tới các mục tiêu cụ thể sau:\n- Hệ thống hóa cơ sở lý thuyết liên quan đến đề tài.\n- Phân tích, tính toán kiểm chứng từng bước trên mô hình/bài toán cụ thể.\n- Lập trình mô phỏng hoặc thiết kế thực nghiệm, đối chiếu kết quả và rút ra nhận xét.\n\n3. Phương pháp tính toán / Quy trình thực hiện\nBước 1. Xác định dữ liệu đầu vào và các đại lượng cần khảo sát.\nBước 2. Thực hiện tính toán/phân tích lý thuyết bằng tay.\nBước 3. Xây dựng chương trình mô phỏng hoặc mô hình kiểm chứng.\nBước 4. Khảo sát thay đổi tham số, mở rộng bài toán và đánh giá kết quả.`,
    },
    {
      id: 'chuong-2',
      title: 'CHƯƠNG II. CƠ SỞ LÝ THUYẾT',
      kind: 'chapter',
      content: `1. Tổng quan về chủ đề nghiên cứu\n[Trình bày khái quát sự ra đời, vai trò và cơ chế hoạt động cốt lõi.]\n\n2. Ứng dụng thực tế\n[Nêu 2–3 lĩnh vực ứng dụng tiêu biểu trong kỹ thuật và đời sống.]\n\n3. Các kiến thức nền tảng liên quan\n3.1. Khái niệm và định nghĩa cơ bản\n[Trình bày các công thức toán học / định luật vật lý nền tảng.]\n\n3.2. Các phép biến đổi và tính chất quan trọng\n[Giải thích rõ ý nghĩa từng đại lượng và điều kiện áp dụng.]`,
    },
    {
      id: 'chuong-3',
      title: 'CHƯƠNG III. MÔ PHỎNG VÀ PHÂN TÍCH BÀI TOÁN',
      kind: 'chapter',
      content: `1. Xây dựng bài toán\n1.1. Quy trình xử lý bài toán\n[Mô tả sơ đồ khối / chuỗi bước xử lý.]\nHình 3.1. Sơ đồ quy trình xử lý bài toán\nNguồn: Nhóm tác giả thực hiện\n\n1.2. Xử lý bài toán bằng phương pháp tính tay\nBước 1: Xác định tham số đầu vào...\nBước 2: Tính toán các giá trị trung gian...\n\n2. Chương trình xử lý bài toán\n2.1. Giới thiệu công cụ / phần mềm sử dụng (MATLAB / Python / C++...)\n[Nêu các hàm và lệnh chính sử dụng trong chương trình.]\n\n2.2. Mã nguồn chương trình\n\`\`\`\n% Dán mã nguồn chương trình mô phỏng tại đây\n\`\`\`\n\n2.3. Kết quả và đối chiếu\n[Trình bày bảng so sánh kết quả tính tay và kết quả mô phỏng.]\n\n3. Thực nghiệm thay đổi tham số & Mở rộng bài toán\n[Khảo sát ảnh hưởng khi thay đổi từng biến đầu vào và rút ra nhận xét.]`,
    },
    {
      id: 'chuong-4',
      title: 'CHƯƠNG IV. KẾT LUẬN',
      kind: 'chapter',
      content: `1. Tổng kết\nQua quá trình nghiên cứu lý thuyết, tính toán thủ công và thực nghiệm mô phỏng, nhóm đã hoàn thành các mục tiêu đề ra:\n• Hệ thống hóa đầy đủ cơ sở lý thuyết của môn học.\n• Giải quyết và kiểm chứng khớp giữa tính tay và chương trình mô phỏng.\n• Khảo sát, phân tích được bản chất và vai trò của các tham số.\n\n2. Ý nghĩa của đề tài\n[Nêu giá trị học thuật và ứng dụng thực tiễn.]\n\n3. Hạn chế và hướng phát triển\n• Hạn chế của đề tài: [...]\n• Hướng phát triển trong tương lai: [...]`,
    },
    {
      id: 'tai-lieu-tham-khao',
      title: 'TÀI LIỆU THAM KHẢO',
      kind: 'references',
      content: `[1] Tác giả, Giáo trình ${subj}. TP. Hồ Chí Minh, Việt Nam: NXB Đại học Quốc gia TP. Hồ Chí Minh.\n[2] A. Author and B. Author, "Title of paper," Journal/Conference Name, vol. X, pp. 1–10, 2025.`,
    },
  ];
}

export function createInitialBtlProject(
  user?: StudentUser | null,
  courses?: Course[]
): BtlProject {
  const firstCourse = courses?.[0];
  const now = new Date();
  const reportDate = `ngày ${String(now.getDate()).padStart(2, '0')} tháng ${String(
    now.getMonth() + 1
  ).padStart(2, '0')} năm ${now.getFullYear()}`;

  return {
    facultyName: user?.facultyName || 'Khoa Khoa học Ứng dụng',
    courseCode: firstCourse?.code || 'MT1007',
    courseName: firstCourse?.name || 'Đại số tuyến tính',
    topicTitle: '',
    classCode: 'L01',
    groupNumber: '01',
    semesterCode: 'HK262',
    advisorName: '',
    reportDate,
    leaderEmail: user?.email || '',
    leaderPhone: '',
    members: [
      {
        id: 'mem-1',
        fullName: user?.fullName || 'Nguyễn Văn A',
        studentId: user?.studentId || '2610001',
        task: 'Tổng hợp nội dung, kiểm tra và chỉnh sửa báo cáo',
        contributionPct: 100,
        isLeader: true,
      },
      {
        id: 'mem-2',
        fullName: 'Thành viên 2',
        studentId: '',
        task: 'Chương I & Chương II',
        contributionPct: 100,
      },
      {
        id: 'mem-3',
        fullName: 'Thành viên 3',
        studentId: '',
        task: 'Chương III, mô phỏng & Slide thuyết trình',
        contributionPct: 100,
      },
    ],
    sections: createDefaultBtlSections(
      firstCourse?.name || 'Đại số tuyến tính',
      firstCourse?.code || 'MT1007',
      ''
    ),
    updatedAt: Date.now(),
  };
}
