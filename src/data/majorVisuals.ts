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

/**
 * Bảng ánh xạ tường minh 100% toàn bộ 68 ngành đào tạo thuộc 13 Khoa & Chương trình của HCMUT.
 * Dùng exact key `${facultyId}::${majorName}` để tuyệt đối không xảy ra lỗi nhận nhầm từ khóa
 * (ví dụ "Tự động hóa" bị trùng chữ "hóa" hay "Kinh tế tài nguyên" bị trùng chữ "kinh tế").
 */
export const EXACT_MAJOR_VISUALS: Record<string, MajorVisual> = {
  // 1. Khoa Khoa học và Kỹ thuật Máy tính (cse)
  'cse::Khoa học Máy tính': {
    image: '/images/major-cse.jpg',
    category: 'Khoa học Máy tính',
    tagline: 'Thuật toán, trí tuệ nhân tạo, an toàn thông tin và kiến trúc hệ thống phần mềm.',
  },
  'cse::Kỹ thuật máy tính': {
    image: '/images/major-ic.jpg',
    category: 'Kỹ thuật Máy tính',
    tagline: 'Kiến trúc máy tính, hệ thống nhúng, IoT và thiết kế phần cứng số.',
  },
  'cse::Công nghệ Thông tin (Vừa Làm Vừa Học)': {
    image: '/images/major-cse.jpg',
    category: 'Công nghệ Thông tin',
    tagline: 'Phát triển phần mềm, quản trị hệ thống thông tin và ứng dụng công nghệ số.',
  },

  // 2. Khoa Điện – Điện tử (feee)
  'feee::Kỹ thuật Điều khiển và Tự động hóa': {
    image: '/images/major-electrical.jpg',
    category: 'Điều khiển & Tự động hóa',
    tagline: 'Điều khiển tự động, PLC/SCADA, robot công nghiệp và hệ thống thông minh.',
  },
  'feee::Kỹ thuật Điện tử - Viễn thông': {
    image: '/images/major-electrical.jpg',
    category: 'Điện tử – Viễn thông',
    tagline: 'Xử lý tín hiệu, mạng truyền thông 5G/6G, mạch điện tử và hệ thống nhúng.',
  },
  'feee::Kỹ thuật Điện': {
    image: '/images/major-electrical.jpg',
    category: 'Kỹ thuật Điện',
    tagline: 'Hệ thống điện, lưới điện thông minh, điện tử công suất và năng lượng tái tạo.',
  },
  'feee::Thiết kế vi mạch': {
    image: '/images/major-ic.jpg',
    category: 'Thiết kế Vi mạch',
    tagline: 'Thiết kế vi mạch số & tương tự (VLSI/ASIC/FPGA), kiểm chứng chip và bán dẫn.',
  },
  'feee::Song ngành: Kỹ thuật Điện tử - Viễn thông - Kỹ thuật Điện': {
    image: '/images/major-electrical.jpg',
    category: 'Song ngành Điện – Viễn thông',
    tagline: 'Đào tạo song ngành kết hợp kỹ thuật điện tử viễn thông và hệ thống năng lượng điện.',
  },
  'feee::Song ngành: Kỹ thuật Điện tử - Viễn thông - Kỹ thuật Điều khiển và Tự động hóa': {
    image: '/images/major-electrical.jpg',
    category: 'Song ngành Viễn thông – Tự động hóa',
    tagline: 'Kết hợp mạch điện tử – truyền thông với điều khiển tự động và hệ thống nhúng.',
  },
  'feee::Song ngành: Kỹ thuật Điện - Kỹ thuật Điện tử - Viễn thông': {
    image: '/images/major-electrical.jpg',
    category: 'Song ngành Điện – Viễn thông',
    tagline: 'Tích hợp hệ thống điện, điện tử công suất cùng kỹ thuật điện tử viễn thông.',
  },
  'feee::Song ngành: Kỹ thuật Điện - Kỹ thuật Điều khiển và Tự động hóa': {
    image: '/images/major-electrical.jpg',
    category: 'Song ngành Điện – Tự động hóa',
    tagline: 'Kết hợp kỹ thuật hệ thống điện và điều khiển tự động hóa công nghiệp.',
  },
  'feee::Song ngành: Kỹ thuật Điều khiển và Tự động hóa - Kỹ thuật Điện tử - Viễn thông': {
    image: '/images/major-electrical.jpg',
    category: 'Song ngành Tự động hóa – Viễn thông',
    tagline: 'Tích hợp điều khiển tự động, robot với công nghệ điện tử và truyền thông.',
  },
  'feee::Song ngành: Kỹ thuật Điều khiển và Tự động hóa - Kỹ thuật Điện': {
    image: '/images/major-electrical.jpg',
    category: 'Song ngành Tự động hóa – Điện',
    tagline: 'Kết hợp điều khiển tự động hóa hệ thống và kỹ thuật hệ thống điện.',
  },

  // 3. Khoa Cơ khí (fme)
  'fme::Bảo dưỡng Công nghiệp': {
    image: '/images/major-mechanical.jpg',
    category: 'Bảo dưỡng Công nghiệp',
    tagline: 'Quản lý vận hành, chẩn đoán kỹ thuật và bảo trì dây chuyền sản xuất công nghiệp.',
  },
  'fme::Kỹ thuật Cơ khí': {
    image: '/images/major-mechanical.jpg',
    category: 'Kỹ thuật Cơ khí',
    tagline: 'Thiết kế máy, công nghệ CAD/CAM/CNC và chế tạo thiết bị cơ khí chính xác.',
  },
  'fme::Công nghệ Dệt, May': {
    image: '/images/major-materials.jpg',
    category: 'Công nghệ Dệt – May',
    tagline: 'Công nghệ vật liệu dệt, thiết kế thời trang kỹ thuật và quản trị sản xuất may mặc.',
  },
  'fme::Kỹ thuật Cơ điện tử': {
    image: '/images/major-mechanical.jpg',
    category: 'Kỹ thuật Cơ điện tử',
    tagline: 'Tích hợp cơ khí chính xác, điện tử, cảm biến và lập trình điều khiển robot.',
  },
  'fme::Kỹ thuật Dệt': {
    image: '/images/major-materials.jpg',
    category: 'Kỹ thuật Dệt',
    tagline: 'Kỹ thuật kéo sợi, dệt vải công nghiệp, nhuộm hoàn tất và vật liệu dệt kỹ thuật.',
  },
  'fme::Kỹ thuật Nhiệt': {
    image: '/images/major-mechanical.jpg',
    category: 'Kỹ thuật Nhiệt',
    tagline: 'Hệ thống nhiệt – lạnh, điều hòa không khí HVAC và công nghệ năng lượng nhiệt.',
  },

  // 4. Khoa Kỹ thuật Hóa học (fce)
  'fce::Công nghệ Sinh học': {
    image: '/images/major-chemical.jpg',
    category: 'Công nghệ Sinh học',
    tagline: 'Sinh học phân tử, công nghệ vi sinh, dược sinh học và ứng dụng sinh học công nghiệp.',
  },
  'fce::Kỹ thuật Hóa học': {
    image: '/images/major-chemical.jpg',
    category: 'Kỹ thuật Hóa học',
    tagline: 'Quá trình và thiết bị công nghệ hóa học, hóa dầu, vật liệu hóa học và xúc tác.',
  },
  'fce::Công nghệ Thực phẩm': {
    image: '/images/major-chemical.jpg',
    category: 'Công nghệ Thực phẩm',
    tagline: 'Chế biến, bảo quản, kiểm định chất lượng và phát triển sản phẩm thực phẩm.',
  },

  // 5. Khoa Kỹ thuật Xây dựng (fci)
  'fci::Kỹ thuật Công trình biển': {
    image: '/images/major-civil.jpg',
    category: 'Công trình Biển',
    tagline: 'Thiết kế và thi công công trình ngoài khơi, cảng biển và kết cấu ven biển.',
  },
  'fci::Kỹ thuật Cơ sở hạ tầng': {
    image: '/images/major-civil.jpg',
    category: 'Kỹ thuật Hạ tầng',
    tagline: 'Quy hoạch và kỹ thuật hạ tầng đô thị, cấp thoát nước và giao thông đô thị.',
  },
  'fci::Công nghệ Kỹ thuật Vật liệu Xây dựng': {
    image: '/images/major-materials.jpg',
    category: 'Vật liệu Xây dựng',
    tagline: 'Công nghệ bê tông tiên tiến, vật liệu xanh và kiểm định vật liệu xây dựng.',
  },
  'fci::Kỹ thuật Xây dựng': {
    image: '/images/major-civil.jpg',
    category: 'Kỹ thuật Xây dựng',
    tagline: 'Thiết kế kết cấu, thi công công trình dân dụng – công nghiệp và ứng dụng BIM.',
  },
  'fci::Kiến trúc': {
    image: '/images/major-architecture.jpg',
    category: 'Kiến trúc & Đô thị',
    tagline: 'Thiết kế kiến trúc công trình, không gian cảnh quan và quy hoạch đô thị bền vững.',
  },
  'fci::Kỹ thuật Trắc địa - Bản đồ': {
    image: '/images/major-civil.jpg',
    category: 'Trắc địa – Bản đồ',
    tagline: 'Đo đạc công trình, viễn thám, GIS và bản đồ số phục vụ xây dựng – địa chính.',
  },
  'fci::Kỹ thuật Xây dựng Công trình Thủy': {
    image: '/images/major-civil.jpg',
    category: 'Công trình Thủy',
    tagline: 'Thiết kế công trình thủy lợi, thủy điện, kè bờ và bảo vệ tài nguyên nước.',
  },
  'fci::Kỹ thuật Xây dựng Công trình Giao thông': {
    image: '/images/major-civil.jpg',
    category: 'Công trình Giao thông',
    tagline: 'Thiết kế và thi công cầu đường bộ, hầm giao thông, sân bay và đường sắt đô thị.',
  },
  'fci::Kinh tế Xây dựng': {
    image: '/images/major-civil.jpg',
    category: 'Kinh tế Xây dựng',
    tagline: 'Quản lý dự án đầu tư xây dựng, dự toán chi phí, đấu thầu và quản trị hợp đồng.',
  },

  // 6. Khoa Kỹ thuật Giao thông (fte)
  'fte::Kỹ thuật Hàng không': {
    image: '/images/major-aerospace.jpg',
    category: 'Kỹ thuật Hàng không',
    tagline: 'Khí động học, kết cấu tàu bay, động cơ phản lực và bảo dưỡng kỹ thuật hàng không.',
  },
  'fte::Kỹ thuật Ô tô': {
    image: '/images/major-automotive.jpg',
    category: 'Kỹ thuật Ô tô',
    tagline: 'Kết cấu khung gầm, hệ thống truyền động, xe điện EV và điều khiển điện tử ô tô.',
  },
  'fte::Kỹ thuật Tàu thủy': {
    image: '/images/major-automotive.jpg',
    category: 'Kỹ thuật Tàu thủy',
    tagline: 'Thiết kế vỏ tàu, thủy động lực học, đóng tàu và thiết bị động lực hàng hải.',
  },
  'fte::Song ngành: Kỹ thuật Tàu thủy - Hàng không': {
    image: '/images/major-aerospace.jpg',
    category: 'Song ngành Tàu thủy – Hàng không',
    tagline: 'Đào tạo song ngành kết hợp khí động – thủy động lực học và kết cấu phương tiện.',
  },
  'fte::Kỹ thuật Đường sắt': {
    image: '/images/major-automotive.jpg',
    category: 'Kỹ thuật Đường sắt',
    tagline: 'Đầu máy toa xe, đường sắt đô thị metro, tín hiệu điều khiển và đường sắt tốc độ cao.',
  },
  'fte::Kỹ thuật Phương tiện không người lái': {
    image: '/images/major-aerospace.jpg',
    category: 'Phương tiện Không người lái',
    tagline: 'Thiết kế UAV/drone, dẫn đường tự hành, cảm biến bay và điều khiển thông minh.',
  },
  'fte::Kỹ thuật Giao thông thông minh': {
    image: '/images/major-automotive.jpg',
    category: 'Giao thông Thông minh',
    tagline: 'Hệ thống ITS, điều phối giao thông đô thị, dữ liệu di chuyển và xe tự hành.',
  },

  // 7. Khoa Khoa học Ứng dụng (fas)
  'fas::Cơ Kỹ thuật': {
    image: '/images/major-physics.jpg',
    category: 'Cơ Kỹ thuật',
    tagline: 'Cơ học tính toán, phân tích phần tử hữu hạn (FEM), mô phỏng kết cấu và dao động.',
  },
  'fas::Vật lý Kỹ thuật': {
    image: '/images/major-physics.jpg',
    category: 'Vật lý Kỹ thuật',
    tagline: 'Quang học ứng dụng, vật lý chất rắn, laser và công nghệ cảm biến hiện đại.',
  },
  'fas::Khoa học dữ liệu': {
    image: '/images/major-cse.jpg',
    category: 'Khoa học Dữ liệu',
    tagline: 'Thống kê toán học, học máy (Machine Learning), khai phá dữ liệu lớn và phân tích AI.',
  },
  'fas::Kỹ thuật Hạt nhân': {
    image: '/images/major-physics.jpg',
    category: 'Kỹ thuật Hạt nhân',
    tagline: 'Vật lý hạt nhân ứng dụng, kỹ thuật bức xạ y sinh, năng lượng và an toàn hạt nhân.',
  },
  'fas::Kỹ thuật Lượng tử': {
    image: '/images/major-physics.jpg',
    category: 'Kỹ thuật Lượng tử',
    tagline: 'Vật lý lượng tử, quang tử học, tính toán lượng tử và vật liệu nano thế hệ mới.',
  },

  // 8. Khoa Công nghệ Vật liệu (fmt)
  'fmt::Kỹ thuật Vật liệu': {
    image: '/images/major-materials.jpg',
    category: 'Kỹ thuật Vật liệu',
    tagline: 'Kim loại, polymer, ceramic, composite và phân tích vi cấu trúc vật liệu kỹ thuật.',
  },
  'fmt::Kỹ thuật Bán dẫn': {
    image: '/images/major-ic.jpg',
    category: 'Kỹ thuật Bán dẫn',
    tagline: 'Vật liệu bán dẫn, công nghệ chế tạo wafer, đóng gói – kiểm thử chip (ATP).',
  },
  'fmt::Kỹ thuật Chế biến khoáng sản': {
    image: '/images/major-materials.jpg',
    category: 'Chế biến Khoáng sản',
    tagline: 'Tuyển khoáng, luyện kim, chế biến sâu tài nguyên khoáng sản và vật liệu vô cơ.',
  },

  // 9. Khoa Quản lý Công nghiệp (sim)
  'sim::Quản lý công nghiệp': {
    image: '/images/major-management.jpg',
    category: 'Quản lý Công nghiệp',
    tagline: 'Quản trị vận hành nhà máy, tối ưu hóa sản xuất, chất lượng và dự án kỹ thuật.',
  },
  'sim::Quản trị Kinh doanh': {
    image: '/images/major-management.jpg',
    category: 'Quản trị Kinh doanh',
    tagline: 'Chiến lược doanh nghiệp, tài chính, marketing và đổi mới sáng tạo trong công nghiệp.',
  },
  'sim::Kỹ thuật Hệ thống Công nghiệp': {
    image: '/images/major-management.jpg',
    category: 'Hệ thống Công nghiệp',
    tagline: 'Vận trù học, mô phỏng tối ưu hóa hệ thống sản xuất và chuyển đổi số nhà máy.',
  },
  'sim::Logistics và Quản lý Chuỗi cung ứng': {
    image: '/images/major-management.jpg',
    category: 'Logistics & Chuỗi cung ứng',
    tagline: 'Quản trị kho bãi, vận tải đa phương thức, xuất nhập khẩu và tối ưu chuỗi cung ứng.',
  },

  // 10. Khoa Môi trường và Tài nguyên (fenr)
  'fenr::Kỹ thuật Môi trường': {
    image: '/images/major-environment.jpg',
    category: 'Kỹ thuật Môi trường',
    tagline: 'Công nghệ xử lý nước thải, khí thải, chất thải rắn và kiểm soát ô nhiễm công nghiệp.',
  },
  'fenr::Quản lý Tài nguyên và Môi trường': {
    image: '/images/major-environment.jpg',
    category: 'Quản lý Tài nguyên & MT',
    tagline: 'Đánh giá tác động môi trường (ĐTM), quy hoạch tài nguyên, ESG và phát triển bền vững.',
  },
  'fenr::Kinh tế tài nguyên thiên nhiên': {
    image: '/images/major-environment.jpg',
    category: 'Kinh tế Tài nguyên',
    tagline: 'Kinh tế môi trường, định giá tài nguyên thiên nhiên, thị trường carbon và tăng trưởng xanh.',
  },

  // 11. Khoa Kỹ thuật Địa chất và Dầu khí (fge)
  'fge::Kỹ thuật Địa chất': {
    image: '/images/major-environment.jpg',
    category: 'Kỹ thuật Địa chất',
    tagline: 'Khảo sát địa chất công trình, địa chất thủy văn, khoáng sản và phòng chống tai biến.',
  },
  'fge::Kỹ thuật Dầu khí': {
    image: '/images/major-environment.jpg',
    category: 'Kỹ thuật Dầu khí',
    tagline: 'Thăm dò, khoan khai thác dầu khí, kỹ thuật mỏ và công nghệ năng lượng địa nhiệt.',
  },
  'fge::Địa Kỹ thuật Xây dựng': {
    image: '/images/major-civil.jpg',
    category: 'Địa Kỹ thuật Xây dựng',
    tagline: 'Cơ học đất đá, thiết kế nền móng công trình cao tầng, công trình ngầm và xử lý nền yếu.',
  },

  // 12. Chương trình Kỹ sư Chất lượng cao Việt – Pháp (pfiev)
  'pfiev::Kỹ thuật Cơ điện tử': {
    image: '/images/major-mechanical.jpg',
    category: 'PFIEV · Cơ điện tử',
    tagline: 'Đào tạo kỹ sư chuẩn Pháp về cơ điện tử, hệ thống tự động và robot thông minh.',
  },
  'pfiev::Hàng không': {
    image: '/images/major-aerospace.jpg',
    category: 'PFIEV · Hàng không',
    tagline: 'Đào tạo kỹ sư chuẩn Pháp về khí động lực học, kết cấu và công nghệ hàng không.',
  },
  'pfiev::Vật liệu Polymer và Composite': {
    image: '/images/major-materials.jpg',
    category: 'PFIEV · Polymer & Composite',
    tagline: 'Nghiên cứu và gia công vật liệu polymer, composite kỹ thuật cao theo chuẩn châu Âu.',
  },
  'pfiev::Vật liệu và Năng lượng': {
    image: '/images/major-materials.jpg',
    category: 'PFIEV · Vật liệu & Năng lượng',
    tagline: 'Vật liệu tiên tiến ứng dụng trong lưu trữ, chuyển hóa năng lượng và công nghệ xanh.',
  },
  'pfiev::Viễn thông': {
    image: '/images/major-electrical.jpg',
    category: 'PFIEV · Viễn thông',
    tagline: 'Hệ thống truyền thông số, mạng viễn thông băng rộng và xử lý tín hiệu chuẩn Pháp.',
  },
  'pfiev::Hệ thống năng lượng điện': {
    image: '/images/major-electrical.jpg',
    category: 'PFIEV · Năng lượng Điện',
    tagline: 'Hệ thống điện hiện đại, chuyển dịch năng lượng và lưới điện thông minh chuẩn châu Âu.',
  },
  'pfiev::Kỹ thuật và quản lý nước đô thị': {
    image: '/images/major-environment.jpg',
    category: 'PFIEV · Nước Đô thị',
    tagline: 'Thủy văn đô thị, cấp thoát nước bền vững và quản lý tài nguyên nước hiện đại.',
  },
  'pfiev::Xây dựng dân dụng - Công nghiệp và Hiệu quả': {
    image: '/images/major-civil.jpg',
    category: 'PFIEV · Xây dựng Hiệu quả',
    tagline: 'Kết cấu công trình dân dụng – công nghiệp và công trình tiết kiệm năng lượng.',
  },

  // 13. Chương trình Tiên tiến OISP (oisp_tt)
  'oisp_tt::Vi mạch - Hệ thống phần cứng': {
    image: '/images/major-ic.jpg',
    category: 'CTTT · Vi mạch & Phần cứng',
    tagline: 'Chương trình tiếng Anh chuẩn quốc tế về thiết kế vi mạch, FPGA và hệ thống phần cứng.',
  },
  'oisp_tt::Hệ thống Năng lượng': {
    image: '/images/major-electrical.jpg',
    category: 'CTTT · Hệ thống Năng lượng',
    tagline: 'Chương trình tiếng Anh về kỹ thuật điện, điện tử công suất và năng lượng bền vững.',
  },
  'oisp_tt::Kỹ thuật Điều khiển và Tự động hoá': {
    image: '/images/major-electrical.jpg',
    category: 'CTTT · Điều khiển & Tự động hóa',
    tagline: 'Chương trình tiếng Anh về điều khiển tự động, robot và hệ thống thông minh.',
  },
  'oisp_tt::Hệ thống Viễn thông': {
    image: '/images/major-electrical.jpg',
    category: 'CTTT · Hệ thống Viễn thông',
    tagline: 'Chương trình tiếng Anh về truyền thông không dây, xử lý tín hiệu và mạng tốc độ cao.',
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
 * Tra cứu chính xác ảnh & mô tả cho từng chuyên ngành (khớp 100% toàn bộ 68 ngành HCMUT).
 */
export function getMajorVisual(facultyId: string, majorName?: string): MajorVisual {
  const cleanName = (majorName || '').trim();
  if (!cleanName || cleanName === UNDECLARED_MAJOR) {
    return getFacultyVisual(facultyId);
  }

  const exact = EXACT_MAJOR_VISUALS[`${facultyId}::${cleanName}`];
  if (exact) return exact;

  // Normalized fallback (xử lý trường hợp sai khác dấu hòa/hoá hoặc khoảng trắng)
  const normalizedTarget = cleanName
    .toLowerCase()
    .replace(/hoá/g, 'hóa')
    .replace(/\s+/g, ' ');

  for (const [key, visual] of Object.entries(EXACT_MAJOR_VISUALS)) {
    const [kFac, kMajor] = key.split('::');
    if (
      kFac === facultyId &&
      kMajor.toLowerCase().replace(/hoá/g, 'hóa').replace(/\s+/g, ' ') === normalizedTarget
    ) {
      return visual;
    }
  }

  return getFacultyVisual(facultyId);
}
