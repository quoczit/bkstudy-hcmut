import { UNDECLARED_MAJOR } from './hcmutFaculties';

export const CAMPUS_HERO_IMAGE = '/images/hero-campus.jpg';

export interface MajorVisual {
  image: string;
  category: string;
  tagline: string;
}

const FACULTY_FALLBACK_VISUALS: Record<string, MajorVisual> = {
  cse: {
    image: '/images/major-cse.jpg',
    category: 'Khoa học & KT Máy tính',
    tagline: 'Thuật toán, trí tuệ nhân tạo và kiến trúc hệ thống phần mềm hiện đại.',
  },
  feee: {
    image: '/images/major-electrical.jpg',
    category: 'Điện – Điện tử',
    tagline: 'Hệ thống điện, điều khiển tự động, viễn thông và thiết kế vi mạch.',
  },
  fme: {
    image: '/images/major-mechanical.jpg',
    category: 'Cơ khí & Cơ điện tử',
    tagline: 'Thiết kế chế tạo máy, robot cơ điện tử và kỹ thuật nhiệt lạnh.',
  },
  fce: {
    image: '/images/major-chemical.jpg',
    category: 'Kỹ thuật Hóa học',
    tagline: 'Quá trình công nghệ hóa học, công nghệ sinh học và thực phẩm.',
  },
  fci: {
    image: '/images/major-civil.jpg',
    category: 'Xây dựng & Kiến trúc',
    tagline: 'Kết cấu công trình, hạ tầng đô thị và kiến trúc bền vững.',
  },
  fte: {
    image: '/images/major-automotive.jpg',
    category: 'Kỹ thuật Giao thông',
    tagline: 'Kỹ thuật ô tô, hàng không, tàu thủy và hệ thống giao thông thông minh.',
  },
  fas: {
    image: '/images/major-physics.jpg',
    category: 'Khoa học Ứng dụng',
    tagline: 'Vật lý kỹ thuật, cơ kỹ thuật, khoa học dữ liệu và công nghệ lượng tử.',
  },
  fmt: {
    image: '/images/major-materials.jpg',
    category: 'Công nghệ Vật liệu',
    tagline: 'Nghiên cứu vật liệu kỹ thuật tiên tiến, bán dẫn và vật liệu năng lượng.',
  },
  sim: {
    image: '/images/major-management.jpg',
    category: 'Quản lý Công nghiệp',
    tagline: 'Tối ưu hóa sản xuất, logistics, chuỗi cung ứng và quản trị doanh nghiệp.',
  },
  fenr: {
    image: '/images/major-environment.jpg',
    category: 'Môi trường & Tài nguyên',
    tagline: 'Kỹ thuật môi trường, quản lý tài nguyên và phát triển bền vững.',
  },
  fge: {
    image: '/images/major-environment.jpg',
    category: 'Địa chất & Dầu khí',
    tagline: 'Kỹ thuật địa chất, địa kỹ thuật xây dựng và khai thác năng lượng.',
  },
  pfiev: {
    image: '/images/major-aerospace.jpg',
    category: 'Kỹ sư Việt – Pháp PFIEV',
    tagline: 'Chương trình đào tạo kỹ sư chuẩn châu Âu hợp tác với các trường lớn Pháp.',
  },
  oisp_tt: {
    image: '/images/major-ic.jpg',
    category: 'Chương trình Tiên tiến',
    tagline: 'Đào tạo hoàn toàn bằng tiếng Anh theo khung chương trình đại học đối tác Mỹ.',
  },
};

export function getFacultyVisual(facultyId: string): MajorVisual {
  return (
    FACULTY_FALLBACK_VISUALS[facultyId] || {
      image: CAMPUS_HERO_IMAGE,
      category: 'Đại học Bách Khoa TP.HCM',
      tagline: 'Chương trình đào tạo kỹ sư và cử nhân kỹ thuật chuẩn HCMUT.',
    }
  );
}

/**
 * Ánh xạ thông minh từ (facultyId, majorName) sang ảnh biên tập chuyên ngành tương ứng
 * (không dùng ảnh stock giả nhựa — toàn bộ ảnh đều được tối ưu cục bộ trong /images/).
 */
export function getMajorVisual(facultyId: string, majorName?: string): MajorVisual {
  const cleanName = (majorName || '').trim();
  if (!cleanName || cleanName === UNDECLARED_MAJOR) {
    return getFacultyVisual(facultyId);
  }

  const lower = cleanName.toLowerCase();

  // 1. Vi mạch / Bán dẫn / Phần cứng / Kỹ thuật máy tính
  if (
    lower.includes('vi mạch') ||
    lower.includes('bán dẫn') ||
    lower.includes('phần cứng') ||
    lower.includes('kỹ thuật máy tính')
  ) {
    return {
      image: '/images/major-ic.jpg',
      category: 'Vi mạch & Phần cứng',
      tagline: 'Thiết kế vi mạch tích hợp, hệ thống nhúng và công nghệ bán dẫn.',
    };
  }

  // 2. Kiến trúc
  if (lower.includes('kiến trúc')) {
    return {
      image: '/images/major-architecture.jpg',
      category: 'Kiến trúc & Không gian',
      tagline: 'Thiết kế kiến trúc công trình, quy hoạch đô thị và mỹ thuật xây dựng.',
    };
  }

  // 3. Hàng không / Không người lái
  if (lower.includes('hàng không') || lower.includes('không người lái')) {
    return {
      image: '/images/major-aerospace.jpg',
      category: 'Hàng không & UAV',
      tagline: 'Khí động học, kết cấu tàu bay và phương tiện bay không người lái.',
    };
  }

  // 4. Ô tô / Tàu thủy / Đường sắt / Giao thông thông minh
  if (
    lower.includes('ô tô') ||
    lower.includes('tàu thủy') ||
    lower.includes('đường sắt') ||
    lower.includes('giao thông thông minh')
  ) {
    return {
      image: '/images/major-automotive.jpg',
      category: 'Kỹ thuật Giao thông',
      tagline: 'Hệ thống truyền động, kết cấu phương tiện và giao thông thông minh.',
    };
  }

  // 5. Hóa học / Sinh học / Thực phẩm
  if (lower.includes('hóa') || lower.includes('sinh học') || lower.includes('thực phẩm')) {
    return {
      image: '/images/major-chemical.jpg',
      category: 'Hóa · Sinh · Thực phẩm',
      tagline: 'Công nghệ quá trình hóa học, công nghệ sinh học và chế biến thực phẩm.',
    };
  }

  // 6. Vật liệu / Polymer / Khoáng sản
  if (
    lower.includes('vật liệu') ||
    lower.includes('polymer') ||
    lower.includes('composite') ||
    lower.includes('khoáng sản')
  ) {
    return {
      image: '/images/major-materials.jpg',
      category: 'Khoa học Vật liệu',
      tagline: 'Vật liệu kỹ thuật mới, vật liệu composite và phân tích vi cấu trúc.',
    };
  }

  // 7. Cơ khí / Cơ điện tử / Nhiệt / Dệt / Bảo dưỡng
  if (
    lower.includes('cơ khí') ||
    lower.includes('cơ điện tử') ||
    lower.includes('nhiệt') ||
    lower.includes('dệt') ||
    lower.includes('bảo dưỡng')
  ) {
    return {
      image: '/images/major-mechanical.jpg',
      category: 'Cơ khí & Cơ điện tử',
      tagline: 'Chế tạo máy chính xác, robot tự động và hệ thống nhiệt công nghiệp.',
    };
  }

  // 8. Xây dựng / Công trình / Hạ tầng / Trắc địa / Địa kỹ thuật
  if (
    lower.includes('xây dựng') ||
    lower.includes('công trình') ||
    lower.includes('hạ tầng') ||
    lower.includes('trắc địa') ||
    lower.includes('địa kỹ thuật')
  ) {
    return {
      image: '/images/major-civil.jpg',
      category: 'Xây dựng & Hạ tầng',
      tagline: 'Thiết kế kết cấu, thi công công trình dân dụng, cầu đường và hạ tầng.',
    };
  }

  // 9. Quản lý công nghiệp / Quản trị / Logistics / Kinh tế / Hệ thống công nghiệp
  if (
    lower.includes('quản lý công nghiệp') ||
    lower.includes('quản trị') ||
    lower.includes('logistics') ||
    lower.includes('chuỗi cung ứng') ||
    lower.includes('hệ thống công nghiệp') ||
    lower.includes('kinh tế')
  ) {
    return {
      image: '/images/major-management.jpg',
      category: 'Quản lý & Chuỗi cung ứng',
      tagline: 'Quản trị vận hành, tối ưu hóa chuỗi cung ứng và quản lý dự án công nghiệp.',
    };
  }

  // 10. Môi trường / Tài nguyên / Địa chất / Dầu khí / Nước đô thị
  if (
    lower.includes('môi trường') ||
    lower.includes('tài nguyên') ||
    lower.includes('địa chất') ||
    lower.includes('dầu khí') ||
    lower.includes('nước')
  ) {
    return {
      image: '/images/major-environment.jpg',
      category: 'Tài nguyên & Môi trường',
      tagline: 'Kỹ thuật xử lý môi trường, quản lý tài nguyên nước và địa chất kỹ thuật.',
    };
  }

  // 11. Vật lý / Cơ kỹ thuật / Hạt nhân / Lượng tử / Khoa học dữ liệu
  if (
    lower.includes('vật lý') ||
    lower.includes('cơ kỹ thuật') ||
    lower.includes('hạt nhân') ||
    lower.includes('lượng tử') ||
    lower.includes('dữ liệu')
  ) {
    return {
      image: '/images/major-physics.jpg',
      category: 'Khoa học Ứng dụng',
      tagline: 'Vật lý hiện đại, mô phỏng tính toán, khoa học dữ liệu và công nghệ lượng tử.',
    };
  }

  // 12. Khoa học Máy tính / Công nghệ Thông tin
  if (lower.includes('máy tính') || lower.includes('thông tin')) {
    return {
      image: '/images/major-cse.jpg',
      category: 'Khoa học Máy tính',
      tagline: 'Kỹ thuật phần mềm, trí tuệ nhân tạo, an toàn thông tin và hệ phân tán.',
    };
  }

  // 13. Điện / Tự động hóa / Viễn thông / Năng lượng
  if (
    lower.includes('điện') ||
    lower.includes('tự động') ||
    lower.includes('viễn thông') ||
    lower.includes('năng lượng')
  ) {
    return {
      image: '/images/major-electrical.jpg',
      category: 'Điện – Điện tử',
      tagline: 'Điều khiển tự động, kỹ thuật viễn thông và hệ thống năng lượng điện.',
    };
  }

  return getFacultyVisual(facultyId);
}
