import type { StudentUser, ThesisProject, ThesisSection } from '../types';

export interface ThesisReferenceSnippet {
  id: string;
  title: string;
  category: string;
  description: string;
  targetSectionId: string;
  content: string;
}

export const HCMUT_FORMAT_SPECS = [
  { label: 'Khổ giấy', value: 'A4 (210 × 297 mm), in 1 mặt, giấy trắng' },
  { label: 'Font & Cỡ chữ', value: 'Times New Roman (Unicode), cỡ chữ 13 pt' },
  { label: 'Giãn dòng & Canh lề', value: '1.5 lines · Canh đều 2 bên (Justified), thụt đầu dòng 1 cm' },
  { label: 'Lề trang giấy', value: 'Trái 3.5 cm (đóng gáy) · Phải 2.0 cm · Trên 3.0 cm · Dưới 3.0 cm' },
  { label: 'Đánh số trang', value: 'Phần mở đầu: La Mã (i, ii, iii...) · Từ Chương 1: Ả Rập (1, 2, 3...)' },
  { label: 'Bìa cứng nộp quyển', value: 'Bìa cứng màu xanh dương, in chữ nhũ vàng (kèm bìa phụ giấy trắng)' },
  { label: 'Trích dẫn tham khảo', value: 'Chuẩn IEEE [1], [2]... (hoặc APA tùy quy định bộ môn/khoa)' },
];

export const HCMUT_THESIS_CHECKLIST: { id: string; label: string; group: string }[] = [
  { id: 'c1', group: 'Khởi động', label: 'Đăng ký đề tài & xin chữ ký Phiếu giao nhiệm vụ ĐATN (GVHD + Bộ môn)' },
  { id: 'c2', group: 'Khởi động', label: 'Kiểm tra tên đề tài trùng khớp 100% với Quyết định giao đề tài' },
  { id: 'c3', group: 'Thực hiện', label: 'Hoàn thành báo cáo tiến độ 50% theo lịch Khoa/Bộ môn' },
  { id: 'c4', group: 'Thực hiện', label: 'Đủ Tóm tắt tiếng Việt và Abstract tiếng Anh' },
  { id: 'c5', group: 'Hình thức', label: 'Căn lề chuẩn HCMUT (Trái 3.5cm, Phải 2.0cm, Trên/Dưới 3.0cm)' },
  { id: 'c6', group: 'Hình thức', label: 'Font Times New Roman 13pt, giãn dòng 1.5, đánh số hình & bảng đúng thứ tự chương' },
  { id: 'c7', group: 'Hình thức', label: 'Kiểm tra trích dẫn Tài liệu tham khảo chuẩn IEEE / APA & kiểm tra trùng lặp' },
  { id: 'c8', group: 'Bảo vệ', label: 'Xin Phiếu nhận xét của GVHD & Giảng viên phản biện (GVPB)' },
  { id: 'c9', group: 'Bảo vệ', label: 'In bìa cứng mạ chữ nhũ vàng + nộp bản mềm PDF theo quy định Thư viện/Khoa' },
];

export const OFFICIAL_THESIS_LINKS = [
  {
    name: 'Khoa Điện – Điện tử (DEE) — Quy định & Biểu mẫu ĐATN',
    url: 'https://dee.hcmut.edu.vn/',
    note: 'Mẫu bìa, gáy, thuyết minh ĐATN, phiếu nhiệm vụ, báo cáo 50%.',
  },
  {
    name: 'Cổng thông tin Trường ĐH Bách Khoa TP.HCM',
    url: 'https://hcmut.edu.vn/',
    note: 'Quy trình tổ chức thực hiện và đánh giá ĐATN (QT.3/ED).',
  },
  {
    name: 'Phòng Đào tạo Sau đại học (Luận văn Thạc sĩ / Tiến sĩ)',
    url: 'https://pgs.hcmut.edu.vn/',
    note: 'Biểu mẫu & quy định trình bày luận văn cao học.',
  },
  {
    name: 'HCMUT LaTeX Thesis Template (Overleaf)',
    url: 'https://www.overleaf.com/read/mhtyqqdbdbmg',
    note: 'Mẫu LaTeX chuẩn bố cục Bách khoa để soạn thảo trên Overleaf.',
  },
  {
    name: 'HCMUT LaTeX Thesis Template (GitHub)',
    url: 'https://github.com/thanhhungqb/thesis-template',
    note: 'Mã nguồn LaTeX cộng đồng sinh viên Bách khoa bảo trì.',
  },
];

export function createDefaultThesisSections(
  user?: StudentUser | null,
  majorName?: string
): ThesisSection[] {
  const fullName = user?.fullName || '[Họ và tên sinh viên]';
  const studentId = user?.studentId || '[MSSV]';
  const faculty = user?.facultyName || 'Khoa chuyên môn';
  const major = majorName || user?.major || '[Ngành học]';

  return [
    {
      id: 'cam-doan',
      title: 'Lời cam đoan',
      kind: 'front',
      content: `Tôi xin cam đoan đây là công trình nghiên cứu và thực hiện của riêng tôi (${fullName} – MSSV: ${studentId}) dưới sự hướng dẫn của Giảng viên hướng dẫn.\n\nCác số liệu, kết quả thực nghiệm và mã nguồn trình bày trong luận văn là trung thực, chưa từng được công bố trong bất kỳ công trình nào khác. Mọi tài liệu tham khảo, số liệu kế thừa từ các tác giả khác đều được trích dẫn đầy đủ và rõ ràng trong danh mục Tài liệu tham khảo.\n\nTP. Hồ Chí Minh, ngày ... tháng ... năm ...\nSinh viên thực hiện\n${fullName}`,
    },
    {
      id: 'cam-on',
      title: 'Lời cảm ơn',
      kind: 'front',
      content: `Trước hết, em xin gửi lời cảm ơn chân thành đến quý Thầy/Cô Trường Đại học Bách Khoa – ĐHQG TP.HCM và ${faculty} đã tận tình giảng dạy, truyền đạt kiến thức nền tảng và chuyên sâu trong suốt quá trình học tập ngành ${major}.\n\nĐặc biệt, em xin bày tỏ lòng biết ơn sâu sắc đến Giảng viên hướng dẫn đã định hướng đề tài, theo sát tiến độ và đóng góp nhiều ý kiến chuyên môn quý báu giúp em hoàn thành luận văn tốt nghiệp này.\n\nCuối cùng, em xin cảm ơn gia đình và bạn bè đã luôn động viên, hỗ trợ em trong suốt thời gian thực hiện đề tài.`,
    },
    {
      id: 'tom-tat',
      title: 'Tóm tắt & Abstract',
      kind: 'front',
      content: `TÓM TẮT\n\n[Trình bày ngắn gọn trong 150–300 từ: bối cảnh bài toán, mục tiêu đề tài, phương pháp/công nghệ sử dụng và kết quả đạt được nổi bật.]\n\nTừ khóa: [Từ khóa 1], [Từ khóa 2], [Từ khóa 3].\n\n---\n\nABSTRACT\n\n[Concise English summary (150–300 words) stating the problem statement, objectives, methodology/architecture, and key experimental results.]\n\nKeywords: [Keyword 1], [Keyword 2], [Keyword 3].`,
    },
    {
      id: 'chuong-1',
      title: 'Chương 1: Giới thiệu & Tổng quan',
      kind: 'chapter',
      content: `1.1. Đặt vấn đề & Lý do chọn đề tài\n[Nêu bối cảnh thực tiễn, nhu cầu kỹ thuật và lý do cần giải quyết bài toán.]\n\n1.2. Mục tiêu và phạm vi đề tài\n- Mục tiêu chính:\n- Phạm vi giới hạn:\n\n1.3. Tổng quan các nghiên cứu / giải pháp liên quan\n[So sánh ngắn gọn các hướng tiếp cận hiện có, ưu nhược điểm và khoảng trống nghiên cứu.]\n\n1.4. Bố cục luận văn\nLuận văn gồm 5 chương: Chương 1 trình bày tổng quan...`,
    },
    {
      id: 'chuong-2',
      title: 'Chương 2: Cơ sở lý thuyết',
      kind: 'chapter',
      content: `2.1. Các khái niệm và nền tảng lý thuyết liên quan\n[Trình bày mô hình toán học, nguyên lý vật lý/kỹ thuật, thuật toán hoặc tiêu chuẩn áp dụng.]\n\n2.2. Công cụ, công nghệ và môi trường triển khai\n[Lý giải lựa chọn phần cứng/phần mềm, framework, vi điều khiển hoặc phương pháp mô phỏng.]`,
    },
    {
      id: 'chuong-3',
      title: 'Chương 3: Thiết kế & Triển khai hệ thống',
      kind: 'chapter',
      content: `3.1. Phân tích yêu cầu kỹ thuật\n- Yêu cầu chức năng:\n- Yêu cầu phi chức năng (độ chính xác, hiệu năng, công suất, độ trễ...):\n\n3.2. Kiến trúc tổng thể hệ thống\n[Mô tả sơ đồ khối, luồng dữ liệu hoặc quy trình thiết kế chi tiết.]\n\n3.3. Thiết kế chi tiết từng phân hệ và triển khai\n[Trình bày cách hiện thực từng module, mạch điện, thuật toán hoặc mô hình.]`,
    },
    {
      id: 'chuong-4',
      title: 'Chương 4: Kết quả thực nghiệm & Đánh giá',
      kind: 'chapter',
      content: `4.1. Kịch bản đo đạc / kiểm thử\n[Mô tả môi trường thí nghiệm, bộ dữ liệu test, chỉ số đánh giá (accuracy, RMSE, hiệu suất, thời gian đáp ứng...).]\n\n4.2. Kết quả đạt được\n[Trình bày bảng số liệu, biểu đồ và phân tích định lượng.]\n\n4.3. Thảo luận và so sánh\n[Đánh giá ưu điểm, hạn chế còn tồn tại và so sánh với mục tiêu ban đầu hoặc giải pháp tham chiếu.]`,
    },
    {
      id: 'chuong-5',
      title: 'Chương 5: Kết luận & Hướng phát triển',
      kind: 'chapter',
      content: `5.1. Kết luận\n[Tổng kết những kết quả chính đã hoàn thành so với nhiệm vụ đề tài.]\n\n5.2. Hạn chế của đề tài\n[Nêu trung thực các giới hạn về phần cứng, dữ liệu hoặc điều kiện thực nghiệm.]\n\n5.3. Hướng phát triển trong tương lai\n[Đề xuất các cải tiến mở rộng về độ chính xác, tối ưu chi phí hoặc triển khai thực tế.]`,
    },
    {
      id: 'tai-lieu-tham-khao',
      title: 'Tài liệu tham khảo',
      kind: 'references',
      content: `[1] A. Author and B. Author, "Title of paper," Journal Name, vol. X, no. Y, pp. 1–10, 2025.\n[2] C. Author, Book Title, 2nd ed. City: Publisher, 2024.\n[3] Trường Đại học Bách Khoa – ĐHQG TP.HCM, Quy định chung về học vụ và đào tạo bậc đại học, TP.HCM, 2021.`,
    },
  ];
}

export function createInitialThesisProject(
  user?: StudentUser | null,
  majorName?: string
): ThesisProject {
  return {
    titleVi: '',
    titleEn: '',
    advisorName: '',
    semesterLabel: 'Học kỳ 2, Năm học 2026–2027',
    sections: createDefaultThesisSections(user, majorName),
    checklist: {},
    updatedAt: Date.now(),
  };
}

export const THESIS_SAMPLE_SNIPPETS: ThesisReferenceSnippet[] = [
  {
    id: 'sample-cam-doan',
    title: 'Mẫu Lời cam đoan chuẩn ĐHBK TP.HCM',
    category: 'Trang mở đầu',
    description: 'Văn phong cam đoan trung thực học thuật đúng mẫu Khoa/Trường.',
    targetSectionId: 'cam-doan',
    content: `Tôi xin cam đoan đây là công trình nghiên cứu và thực hiện của riêng tôi dưới sự hướng dẫn khoa học của Giảng viên hướng dẫn. Các số liệu, kết quả mô phỏng, thực nghiệm và chương trình máy tính trình bày trong luận văn là hoàn toàn trung thực và chưa từng được công bố trong bất kỳ luận văn hay công trình nghiên cứu nào khác.\n\nMọi thông tin, hình ảnh, công thức và tài liệu kế thừa đều được trích dẫn đầy đủ nguồn gốc rõ ràng trong phần Tài liệu tham khảo. Tôi hoàn toàn chịu trách nhiệm trước Hội đồng chấm Luận văn tốt nghiệp và Nhà trường về tính xác thực của nội dung luận văn này.`,
  },
  {
    id: 'sample-abstract',
    title: 'Mẫu Tóm tắt song ngữ (Tiếng Việt & Abstract)',
    category: 'Tóm tắt',
    description: 'Cấu trúc 4 phần chuẩn (Bối cảnh → Mục tiêu → Phương pháp → Kết quả định lượng).',
    targetSectionId: 'tom-tat',
    content: `TÓM TẮT\n\nTrong bối cảnh tự động hóa và chuyển đổi số hiện nay, bài toán [nêu vấn đề cốt lõi] đặt ra yêu cầu cao về độ chính xác và khả năng vận hành thời gian thực. Luận văn này tập trung nghiên cứu, thiết kế và hiện thực [tên hệ thống/mô hình] nhằm giải quyết hạn chế về [nêu hạn chế của phương pháp cũ].\n\nPhương pháp đề xuất kết hợp [công nghệ/thuật toán A] cùng [phần cứng/kiến trúc B] để tối ưu hóa hiệu năng xử lý. Kết quả thực nghiệm trên [mô tả bộ dữ liệu/mô hình thử nghiệm] cho thấy hệ thống đạt [chỉ số định lượng, VD: độ chính xác 94.2%, giảm độ trễ 32%] so với giải pháp cơ sở, chứng minh tính khả thi khi triển khai thực tế.\n\nTừ khóa: [Từ khóa 1], [Từ khóa 2], [Từ khóa 3], ĐHBK TP.HCM.\n\n---\n\nABSTRACT\n\nAddressing the growing demand for high accuracy and real-time operation in [domain], this thesis investigates, designs, and implements [system/model name] to overcome existing limitations in [problem area].\n\nThe proposed approach integrates [method/technology A] with [architecture/platform B]. Experimental evaluation on [dataset/testbed] demonstrates that the system achieves [quantitative metrics], confirming both reliability and practical applicability.\n\nKeywords: [Keyword 1], [Keyword 2], [Keyword 3].`,
  },
  {
    id: 'sample-ieee',
    title: 'Mẫu trình bày Tài liệu tham khảo chuẩn IEEE',
    category: 'Trích dẫn',
    description: 'Định dạng chuẩn IEEE cho bài báo khoa học, sách giáo trình, hội nghị và website kỹ thuật.',
    targetSectionId: 'tai-lieu-tham-khao',
    content: `— Bài báo tạp chí:\n[1] J. K. Author, "Name of paper," Abbrev. Title of Periodical, vol. x, no. x, pp. xxx–xxx, Month Year.\n\n— Bài báo hội nghị:\n[2] J. K. Author, "Title of paper," in Proc. Name of Conf., City, Country, Year, pp. xxx–xxx.\n\n— Sách / Giáo trình:\n[3] B. Klaus and P. Horn, Robot Vision. Cambridge, MA, USA: MIT Press, 1986.\n\n— Tài liệu chuẩn / Datasheet / Website:\n[4] IEEE Standard for Information Technology, IEEE Std 802.11, 2020.\n[5] Espressif Systems, "ESP32-S3 Technical Reference Manual," 2025. [Online]. Available: https://www.espressif.com/`,
  },
  {
    id: 'sample-chap1',
    title: 'Mẫu cấu trúc Chương 1 (Đặt vấn đề – Mục tiêu – Phạm vi)',
    category: 'Nội dung chính',
    description: 'Khung viết Chương 1 mạch lạc giúp hội đồng phản biện nắm ngay đóng góp đề tài.',
    targetSectionId: 'chuong-1',
    content: `1.1. Đặt vấn đề\nHiện nay, trong lĩnh vực [lĩnh vực chuyên ngành], việc [mô tả quy trình hiện tại] vẫn còn tồn tại các hạn chế về chi phí, độ tin cậy hoặc tốc độ đáp ứng. Xuất phát từ nhu cầu thực tiễn đó, đề tài tập trung xây dựng giải pháp khả thi đáp ứng tiêu chuẩn kỹ thuật.\n\n1.2. Mục tiêu đề tài\n- Phân tích và lựa chọn phương pháp/kiến trúc phù hợp với ràng buộc kỹ thuật.\n- Thiết kế, mô phỏng và hiện thực hoàn chỉnh nguyên mẫu/hệ thống.\n- Kiểm chứng bằng số liệu đo đạc thực nghiệm và đánh giá so sánh định lượng.\n\n1.3. Đối tượng và phạm vi nghiên cứu\n- Đối tượng nghiên cứu: [...]\n- Phạm vi giới hạn: [...]\n\n1.4. Phương pháp nghiên cứu\nKết hợp nghiên cứu lý thuyết, mô phỏng số, thiết kế hệ thống và đo đạc thực nghiệm kiểm chứng.\n\n1.5. Bố cục luận văn\nNội dung luận văn được tổ chức thành 5 chương: Chương 1 trình bày tổng quan; Chương 2 nêu cơ sở lý thuyết; Chương 3 trình bày thiết kế và triển khai; Chương 4 phân tích kết quả thực nghiệm; Chương 5 kết luận và hướng phát triển.`,
  },
];
