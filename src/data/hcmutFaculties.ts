export interface HCMUTFaculty {
  id: string;
  code: string;
  name: string;
  majors: string[];
}

export const UNDECLARED_MAJOR = 'Chưa phân ngành';

/**
 * Danh sách chính thức 11 Khoa và 2 Chương trình đào tạo (Việt Pháp PFIEV, Chương trình Tiên tiến)
 * cùng toàn bộ 68 ngành theo cổng thông tin HCMUT (hcmut.edu.vn/bai-viet/chuong-trinh-dao-tao-tu-khoa-2019).
 */
export const HCMUT_FACULTIES: HCMUTFaculty[] = [
  {
    "id": "cse",
    "code": "KH&KTMT",
    "name": "Khoa Khoa học và Kỹ thuật Máy tính",
    "majors": [
      "Chưa phân ngành",
      "Khoa học Máy tính",
      "Kỹ thuật máy tính",
      "Công nghệ Thông tin (Vừa Làm Vừa Học)"
    ]
  },
  {
    "id": "feee",
    "code": "Đ-ĐT",
    "name": "Khoa Điện – Điện tử",
    "majors": [
      "Chưa phân ngành",
      "Kỹ thuật Điều khiển và Tự động hóa",
      "Kỹ thuật Điện tử - Viễn thông",
      "Kỹ thuật Điện",
      "Thiết kế vi mạch",
      "Song ngành: Kỹ thuật Điện tử - Viễn thông - Kỹ thuật Điện",
      "Song ngành: Kỹ thuật Điện tử - Viễn thông - Kỹ thuật Điều khiển và Tự động hóa",
      "Song ngành: Kỹ thuật Điện - Kỹ thuật Điện tử - Viễn thông",
      "Song ngành: Kỹ thuật Điện - Kỹ thuật Điều khiển và Tự động hóa",
      "Song ngành: Kỹ thuật Điều khiển và Tự động hóa - Kỹ thuật Điện tử - Viễn thông",
      "Song ngành: Kỹ thuật Điều khiển và Tự động hóa - Kỹ thuật Điện"
    ]
  },
  {
    "id": "fme",
    "code": "CK",
    "name": "Khoa Cơ khí",
    "majors": [
      "Chưa phân ngành",
      "Bảo dưỡng Công nghiệp",
      "Kỹ thuật Cơ khí",
      "Công nghệ Dệt, May",
      "Kỹ thuật Cơ điện tử",
      "Kỹ thuật Dệt",
      "Kỹ thuật Nhiệt"
    ]
  },
  {
    "id": "fce",
    "code": "KTHH",
    "name": "Khoa Kỹ thuật Hóa học",
    "majors": [
      "Chưa phân ngành",
      "Công nghệ Sinh học",
      "Kỹ thuật Hóa học",
      "Công nghệ Thực phẩm"
    ]
  },
  {
    "id": "fci",
    "code": "KTXD",
    "name": "Khoa Kỹ thuật Xây dựng",
    "majors": [
      "Chưa phân ngành",
      "Kỹ thuật Công trình biển",
      "Kỹ thuật Cơ sở hạ tầng",
      "Công nghệ Kỹ thuật Vật liệu Xây dựng",
      "Kỹ thuật Xây dựng",
      "Kiến trúc",
      "Kỹ thuật Trắc địa - Bản đồ",
      "Kỹ thuật Xây dựng Công trình Thủy",
      "Kỹ thuật Xây dựng Công trình Giao thông",
      "Kinh tế Xây dựng"
    ]
  },
  {
    "id": "fte",
    "code": "KTGT",
    "name": "Khoa Kỹ thuật Giao thông",
    "majors": [
      "Chưa phân ngành",
      "Kỹ thuật Hàng không",
      "Kỹ thuật Ô tô",
      "Kỹ thuật Tàu thủy",
      "Song ngành: Kỹ thuật Tàu thủy - Hàng không",
      "Kỹ thuật Đường sắt",
      "Kỹ thuật Phương tiện không người lái",
      "Kỹ thuật Giao thông thông minh"
    ]
  },
  {
    "id": "fas",
    "code": "KHƯD",
    "name": "Khoa Khoa học Ứng dụng",
    "majors": [
      "Chưa phân ngành",
      "Cơ Kỹ thuật",
      "Vật lý Kỹ thuật",
      "Khoa học dữ liệu",
      "Kỹ thuật Hạt nhân",
      "Kỹ thuật Lượng tử"
    ]
  },
  {
    "id": "fmt",
    "code": "CNVL",
    "name": "Khoa Công nghệ Vật liệu",
    "majors": [
      "Chưa phân ngành",
      "Kỹ thuật Vật liệu",
      "Kỹ thuật Bán dẫn",
      "Kỹ thuật Chế biến khoáng sản"
    ]
  },
  {
    "id": "sim",
    "code": "QLCN",
    "name": "Khoa Quản lý Công nghiệp",
    "majors": [
      "Chưa phân ngành",
      "Quản lý công nghiệp",
      "Quản trị Kinh doanh",
      "Kỹ thuật Hệ thống Công nghiệp",
      "Logistics và Quản lý Chuỗi cung ứng"
    ]
  },
  {
    "id": "fenr",
    "code": "MT&TN",
    "name": "Khoa Môi trường và Tài nguyên",
    "majors": [
      "Chưa phân ngành",
      "Kỹ thuật Môi trường",
      "Quản lý Tài nguyên và Môi trường",
      "Kinh tế tài nguyên thiên nhiên"
    ]
  },
  {
    "id": "fge",
    "code": "ĐC&DK",
    "name": "Khoa Kỹ thuật Địa chất và Dầu khí",
    "majors": [
      "Chưa phân ngành",
      "Kỹ thuật Địa chất",
      "Kỹ thuật Dầu khí",
      "Địa Kỹ thuật Xây dựng"
    ]
  },
  {
    "id": "pfiev",
    "code": "PFIEV",
    "name": "Chương trình Kỹ sư Chất lượng cao Việt – Pháp (PFIEV)",
    "majors": [
      "Chưa phân ngành",
      "Kỹ thuật Cơ điện tử",
      "Hàng không",
      "Vật liệu Polymer và Composite",
      "Vật liệu và Năng lượng",
      "Viễn thông",
      "Hệ thống năng lượng điện",
      "Kỹ thuật và quản lý nước đô thị",
      "Xây dựng dân dụng - Công nghiệp và Hiệu quả"
    ]
  },
  {
    "id": "oisp_tt",
    "code": "CTTT",
    "name": "Chương trình Tiên tiến (OISP)",
    "majors": [
      "Chưa phân ngành",
      "Vi mạch - Hệ thống phần cứng",
      "Hệ thống Năng lượng",
      "Kỹ thuật Điều khiển và Tự động hoá",
      "Hệ thống Viễn thông"
    ]
  }
];

export const HCMUT_EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@hcmut\.edu\.vn$/i;
export const HCMUT_MSSV_REGEX = /^\d{7}$/;

export function validateHcmutEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return 'Vui lòng nhập email trường.';
  if (!HCMUT_EMAIL_REGEX.test(trimmed)) {
    return 'Email phải sử dụng đuôi @hcmut.edu.vn.';
  }
  return null;
}

export function validateHcmutMssv(mssv: string): { error: string | null; cohort: string | null } {
  const trimmed = mssv.trim();
  if (!trimmed) return { error: 'Vui lòng nhập mã số sinh viên.', cohort: null };
  if (!HCMUT_MSSV_REGEX.test(trimmed)) {
    return {
      error: 'Mã số sinh viên phải gồm đúng 7 chữ số.',
      cohort: null,
    };
  }
  const cohortNum = Number.parseInt(trimmed.slice(0, 2), 10);
  if (cohortNum < 10 || cohortNum > 35) {
    return {
      error: 'Hai chữ số đầu mã số sinh viên không hợp lệ.',
      cohort: null,
    };
  }
  return { error: null, cohort: `K${trimmed.slice(0, 2)}` };
}
