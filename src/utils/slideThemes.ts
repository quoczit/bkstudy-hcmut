import type {
  SlideCoverStyle,
  SlideDeckTheme,
  SlideDecorStyle,
  SlideFontPairing,
  SlideThemePresetId,
} from '../types';

export interface ResolvedSlideTheme {
  presetId: SlideThemePresetId;
  name: string;
  tagline: string;
  category: 'light' | 'dark';
  isDark: boolean;
  bg: string;
  surface: string;
  surfaceBorder: string;
  subtleFill: string;
  primary: string;
  onPrimary: string;
  accent: string;
  onAccent: string;
  text: string;
  textMuted: string;
  codeBg: string;
  codeHeader: string;
  codeText: string;
  fontPairing: SlideFontPairing;
  decorStyle: SlideDecorStyle;
  coverStyle: SlideCoverStyle;
  headingFontCss: string;
  bodyFontCss: string;
  pptxHeadingFont: string;
  pptxBodyFont: string;
}

export interface SlideThemePreset {
  id: SlideThemePresetId;
  name: string;
  tagline: string;
  category: 'light' | 'dark';
  isDark: boolean;
  bg: string;
  surface: string;
  surfaceBorder: string;
  subtleFill: string;
  primary: string;
  accent: string;
  text: string;
  textMuted: string;
  codeBg: string;
  codeHeader: string;
  codeText: string;
  defaultFontPairing: SlideFontPairing;
  defaultDecorStyle: SlideDecorStyle;
  defaultCoverStyle: SlideCoverStyle;
}

export const SLIDE_THEME_PRESETS: SlideThemePreset[] = [
  {
    id: 'hcmut-atelier',
    name: 'Atelier Bách Khoa',
    tagline: 'Giấy kem kiến trúc · Xanh mực sâu · Cam đất nghệ thuật',
    category: 'light',
    isDark: false,
    bg: '#F8F6F1',
    surface: '#FFFFFF',
    surfaceBorder: '#E5DFD3',
    subtleFill: '#EFECE3',
    primary: '#0F2544',
    accent: '#C95B1E',
    text: '#1C1B18',
    textMuted: '#635E54',
    codeBg: '#0E1729',
    codeHeader: '#F2A65A',
    codeText: '#F1F5F9',
    defaultFontPairing: 'editorial-serif',
    defaultDecorStyle: 'architectural',
    defaultCoverStyle: 'split-panel',
  },
  {
    id: 'kyoto-washi',
    name: 'Kyoto Washi',
    tagline: 'Giấy thủ công Nhật · Chàm Indigo · Đỏ son thanh thoát',
    category: 'light',
    isDark: false,
    bg: '#FBF8F3',
    surface: '#FFFFFF',
    surfaceBorder: '#E7DFD2',
    subtleFill: '#F2ECE1',
    primary: '#263A5C',
    accent: '#C24136',
    text: '#23201C',
    textMuted: '#6B645A',
    codeBg: '#162033',
    codeHeader: '#F4A261',
    codeText: '#F8FAFC',
    defaultFontPairing: 'editorial-serif',
    defaultDecorStyle: 'organic-waves',
    defaultCoverStyle: 'framed-gallery',
  },
  {
    id: 'bauhaus-studio',
    name: 'Bauhaus Gallery',
    tagline: 'Hình học Thụy Sĩ · Đen mực · Đỏ chu sa sắc bén',
    category: 'light',
    isDark: false,
    bg: '#FFFFFF',
    surface: '#F7F7F5',
    surfaceBorder: '#E2E2DC',
    subtleFill: '#EFEFEB',
    primary: '#161616',
    accent: '#D9381E',
    text: '#161616',
    textMuted: '#5C5C57',
    codeBg: '#18181B',
    codeHeader: '#F97316',
    codeText: '#F4F4F5',
    defaultFontPairing: 'modern-sans',
    defaultDecorStyle: 'geometric',
    defaultCoverStyle: 'diagonal-modern',
  },
  {
    id: 'sage-editorial',
    name: 'Sage Editorial',
    tagline: 'Xanh rừng sâu · Đồng cổ · Thanh lịch kiểu bảo tàng',
    category: 'light',
    isDark: false,
    bg: '#F5F7F4',
    surface: '#FFFFFF',
    surfaceBorder: '#DCE3DA',
    subtleFill: '#E9EFE7',
    primary: '#1B4332',
    accent: '#B68D40',
    text: '#1B241E',
    textMuted: '#58665C',
    codeBg: '#10211A',
    codeHeader: '#E9C46A',
    codeText: '#ECFDF5',
    defaultFontPairing: 'editorial-serif',
    defaultDecorStyle: 'minimal',
    defaultCoverStyle: 'framed-gallery',
  },
  {
    id: 'nordic-mist',
    name: 'Nordic Mist',
    tagline: 'Sương Bắc Âu mát mắt · Xám xanh Slate · Xanh băng',
    category: 'light',
    isDark: false,
    bg: '#F3F6FA',
    surface: '#FFFFFF',
    surfaceBorder: '#DCE5F0',
    subtleFill: '#E7EEF7',
    primary: '#1E3A5F',
    accent: '#0284C7',
    text: '#162336',
    textMuted: '#5A6D85',
    codeBg: '#0F1B2D',
    codeHeader: '#38BDF8',
    codeText: '#F1F5F9',
    defaultFontPairing: 'modern-sans',
    defaultDecorStyle: 'grid-tech',
    defaultCoverStyle: 'diagonal-modern',
  },
  {
    id: 'terracotta-warmth',
    name: 'Terracotta Studio',
    tagline: 'Cát ấm Địa Trung Hải · Nâu Espresso · Gốm đất nung',
    category: 'light',
    isDark: false,
    bg: '#FAF5EE',
    surface: '#FFFFFF',
    surfaceBorder: '#E9DDD0',
    subtleFill: '#F2E7DA',
    primary: '#3D2314',
    accent: '#C85A32',
    text: '#291A12',
    textMuted: '#735B4C',
    codeBg: '#21150F',
    codeHeader: '#F4A261',
    codeText: '#FAF5EE',
    defaultFontPairing: 'editorial-serif',
    defaultDecorStyle: 'organic-waves',
    defaultCoverStyle: 'framed-gallery',
  },
  {
    id: 'lavender-paper',
    name: 'Lilac Academic',
    tagline: 'Giấy oải hương nhẹ · Tím mận sâu · Vàng hổ phách',
    category: 'light',
    isDark: false,
    bg: '#F7F5FA',
    surface: '#FFFFFF',
    surfaceBorder: '#E5DFEE',
    subtleFill: '#EEE8F6',
    primary: '#3B1E54',
    accent: '#D97706',
    text: '#211829',
    textMuted: '#655973',
    codeBg: '#1A1026',
    codeHeader: '#FBBF24',
    codeText: '#F5F3FF',
    defaultFontPairing: 'editorial-serif',
    defaultDecorStyle: 'architectural',
    defaultCoverStyle: 'split-panel',
  },
  {
    id: 'cobalt-classic',
    name: 'Cobalt Modern',
    tagline: 'Trắng tinh gọn · Xanh Cobalt ĐHBK · Điểm nhấn cam',
    category: 'light',
    isDark: false,
    bg: '#FFFFFF',
    surface: '#F5F8FC',
    surfaceBorder: '#D8E2F0',
    subtleFill: '#E7EFFA',
    primary: '#0B4EA2',
    accent: '#E66B22',
    text: '#1E293B',
    textMuted: '#52627A',
    codeBg: '#0F1D3A',
    codeHeader: '#F5A623',
    codeText: '#F8FAFC',
    defaultFontPairing: 'classic-academic',
    defaultDecorStyle: 'geometric',
    defaultCoverStyle: 'split-panel',
  },
  {
    id: 'midnight-blueprint',
    name: 'Midnight Blueprint',
    tagline: 'Bản vẽ kỹ thuật đêm · Xanh băng · Tọa độ lưới mịn',
    category: 'dark',
    isDark: true,
    bg: '#0C1524',
    surface: '#142136',
    surfaceBorder: '#243654',
    subtleFill: '#1B2B46',
    primary: '#1E40AF',
    accent: '#38BDF8',
    text: '#F1F5F9',
    textMuted: '#94A3B8',
    codeBg: '#070D18',
    codeHeader: '#F59E0B',
    codeText: '#E2E8F0',
    defaultFontPairing: 'technical-mono',
    defaultDecorStyle: 'grid-tech',
    defaultCoverStyle: 'editorial-poster',
  },
  {
    id: 'obsidian-gold',
    name: 'Obsidian Keynote',
    tagline: 'Đen nhung tối giản · Vàng champagne · Sân khấu cao cấp',
    category: 'dark',
    isDark: true,
    bg: '#121216',
    surface: '#1B1B22',
    surfaceBorder: '#2C2C36',
    subtleFill: '#23232C',
    primary: '#2A2738',
    accent: '#D4AF37',
    text: '#F5F3EE',
    textMuted: '#A1A1AA',
    codeBg: '#0A0A0E',
    codeHeader: '#E5C158',
    codeText: '#F4F4F5',
    defaultFontPairing: 'editorial-serif',
    defaultDecorStyle: 'minimal',
    defaultCoverStyle: 'editorial-poster',
  },
  {
    id: 'cyber-emerald',
    name: 'Matrix Lab',
    tagline: 'Đen rừng sâu · Ngọc lục bảo · Chuẩn AI & Kỹ thuật phần mềm',
    category: 'dark',
    isDark: true,
    bg: '#091311',
    surface: '#10201C',
    surfaceBorder: '#1E3831',
    subtleFill: '#162C26',
    primary: '#065F46',
    accent: '#10B981',
    text: '#ECFDF5',
    textMuted: '#86ADA1',
    codeBg: '#050C0A',
    codeHeader: '#34D399',
    codeText: '#D1FAE5',
    defaultFontPairing: 'technical-mono',
    defaultDecorStyle: 'grid-tech',
    defaultCoverStyle: 'split-panel',
  },
  {
    id: 'crimson-noir',
    name: 'Crimson Noir',
    tagline: 'Than chì điện ảnh · Đỏ rượu vang · Hồng san hô sắc sảo',
    category: 'dark',
    isDark: true,
    bg: '#141013',
    surface: '#1F181D',
    surfaceBorder: '#352931',
    subtleFill: '#292026',
    primary: '#881337',
    accent: '#FB7185',
    text: '#FDF2F4',
    textMuted: '#B89CA4',
    codeBg: '#0D090C',
    codeHeader: '#FDA4AF',
    codeText: '#FFE4E6',
    defaultFontPairing: 'editorial-serif',
    defaultDecorStyle: 'organic-waves',
    defaultCoverStyle: 'editorial-poster',
  },
];

export const CURATED_PRIMARY_SWATCHES = [
  '#0F2544',
  '#0B4EA2',
  '#1B4332',
  '#161616',
  '#3B1E54',
  '#3D2314',
  '#881337',
  '#065F46',
  '#1E3A5F',
  '#263A5C',
];

export const CURATED_ACCENT_SWATCHES = [
  '#C95B1E',
  '#D9381E',
  '#B68D40',
  '#0284C7',
  '#D4AF37',
  '#10B981',
  '#FB7185',
  '#C24136',
  '#7C3AED',
  '#F59E0B',
];

function isValidHex(hex?: string): hex is string {
  return Boolean(hex && /^#[0-9A-Fa-f]{6}$/.test(hex.trim()));
}

/**
 * Compute readable contrasting text color (#FFFFFF or #111827) for any background hex.
 */
export function getContrastText(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#111827' : '#FFFFFF';
}

export function resolveSlideTheme(theme?: SlideDeckTheme): ResolvedSlideTheme {
  const preset =
    SLIDE_THEME_PRESETS.find((p) => p.id === theme?.presetId) ||
    SLIDE_THEME_PRESETS[0];

  const primary = isValidHex(theme?.primaryColor)
    ? theme!.primaryColor.trim().toUpperCase()
    : preset.primary;
  const accent = isValidHex(theme?.accentColor)
    ? theme!.accentColor.trim().toUpperCase()
    : preset.accent;

  const fontPairing = theme?.fontPairing || preset.defaultFontPairing;
  const decorStyle = theme?.decorStyle || preset.defaultDecorStyle;
  const coverStyle = theme?.coverStyle || preset.defaultCoverStyle;

  let headingFontCss = "'Noto Serif', 'Times New Roman', serif";
  let bodyFontCss = "'Be Vietnam Pro', 'Segoe UI', sans-serif";
  let pptxHeadingFont = 'Times New Roman';
  let pptxBodyFont = 'Calibri';

  if (fontPairing === 'modern-sans') {
    headingFontCss = "'Be Vietnam Pro', 'Segoe UI', sans-serif";
    bodyFontCss = "'Be Vietnam Pro', 'Segoe UI', sans-serif";
    pptxHeadingFont = 'Calibri';
    pptxBodyFont = 'Calibri';
  } else if (fontPairing === 'technical-mono') {
    headingFontCss = "'Be Vietnam Pro', 'Segoe UI', sans-serif";
    bodyFontCss = "'Be Vietnam Pro', 'Segoe UI', sans-serif";
    pptxHeadingFont = 'Segoe UI';
    pptxBodyFont = 'Calibri';
  } else if (fontPairing === 'classic-academic') {
    headingFontCss = "'Times New Roman', 'Noto Serif', serif";
    bodyFontCss = "'Times New Roman', 'Noto Serif', serif";
    pptxHeadingFont = 'Times New Roman';
    pptxBodyFont = 'Times New Roman';
  }

  return {
    presetId: preset.id,
    name: preset.name,
    tagline: preset.tagline,
    category: preset.category,
    isDark: preset.isDark,
    bg: preset.bg,
    surface: preset.surface,
    surfaceBorder: preset.surfaceBorder,
    subtleFill: preset.subtleFill,
    primary,
    onPrimary: getContrastText(primary),
    accent,
    onAccent: getContrastText(accent),
    text: preset.text,
    textMuted: preset.textMuted,
    codeBg: preset.codeBg,
    codeHeader: preset.codeHeader,
    codeText: preset.codeText,
    fontPairing,
    decorStyle,
    coverStyle,
    headingFontCss,
    bodyFontCss,
    pptxHeadingFont,
    pptxBodyFont,
  };
}
