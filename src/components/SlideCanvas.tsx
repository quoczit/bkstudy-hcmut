import React from 'react';
import type { SlideDeck, SlideItem } from '../types';
import { resolveSlideTheme } from '../utils/slideThemes';
import { FormulaBlock, MathText } from './MathText';

export const BkCubeLogo: React.FC<{ className?: string }> = ({
  className = 'w-8 h-8',
}) => (
  <svg viewBox="0 0 100 100" className={className} aria-label="Logo BK TP.HCM">
    <polygon points="50,6 70,18 50,30 30,18" fill="#0B4EA2" />
    <polygon points="30,18 50,30 50,52 30,40" fill="#0E2F76" />
    <polygon points="70,18 70,40 50,52 50,30" fill="#0082D6" />
    <polygon points="14,50 34,38 50,48 30,60" fill="#0082D6" />
    <polygon points="14,50 30,60 30,82 14,72" fill="#0B4EA2" />
    <polygon points="30,60 50,48 50,70 30,82" fill="#0E2F76" />
    <polygon points="86,50 66,38 50,48 70,60" fill="#0E2F76" />
    <polygon points="86,50 70,60 70,82 86,72" fill="#0B4EA2" />
    <polygon points="70,60 50,48 50,70 70,82" fill="#0082D6" />
    <polygon points="50,32 68,42 68,62 50,72 32,62 32,42" fill="#FFFFFF" />
    <text
      x="50"
      y="54"
      textAnchor="middle"
      fontSize="18"
      fontWeight="800"
      fill="#0E2F76"
      fontFamily="Arial, sans-serif"
    >
      BK
    </text>
    <text
      x="50"
      y="64"
      textAnchor="middle"
      fontSize="7.5"
      fontWeight="700"
      fill="#0066B3"
      fontFamily="Arial, sans-serif"
    >
      TP.HCM
    </text>
  </svg>
);

interface SlideCanvasProps {
  deck: SlideDeck;
  slide: SlideItem;
  pageNumber: number;
  compact?: boolean;
}

function formatChapterDisplay(badge?: string): string {
  const b = (badge || '01').trim();
  if (/^\d$/.test(b)) return `0${b}`;
  return b;
}

export const SlideCanvas: React.FC<SlideCanvasProps> = ({
  deck,
  slide,
  pageNumber,
  compact = false,
}) => {
  const theme = resolveSlideTheme(deck.theme);
  const fontScale = compact ? 'text-[8.5px]' : 'text-[12.5px] sm:text-[13.5px]';

  // Subtle artistic background texture based on decorStyle
  const bgStyle: React.CSSProperties = {
    backgroundColor: theme.bg,
    color: theme.text,
    fontFamily: theme.bodyFontCss,
    ...(theme.decorStyle === 'architectural'
      ? {
          backgroundImage: theme.isDark
            ? 'radial-gradient(rgba(255,255,255,0.065) 1px, transparent 1px)'
            : 'radial-gradient(rgba(15,37,68,0.055) 1px, transparent 1px)',
          backgroundSize: compact ? '10px 10px' : '22px 22px',
        }
      : theme.decorStyle === 'grid-tech'
      ? {
          backgroundImage: theme.isDark
            ? 'linear-gradient(to right, rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.045) 1px, transparent 1px)'
            : 'linear-gradient(to right, rgba(15,37,68,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,37,68,0.045) 1px, transparent 1px)',
          backgroundSize: compact ? '14px 14px' : '32px 32px',
        }
      : {}),
  };

  // 1. COVER SLIDE — 4 MASTERED ARTISTIC COMPOSITIONS!
  if (slide.layout === 'cover') {
    const advisorText = deck.advisorName.startsWith('GVHD')
      ? deck.advisorName
      : `GVHD: ${deck.advisorName}`;

    // 1A. EDITORIAL POSTER COVER (Dramatic Full-Bleed Primary Canvas)
    if (theme.coverStyle === 'editorial-poster') {
      return (
        <div
          className="relative aspect-[16/9] w-full overflow-hidden select-none flex flex-col justify-between p-[6%]"
          style={{
            backgroundColor: theme.isDark ? theme.bg : theme.primary,
            color: theme.isDark ? theme.text : theme.onPrimary,
            fontFamily: theme.bodyFontCss,
            ...(theme.decorStyle === 'grid-tech'
              ? {
                  backgroundImage:
                    'linear-gradient(to right, rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.05) 1px, transparent 1px)',
                  backgroundSize: compact ? '14px 14px' : '30px 30px',
                }
              : {}),
          }}
        >
          {/* Outer hairline frame + luminous accent glow */}
          <div
            className="pointer-events-none absolute inset-[3.5%] border"
            style={{
              borderColor: theme.isDark ? `${theme.accent}35` : `${theme.onPrimary}24`,
            }}
          />
          <svg
            viewBox="0 0 800 450"
            className="pointer-events-none absolute inset-0 w-full h-full"
            preserveAspectRatio="xMidYMid slice"
          >
            <circle
              cx="700"
              cy="110"
              r="180"
              fill={theme.accent}
              fillOpacity={theme.isDark ? '0.12' : '0.16'}
            />
            <circle
              cx="700"
              cy="110"
              r="240"
              fill="none"
              stroke={theme.accent}
              strokeOpacity="0.28"
              strokeWidth="1.2"
            />
            <path
              d="M 520 450 Q 650 320 800 350"
              fill="none"
              stroke={theme.isDark ? theme.text : theme.onPrimary}
              strokeOpacity="0.14"
              strokeWidth="1.2"
            />
          </svg>

          {/* Top Masthead */}
          <div className="relative z-10 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <BkCubeLogo className={compact ? 'w-5 h-5' : 'w-9 h-9'} />
              <div className="leading-tight">
                <div
                  className={`uppercase tracking-[0.14em] opacity-70 ${
                    compact ? 'text-[4.5px]' : 'text-[9px]'
                  }`}
                >
                  ĐẠI HỌC QUỐC GIA TP. HỒ CHÍ MINH
                </div>
                <div
                  className={`font-bold uppercase tracking-[0.08em] ${
                    compact ? 'text-[5.5px]' : 'text-[11px]'
                  }`}
                >
                  TRƯỜNG ĐẠI HỌC BÁCH KHOA
                </div>
              </div>
            </div>
            <span
              className={`font-mono uppercase tracking-[0.2em] px-2 py-0.5 rounded border ${
                compact ? 'text-[4.5px]' : 'text-[9.5px]'
              }`}
              style={{
                borderColor: `${theme.accent}66`,
                color: theme.accent,
              }}
            >
              {deck.dateLabel}
            </span>
          </div>

          {/* Center Hero Title */}
          <div className="relative z-10 max-w-[82%] space-y-2.5 sm:space-y-3.5 my-auto">
            <div className="flex items-center gap-2.5">
              <span
                className={compact ? 'w-5 h-[1.5px]' : 'w-11 h-[3px]'}
                style={{ backgroundColor: theme.accent }}
              />
              <span
                className={`font-semibold uppercase tracking-[0.2em] ${
                  compact ? 'text-[5.5px]' : 'text-[10.5px] sm:text-xs'
                }`}
                style={{ color: theme.accent }}
              >
                BÁO CÁO BÀI TẬP LỚN
              </span>
            </div>
            <h2
              className={`font-bold leading-[1.12] tracking-tight ${
                compact ? 'text-[11px]' : 'text-2xl sm:text-[36px]'
              }`}
              style={{ fontFamily: theme.headingFontCss }}
            >
              {slide.title || deck.title}
            </h2>
            <p
              className={`italic opacity-80 ${
                compact ? 'text-[6.5px]' : 'text-xs sm:text-base'
              }`}
            >
              Môn học: {slide.subtitle || deck.subjectName}
            </p>
          </div>

          {/* Bottom Colophon */}
          <div
            className={`relative z-10 pt-2.5 border-t flex items-center justify-between ${
              compact ? 'text-[5.5px]' : 'text-xs'
            }`}
            style={{
              borderColor: theme.isDark ? `${theme.text}20` : `${theme.onPrimary}24`,
            }}
          >
            <span className="font-semibold">{deck.classGroupLabel}</span>
            <span className="opacity-80">{advisorText}</span>
          </div>
        </div>
      );
    }

    // 1B. FRAMED GALLERY COVER (Museum Exhibition Poster — Double-Inset Frame)
    if (theme.coverStyle === 'framed-gallery') {
      return (
        <div
          className="relative aspect-[16/9] w-full overflow-hidden select-none p-[4.5%]"
          style={bgStyle}
        >
          {/* Delicate Organic Wave Background Accent */}
          <svg
            viewBox="0 0 800 450"
            className="pointer-events-none absolute inset-0 w-full h-full"
            preserveAspectRatio="xMidYMid slice"
          >
            <path
              d="M -20 380 C 160 310, 290 430, 480 370 C 640 320, 720 370, 820 330"
              fill="none"
              stroke={theme.accent}
              strokeOpacity="0.18"
              strokeWidth="1.5"
            />
            <path
              d="M -20 405 C 180 340, 320 450, 500 392 C 650 345, 730 390, 820 358"
              fill="none"
              stroke={theme.primary}
              strokeOpacity="0.12"
              strokeWidth="1"
            />
          </svg>

          {/* Outer + Inner Gallery Frame */}
          <div
            className="relative z-10 w-full h-full border p-[1.2%]"
            style={{ borderColor: theme.primary }}
          >
            <div
              className="w-full h-full border flex flex-col justify-between items-center text-center px-[7%] py-[4.5%]"
              style={{ borderColor: `${theme.accent}70` }}
            >
              {/* Top Emblem + University */}
              <div className="flex items-center gap-2.5">
                <BkCubeLogo className={compact ? 'w-4 h-4' : 'w-8 h-8'} />
                <div className="text-left leading-tight">
                  <div
                    className={`uppercase tracking-[0.14em] ${
                      compact ? 'text-[4.5px]' : 'text-[8.5px]'
                    }`}
                    style={{ color: theme.textMuted }}
                  >
                    ĐẠI HỌC QUỐC GIA TP. HỒ CHÍ MINH
                  </div>
                  <div
                    className={`font-bold uppercase tracking-[0.06em] ${
                      compact ? 'text-[5.5px]' : 'text-[10.5px]'
                    }`}
                    style={{ color: theme.primary }}
                  >
                    TRƯỜNG ĐẠI HỌC BÁCH KHOA
                  </div>
                </div>
              </div>

              {/* Center Typographic Showcase */}
              <div className="space-y-2 sm:space-y-3 max-w-2xl">
                <div className="flex items-center justify-center gap-2.5">
                  <span
                    className={compact ? 'w-3 h-[1px]' : 'w-8 h-[1.5px]'}
                    style={{ backgroundColor: theme.accent }}
                  />
                  <span
                    className={`font-semibold uppercase tracking-[0.18em] ${
                      compact ? 'text-[5px]' : 'text-[10px]'
                    }`}
                    style={{ color: theme.accent }}
                  >
                    BÁO CÁO BÀI TẬP LỚN
                  </span>
                  <span
                    className={compact ? 'w-3 h-[1px]' : 'w-8 h-[1.5px]'}
                    style={{ backgroundColor: theme.accent }}
                  />
                </div>

                <h2
                  className={`font-bold leading-[1.15] tracking-tight ${
                    compact ? 'text-[10.5px]' : 'text-xl sm:text-[31px]'
                  }`}
                  style={{
                    fontFamily: theme.headingFontCss,
                    color: theme.isDark ? theme.text : theme.primary,
                  }}
                >
                  {slide.title || deck.title}
                </h2>

                <p
                  className={`italic ${compact ? 'text-[6px]' : 'text-xs sm:text-sm'}`}
                  style={{ color: theme.textMuted }}
                >
                  Môn học: {slide.subtitle || deck.subjectName}
                </p>
              </div>

              {/* Bottom Exhibition Colophon */}
              <div
                className={`w-full pt-2 border-t flex items-center justify-between ${
                  compact ? 'text-[5px]' : 'text-[10.5px]'
                }`}
                style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}
              >
                <span className="font-semibold" style={{ color: theme.text }}>
                  {deck.classGroupLabel}
                </span>
                <span>{advisorText}</span>
                <span className="font-mono">{deck.dateLabel}</span>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // 1C. DIAGONAL MODERN COVER (Contemporary Swiss / Bauhaus Poster)
    if (theme.coverStyle === 'diagonal-modern') {
      return (
        <div
          className="relative aspect-[16/9] w-full overflow-hidden select-none flex flex-col justify-between p-[5.8%]"
          style={bgStyle}
        >
          {/* Sculpted Diagonal Geometric Composition on Right */}
          <svg
            viewBox="0 0 800 450"
            className="pointer-events-none absolute inset-0 w-full h-full"
            preserveAspectRatio="none"
          >
            <polygon points="560,0 800,0 800,450 470,450" fill={theme.primary} />
            <polygon
              points="546,0 562,0 472,450 456,450"
              fill={theme.accent}
            />
            <circle
              cx="695"
              cy="125"
              r="58"
              fill={theme.accent}
              fillOpacity="0.88"
            />
            <circle
              cx="645"
              cy="340"
              r="85"
              fill="none"
              stroke={theme.onPrimary}
              strokeOpacity="0.22"
              strokeWidth="2"
            />
          </svg>

          {/* Left Top University Masthead */}
          <div className="relative z-10 flex items-center gap-2.5 max-w-[60%]">
            <BkCubeLogo className={compact ? 'w-5 h-5' : 'w-9 h-9'} />
            <div className="leading-tight">
              <div
                className={`uppercase tracking-[0.12em] ${
                  compact ? 'text-[4.5px]' : 'text-[9px]'
                }`}
                style={{ color: theme.textMuted }}
              >
                ĐẠI HỌC QUỐC GIA TP. HỒ CHÍ MINH
              </div>
              <div
                className={`font-bold uppercase tracking-[0.06em] ${
                  compact ? 'text-[5.5px]' : 'text-[10.5px]'
                }`}
                style={{ color: theme.isDark ? theme.text : theme.primary }}
              >
                TRƯỜNG ĐẠI HỌC BÁCH KHOA
              </div>
            </div>
          </div>

          {/* Left Bold Swiss Typography */}
          <div className="relative z-10 max-w-[58%] space-y-2.5 my-auto">
            <span
              className={`inline-block font-mono font-bold uppercase tracking-[0.16em] px-2 py-0.5 rounded ${
                compact ? 'text-[5px]' : 'text-[10px]'
              }`}
              style={{
                backgroundColor: theme.accent,
                color: theme.onAccent,
              }}
            >
              BÁO CÁO BÀI TẬP LỚN
            </span>

            <h2
              className={`font-bold leading-[1.12] tracking-tight ${
                compact ? 'text-[10.5px]' : 'text-xl sm:text-[31px]'
              }`}
              style={{
                fontFamily: theme.headingFontCss,
                color: theme.isDark ? theme.text : theme.primary,
              }}
            >
              {slide.title || deck.title}
            </h2>

            <p
              className={`font-medium ${compact ? 'text-[6px]' : 'text-xs sm:text-sm'}`}
              style={{ color: theme.textMuted }}
            >
              {slide.subtitle || deck.subjectName}
            </p>
          </div>

          {/* Left Bottom Metadata */}
          <div
            className={`relative z-10 max-w-[54%] flex flex-wrap items-center gap-x-4 gap-y-1 ${
              compact ? 'text-[5px]' : 'text-[10.5px]'
            }`}
            style={{ color: theme.textMuted }}
          >
            <span className="font-bold" style={{ color: theme.text }}>
              {deck.classGroupLabel}
            </span>
            <span>{advisorText}</span>
            <span className="font-mono">{deck.dateLabel}</span>
          </div>
        </div>
      );
    }

    // 1D. SPLIT-PANEL COVER (Default Asymmetric 67% / 33% Sculpted Atelier)
    return (
      <div
        className="relative aspect-[16/9] w-full overflow-hidden select-none grid grid-cols-[67%_33%]"
        style={bgStyle}
      >
        {/* Left Editorial Composition */}
        <div className="relative z-10 flex flex-col justify-between p-[6%] pr-[5%]">
          {/* University Masthead */}
          <div className="flex items-center gap-2.5">
            <BkCubeLogo className={compact ? 'w-5 h-5' : 'w-9 h-9 sm:w-10 sm:h-10'} />
            <div className="leading-tight">
              <div
                className={`font-semibold uppercase tracking-[0.12em] ${
                  compact ? 'text-[5px]' : 'text-[9px] sm:text-[10px]'
                }`}
                style={{ color: theme.textMuted }}
              >
                ĐẠI HỌC QUỐC GIA TP. HỒ CHÍ MINH
              </div>
              <div
                className={`font-bold uppercase tracking-[0.06em] ${
                  compact ? 'text-[6px]' : 'text-[10px] sm:text-xs'
                }`}
                style={{ color: theme.primary }}
              >
                TRƯỜNG ĐẠI HỌC BÁCH KHOA
              </div>
            </div>
          </div>

          {/* Sculpted Display Title */}
          <div className="space-y-2.5 sm:space-y-3.5 my-auto py-2">
            <div className="flex items-center gap-2">
              <span
                className={compact ? 'w-4 h-[1.5px]' : 'w-9 h-[2.5px]'}
                style={{ backgroundColor: theme.accent }}
              />
              <span
                className={`font-semibold uppercase tracking-[0.16em] ${
                  compact ? 'text-[5.5px]' : 'text-[10px] sm:text-xs'
                }`}
                style={{ color: theme.accent }}
              >
                BÁO CÁO BÀI TẬP LỚN
              </span>
            </div>

            <h2
              className={`font-bold leading-[1.15] tracking-tight ${
                compact ? 'text-[10.5px]' : 'text-xl sm:text-[30px]'
              }`}
              style={{
                fontFamily: theme.headingFontCss,
                color: theme.isDark ? theme.text : theme.primary,
              }}
            >
              {slide.title || deck.title}
            </h2>

            <p
              className={`italic ${compact ? 'text-[6.5px]' : 'text-xs sm:text-sm'}`}
              style={{ color: theme.textMuted }}
            >
              Môn học: {slide.subtitle || deck.subjectName}
            </p>
          </div>

          {/* Bottom Colophon */}
          <div
            className={`pt-2.5 border-t flex items-end justify-between gap-2 ${
              compact ? 'text-[5.5px]' : 'text-[10.5px] sm:text-xs'
            }`}
            style={{ borderColor: theme.surfaceBorder }}
          >
            <div className="space-y-0.5 leading-snug">
              <div className="font-semibold" style={{ color: theme.text }}>
                {deck.classGroupLabel}
              </div>
              <div style={{ color: theme.textMuted }}>
                {deck.advisorName.startsWith('GVHD')
                  ? deck.advisorName
                  : `GVHD: ${deck.advisorName}`}
              </div>
            </div>
            <div
              className="font-mono font-medium shrink-0"
              style={{ color: theme.textMuted }}
            >
              {deck.dateLabel}
            </div>
          </div>
        </div>

        {/* Right Sculpted Artistic Panel */}
        <div
          className="relative overflow-hidden flex flex-col justify-between p-[9%]"
          style={{ backgroundColor: theme.primary, color: theme.onPrimary }}
        >
          {/* Accent vertical hairline spine */}
          <div
            className="absolute left-0 top-0 bottom-0"
            style={{
              width: compact ? '2px' : '4px',
              backgroundColor: theme.accent,
            }}
          />

          {/* Artistic Geometric / Architectural SVG Composition */}
          <svg
            viewBox="0 0 240 420"
            className="pointer-events-none absolute inset-0 w-full h-full"
            preserveAspectRatio="xMidYMid slice"
          >
            {theme.decorStyle === 'geometric' ? (
              <>
                <circle
                  cx="195"
                  cy="95"
                  r="82"
                  fill={theme.accent}
                  fillOpacity="0.22"
                />
                <rect
                  x="26"
                  y="250"
                  width="140"
                  height="140"
                  fill="none"
                  stroke={theme.onPrimary}
                  strokeOpacity="0.16"
                  strokeWidth="1.5"
                />
                <line
                  x1="0"
                  y1="210"
                  x2="240"
                  y2="210"
                  stroke={theme.accent}
                  strokeOpacity="0.55"
                  strokeWidth="1.5"
                />
              </>
            ) : theme.decorStyle === 'minimal' ? (
              <>
                <circle
                  cx="120"
                  cy="210"
                  r="92"
                  fill="none"
                  stroke={theme.onPrimary}
                  strokeOpacity="0.14"
                  strokeWidth="1"
                />
                <circle
                  cx="120"
                  cy="210"
                  r="64"
                  fill="none"
                  stroke={theme.accent}
                  strokeOpacity="0.4"
                  strokeWidth="1"
                />
              </>
            ) : (
              <>
                {/* Architectural concentric drafting arcs & fine axes */}
                <circle
                  cx="220"
                  cy="70"
                  r="130"
                  fill="none"
                  stroke={theme.onPrimary}
                  strokeOpacity="0.13"
                  strokeWidth="1.2"
                />
                <circle
                  cx="220"
                  cy="70"
                  r="90"
                  fill="none"
                  stroke={theme.accent}
                  strokeOpacity="0.45"
                  strokeWidth="1.2"
                />
                <circle
                  cx="40"
                  cy="360"
                  r="110"
                  fill="none"
                  stroke={theme.onPrimary}
                  strokeOpacity="0.1"
                  strokeWidth="1"
                />
                <line
                  x1="36"
                  y1="0"
                  x2="36"
                  y2="420"
                  stroke={theme.onPrimary}
                  strokeOpacity="0.09"
                  strokeWidth="1"
                />
                <line
                  x1="0"
                  y1="300"
                  x2="240"
                  y2="300"
                  stroke={theme.onPrimary}
                  strokeOpacity="0.09"
                  strokeWidth="1"
                />
              </>
            )}
          </svg>

          <div className="relative z-10 flex justify-end">
            <span
              className={`font-mono uppercase tracking-[0.2em] opacity-70 ${
                compact ? 'text-[5px]' : 'text-[10px]'
              }`}
            >
              HCMUT · STUDIO
            </span>
          </div>

          <div className="relative z-10 space-y-1">
            <div
              className={`font-mono font-bold leading-none opacity-20 ${
                compact ? 'text-lg' : 'text-5xl sm:text-6xl'
              }`}
            >
              BK
            </div>
            <div
              className={`uppercase tracking-[0.14em] opacity-75 ${
                compact ? 'text-[4.5px]' : 'text-[9.5px]'
              }`}
            >
              {deck.members.length} thành viên
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. DRAMATIC EDITORIAL SECTION DIVIDER
  if (slide.layout === 'section-divider') {
    const watermark = (slide.chapterBadge || '01')
      .replace(/chương\s*/i, '')
      .trim();

    return (
      <div
        className="relative aspect-[16/9] w-full overflow-hidden select-none flex flex-col justify-between p-[6%]"
        style={{
          backgroundColor: theme.primary,
          color: theme.onPrimary,
          fontFamily: theme.bodyFontCss,
        }}
      >
        {/* Subtle inner architectural frame */}
        {theme.decorStyle !== 'minimal' && (
          <div
            className="pointer-events-none absolute inset-[3.5%] border"
            style={{ borderColor: `${theme.onPrimary}1E` }}
          />
        )}

        {/* Gigantic Ghosted Chapter Numeral Watermark */}
        <div
          className={`pointer-events-none absolute right-[6%] top-1/2 -translate-y-1/2 font-bold leading-none select-none ${
            compact ? 'text-5xl' : 'text-[130px] sm:text-[180px]'
          }`}
          style={{
            fontFamily: theme.headingFontCss,
            color: theme.onPrimary,
            opacity: 0.08,
          }}
        >
          {watermark}
        </div>

        {/* Top bar */}
        <div className="relative z-10 flex items-center justify-between">
          <span
            className={`font-mono uppercase tracking-[0.18em] opacity-65 ${
              compact ? 'text-[5px]' : 'text-[10px]'
            }`}
          >
            {deck.subjectName}
          </span>
          <span
            className={`font-mono opacity-65 ${compact ? 'text-[5.5px]' : 'text-xs'}`}
          >
            {String(pageNumber).padStart(2, '0')}
          </span>
        </div>

        {/* Main Chapter Display */}
        <div className="relative z-10 max-w-[78%] space-y-2.5 sm:space-y-3 my-auto">
          <div className="flex items-center gap-2.5">
            <span
              className={compact ? 'w-5 h-[1.5px]' : 'w-11 h-[3px]'}
              style={{ backgroundColor: theme.accent }}
            />
            <span
              className={`font-bold uppercase tracking-[0.18em] ${
                compact ? 'text-[6px]' : 'text-xs sm:text-sm'
              }`}
              style={{ color: theme.accent }}
            >
              {slide.chapterBadge || 'CHƯƠNG'}
            </span>
          </div>

          <h2
            className={`font-bold leading-[1.14] ${
              compact ? 'text-[12px]' : 'text-2xl sm:text-[40px]'
            }`}
            style={{ fontFamily: theme.headingFontCss }}
          >
            {slide.title}
          </h2>

          {slide.subtitle && (
            <p
              className={`opacity-80 max-w-xl leading-relaxed ${
                compact ? 'text-[6.5px]' : 'text-xs sm:text-base'
              }`}
            >
              {slide.subtitle}
            </p>
          )}
        </div>

        <div className="relative z-10 flex items-center justify-between opacity-60">
          <span className={compact ? 'text-[5px]' : 'text-[10.5px]'}>
            {deck.classGroupLabel}
          </span>
        </div>
      </div>
    );
  }

  // 3. GALLERY CLOSING THANK-YOU SLIDE
  if (slide.layout === 'thank-you') {
    return (
      <div
        className="relative aspect-[16/9] w-full overflow-hidden select-none flex flex-col items-center justify-center text-center p-[7%]"
        style={{
          backgroundColor: theme.primary,
          color: theme.onPrimary,
          fontFamily: theme.bodyFontCss,
        }}
      >
        <div
          className="pointer-events-none absolute inset-[4%] border"
          style={{ borderColor: `${theme.onPrimary}22` }}
        />

        <div className="relative z-10 flex flex-col items-center max-w-3xl space-y-3 sm:space-y-4">
          <span
            className={compact ? 'w-6 h-[1.5px]' : 'w-12 h-[3px]'}
            style={{ backgroundColor: theme.accent }}
          />
          <h2
            className={`font-bold leading-tight ${
              compact ? 'text-[11.5px]' : 'text-2xl sm:text-[38px]'
            }`}
            style={{ fontFamily: theme.headingFontCss }}
          >
            {slide.title || 'Cảm ơn Thầy và các bạn đã lắng nghe'}
          </h2>
          <p
            className={`opacity-80 ${
              compact ? 'text-[7px]' : 'text-sm sm:text-lg'
            }`}
          >
            {slide.subtitle || 'Nhóm em xin nhận câu hỏi và góp ý'}
          </p>
        </div>

        <div
          className={`absolute bottom-[7%] left-0 right-0 flex items-center justify-center gap-3 opacity-70 ${
            compact ? 'text-[5.5px]' : 'text-xs'
          }`}
        >
          <span>{deck.classGroupLabel}</span>
          <span>·</span>
          <span>{deck.advisorName}</span>
          <span>·</span>
          <span className="font-mono">{deck.dateLabel}</span>
        </div>
      </div>
    );
  }

  // 4. EDITORIAL SPLIT AGENDA SLIDE
  if (slide.layout === 'agenda') {
    return (
      <div
        className="relative aspect-[16/9] w-full overflow-hidden select-none grid grid-cols-[34%_66%]"
        style={bgStyle}
      >
        {/* Left Anchor Column */}
        <div
          className="relative flex flex-col justify-between p-[9%]"
          style={{ backgroundColor: theme.primary, color: theme.onPrimary }}
        >
          <div className="flex items-center gap-2">
            <BkCubeLogo className={compact ? 'w-4 h-4' : 'w-8 h-8'} />
            <span
              className={`font-mono uppercase tracking-[0.14em] opacity-75 ${
                compact ? 'text-[5px]' : 'text-[10px]'
              }`}
            >
              HCMUT
            </span>
          </div>

          <div className="space-y-2 my-auto">
            <span
              className={`block ${compact ? 'w-5 h-[1.5px]' : 'w-10 h-[3px]'}`}
              style={{ backgroundColor: theme.accent }}
            />
            <h2
              className={`font-bold leading-tight ${
                compact ? 'text-[11px]' : 'text-2xl sm:text-4xl'
              }`}
              style={{ fontFamily: theme.headingFontCss }}
            >
              {slide.title || 'MỤC LỤC'}
            </h2>
            <p
              className={`opacity-75 ${compact ? 'text-[5.5px]' : 'text-xs'}`}
            >
              Cấu trúc nội dung trình bày
            </p>
          </div>

          <div
            className={`opacity-65 ${compact ? 'text-[5px]' : 'text-[10.5px]'}`}
          >
            {deck.classGroupLabel}
          </div>
        </div>

        {/* Right Clean Numbered Editorial List */}
        <div className="flex flex-col justify-between p-[5.5%]">
          <div className="flex-1 flex flex-col justify-center divide-y" style={{ borderColor: theme.surfaceBorder }}>
            {(slide.bullets || []).slice(0, 6).map((item, i) => (
              <div
                key={i}
                className={`flex items-center gap-3 sm:gap-5 ${
                  compact ? 'py-1.5' : 'py-3 sm:py-3.5'
                }`}
                style={{ borderColor: theme.surfaceBorder }}
              >
                <span
                  className={`font-mono font-bold shrink-0 ${
                    compact ? 'text-[8px]' : 'text-base sm:text-xl'
                  }`}
                  style={{ color: theme.accent }}
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span
                  className={`font-semibold leading-snug ${
                    compact ? 'text-[7px]' : 'text-xs sm:text-base'
                  }`}
                  style={{
                    fontFamily: theme.headingFontCss,
                    color: theme.text,
                  }}
                >
                  {item}
                </span>
              </div>
            ))}
          </div>

          <div
            className={`flex justify-end font-mono ${
              compact ? 'text-[5.5px]' : 'text-xs'
            }`}
            style={{ color: theme.textMuted }}
          >
            {String(pageNumber).padStart(2, '0')}
          </div>
        </div>
      </div>
    );
  }

  // STANDARD ARTISTIC CONTENT SLIDE CHROME
  const chapterDisplay = formatChapterDisplay(slide.chapterBadge);

  return (
    <div
      className={`relative aspect-[16/9] w-full overflow-hidden select-none flex flex-col justify-between px-[4.6%] py-[3.5%] ${fontScale}`}
      style={bgStyle}
    >
      {/* Subtle Artistic Accent Edge / Watermark */}
      {theme.decorStyle === 'geometric' && (
        <div
          className="pointer-events-none absolute top-0 left-0 right-0"
          style={{
            height: compact ? '2px' : '4px',
            background: `linear-gradient(90deg, ${theme.primary} 0%, ${theme.primary} 72%, ${theme.accent} 72%, ${theme.accent} 100%)`,
          }}
        />
      )}

      {theme.decorStyle === 'architectural' && (
        <div
          className={`pointer-events-none absolute top-[2.5%] right-[4.2%] font-mono font-bold leading-none ${
            compact ? 'text-xl' : 'text-5xl sm:text-6xl'
          }`}
          style={{
            color: theme.isDark ? theme.text : theme.primary,
            opacity: 0.065,
          }}
        >
          {chapterDisplay}
        </div>
      )}

      {theme.decorStyle === 'organic-waves' && (
        <svg
          viewBox="0 0 800 450"
          className="pointer-events-none absolute inset-0 w-full h-full"
          preserveAspectRatio="xMidYMid slice"
        >
          <path
            d="M 520 -10 C 600 95, 710 65, 815 150"
            fill="none"
            stroke={theme.accent}
            strokeOpacity="0.16"
            strokeWidth="1.5"
          />
          <path
            d="M 565 -10 C 640 80, 735 55, 815 122"
            fill="none"
            stroke={theme.isDark ? theme.text : theme.primary}
            strokeOpacity="0.1"
            strokeWidth="1"
          />
        </svg>
      )}

      {theme.decorStyle === 'grid-tech' && !compact && (
        <>
          <span
            className="pointer-events-none absolute top-2.5 right-3.5 font-mono text-[10px] opacity-35"
            style={{ color: theme.accent }}
          >
            + [{chapterDisplay}]
          </span>
          <span
            className="pointer-events-none absolute bottom-2 left-3 font-mono text-[9px] opacity-25"
            style={{ color: theme.textMuted }}
          >
            +
          </span>
        </>
      )}

      {/* Editorial Top Header */}
      <div
        className="relative z-10 pb-2 sm:pb-2.5 border-b"
        style={{ borderColor: theme.surfaceBorder }}
      >
        <div className="flex items-center gap-2">
          <span
            className="inline-block rounded-full shrink-0"
            style={{
              width: compact ? '4px' : '7px',
              height: compact ? '4px' : '7px',
              backgroundColor: theme.accent,
            }}
          />
          <span
            className={`font-mono font-semibold uppercase tracking-[0.14em] truncate ${
              compact ? 'text-[5.5px]' : 'text-[10px] sm:text-[11px]'
            }`}
            style={{ color: theme.accent }}
          >
            {slide.sectionLabel || `CHƯƠNG ${chapterDisplay}`}
          </span>
        </div>

        <h2
          className={`font-bold leading-tight mt-0.5 truncate ${
            compact ? 'text-[9.5px]' : 'text-base sm:text-[23px]'
          }`}
          style={{
            fontFamily: theme.headingFontCss,
            color: theme.isDark ? theme.text : theme.primary,
          }}
        >
          {slide.title}
        </h2>
      </div>

      {/* Main Content Stage */}
      <div className="relative z-10 flex-1 flex flex-col justify-center py-2.5 sm:py-3.5 min-h-0 overflow-hidden">
        {/* TEAM TABLE */}
        {slide.layout === 'team' && (
          <div
            className="w-[90%] mx-auto overflow-hidden rounded-xl border"
            style={{
              borderColor: theme.surfaceBorder,
              backgroundColor: theme.surface,
            }}
          >
            <table className="w-full border-collapse">
              <thead>
                <tr style={{ backgroundColor: theme.primary, color: theme.onPrimary }}>
                  <th className="py-2 px-2.5 text-center w-12 font-mono text-[0.85em]">#</th>
                  <th className="py-2 px-3 text-left">Họ và tên</th>
                  <th className="py-2 px-2.5 text-center w-28 font-mono">MSSV</th>
                  <th className="py-2 px-3 text-left w-40">Đóng góp</th>
                </tr>
              </thead>
              <tbody>
                {deck.members.slice(0, 10).map((m, i) => (
                  <tr
                    key={i}
                    style={{
                      backgroundColor: i % 2 === 1 ? theme.subtleFill : theme.surface,
                      borderTop: `1px solid ${theme.surfaceBorder}`,
                    }}
                  >
                    <td
                      className="py-1.5 px-2.5 text-center font-mono"
                      style={{ color: theme.textMuted }}
                    >
                      {String(i + 1).padStart(2, '0')}
                    </td>
                    <td className="py-1.5 px-3 font-medium">{m.fullName}</td>
                    <td
                      className="py-1.5 px-2.5 text-center font-mono"
                      style={{ color: theme.textMuted }}
                    >
                      {m.studentId}
                    </td>
                    <td className="py-1.5 px-3">
                      <div className="flex items-center gap-2">
                        <div
                          className="flex-1 h-1.5 rounded-full overflow-hidden"
                          style={{ backgroundColor: theme.surfaceBorder }}
                        >
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(0, Math.min(100, m.contributionPct))}%`,
                              backgroundColor: theme.accent,
                            }}
                          />
                        </div>
                        <span className="font-mono text-[0.85em] shrink-0">
                          {m.contributionPct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TWO CARDS */}
        {slide.layout === 'two-cards' && (
          <div className="grid grid-cols-2 gap-3.5 sm:gap-5 h-full">
            {(slide.cards || []).slice(0, 2).map((card, i) => (
              <div
                key={i}
                className="relative rounded-xl border p-3.5 sm:p-5 flex flex-col gap-2.5 overflow-hidden"
                style={{
                  backgroundColor: theme.surface,
                  borderColor: theme.surfaceBorder,
                }}
              >
                {/* Top sculptural accent strip */}
                <div
                  className="absolute top-0 left-0 right-0"
                  style={{
                    height: compact ? '2px' : '3px',
                    backgroundColor: i === 0 ? theme.primary : theme.accent,
                  }}
                />
                <div
                  className={`font-bold leading-snug ${
                    compact ? 'text-[7.5px]' : 'text-xs sm:text-[15px]'
                  }`}
                  style={{
                    fontFamily: theme.headingFontCss,
                    color: i === 0 ? (theme.isDark ? theme.accent : theme.primary) : theme.accent,
                  }}
                >
                  {card.heading}
                </div>
                {card.formula && (
                  <div
                    className="rounded-lg px-2.5 py-1.5 text-center border"
                    style={{
                      backgroundColor: theme.subtleFill,
                      borderColor: theme.surfaceBorder,
                      color: theme.text,
                    }}
                  >
                    <FormulaBlock latex={card.formula} />
                  </div>
                )}
                <ul className="space-y-1.5 leading-snug">
                  {(card.bullets || []).map((b, bi) => (
                    <li key={bi} className="flex items-start gap-2">
                      <span
                        className="mt-[0.45em] rounded-full shrink-0"
                        style={{
                          width: compact ? '3px' : '5px',
                          height: compact ? '3px' : '5px',
                          backgroundColor: theme.accent,
                        }}
                      />
                      <span className="flex-1">
                        <MathText text={b} />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        {/* THREE CARDS */}
        {slide.layout === 'three-cards' && (
          <div className="flex flex-col gap-3 justify-center h-full">
            <div className="grid grid-cols-3 gap-3 sm:gap-4 flex-1 max-h-[70%]">
              {(slide.cards || []).slice(0, 3).map((card, i) => {
                const isHighlight = card.highlight ?? i === 1;
                return (
                  <div
                    key={i}
                    className="relative rounded-xl border p-3 sm:p-4 flex flex-col gap-2 overflow-hidden"
                    style={
                      isHighlight
                        ? {
                            backgroundColor: theme.primary,
                            borderColor: theme.primary,
                            color: theme.onPrimary,
                          }
                        : {
                            backgroundColor: theme.surface,
                            borderColor: theme.surfaceBorder,
                            color: theme.text,
                          }
                    }
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`font-mono font-bold ${
                          compact ? 'text-[6.5px]' : 'text-[11px]'
                        }`}
                        style={{ color: theme.accent }}
                      >
                        {String(i + 1).padStart(2, '0')}
                      </span>
                    </div>
                    <div
                      className={`font-bold leading-snug ${
                        compact ? 'text-[7.5px]' : 'text-xs sm:text-[14.5px]'
                      }`}
                      style={{
                        fontFamily: theme.headingFontCss,
                        color: isHighlight ? theme.onPrimary : theme.isDark ? theme.text : theme.primary,
                      }}
                    >
                      {card.heading}
                    </div>
                    <div
                      className="space-y-1 leading-snug"
                      style={{ opacity: isHighlight ? 0.9 : 0.88 }}
                    >
                      {(card.bullets || []).map((b, bi) => (
                        <p key={bi}>
                          <MathText text={b} />
                        </p>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {slide.callout && (
              <div
                className="rounded-xl px-4 py-2.5 sm:py-3 flex items-center gap-3 border"
                style={{
                  backgroundColor: theme.subtleFill,
                  borderColor: theme.surfaceBorder,
                  borderLeftWidth: compact ? '3px' : '4px',
                  borderLeftColor: theme.accent,
                }}
              >
                <div className="font-semibold flex-1 text-center">
                  <MathText text={slide.callout} />
                </div>
              </div>
            )}
          </div>
        )}

        {/* TABLE SLIDE */}
        {slide.layout === 'table' && (
          <div className="flex flex-col gap-3 justify-center h-full">
            <div
              className="overflow-hidden rounded-xl border"
              style={{
                borderColor: theme.surfaceBorder,
                backgroundColor: theme.surface,
              }}
            >
              <table className="w-full border-collapse">
                <thead>
                  <tr style={{ backgroundColor: theme.primary, color: theme.onPrimary }}>
                    {(slide.tableHeaders || []).map((h, hi) => (
                      <th key={hi} className="py-2 px-3 text-center font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(slide.tableRows || []).map((row, ri) => (
                    <tr
                      key={ri}
                      style={{
                        backgroundColor: ri % 2 === 1 ? theme.subtleFill : theme.surface,
                        borderTop: `1px solid ${theme.surfaceBorder}`,
                      }}
                    >
                      {row.map((cell, ci) => (
                        <td
                          key={ci}
                          className={`py-1.5 px-3 ${
                            ci === 0 ? 'font-semibold text-left' : 'text-center'
                          }`}
                        >
                          <MathText text={cell} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {slide.callout && (
              <div
                className="rounded-xl px-4 py-2 sm:py-2.5 text-center font-semibold border"
                style={{
                  backgroundColor: theme.subtleFill,
                  borderColor: theme.surfaceBorder,
                  borderLeftWidth: compact ? '3px' : '4px',
                  borderLeftColor: theme.accent,
                }}
              >
                <MathText text={slide.callout} />
              </div>
            )}
          </div>
        )}

        {/* STEPS FLOW (Connected Timeline Architecture) */}
        {slide.layout === 'steps-flow' && (
          <div className="flex flex-col gap-3 justify-center h-full">
            {slide.formula && (
              <div
                className="rounded-xl border px-4 py-2 text-center"
                style={{
                  backgroundColor: theme.surface,
                  borderColor: theme.surfaceBorder,
                }}
              >
                <FormulaBlock latex={slide.formula} />
              </div>
            )}

            <div className="relative grid gap-2 sm:gap-2.5 flex-1 max-h-[62%]" style={{ gridTemplateColumns: `repeat(${Math.max(1, (slide.cards || []).slice(0, 5).length)}, minmax(0, 1fr))` }}>
              {(slide.cards || []).slice(0, 5).map((st, si) => {
                const isHighlight = Boolean(st.highlight);
                return (
                  <div
                    key={si}
                    className="rounded-xl border p-2.5 sm:p-3 flex flex-col items-center justify-center text-center gap-1.5"
                    style={
                      isHighlight
                        ? {
                            backgroundColor: theme.primary,
                            borderColor: theme.primary,
                            color: theme.onPrimary,
                          }
                        : {
                            backgroundColor: theme.surface,
                            borderColor: theme.surfaceBorder,
                            color: theme.text,
                          }
                    }
                  >
                    <span
                      className={`rounded-full font-mono font-bold flex items-center justify-center shrink-0 ${
                        compact ? 'w-3.5 h-3.5 text-[5.5px]' : 'w-6 h-6 text-[10.5px]'
                      }`}
                      style={{
                        backgroundColor: theme.accent,
                        color: theme.onAccent,
                      }}
                    >
                      {si + 1}
                    </span>
                    <div
                      className="font-bold uppercase tracking-wide"
                      style={{
                        fontSize: compact ? '6px' : '11px',
                        color: isHighlight ? theme.accent : theme.isDark ? theme.accent : theme.primary,
                      }}
                    >
                      {st.heading}
                    </div>
                    <div className="leading-snug opacity-90">
                      {(st.bullets || []).join(' ')}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* CODE SPLIT (Sleek Studio Terminal Cards) */}
        {slide.layout === 'code-split' && (
          <div className="grid grid-cols-2 gap-3.5 sm:gap-5 h-full">
            {(slide.cards || []).slice(0, 2).map((card, i) => (
              <div
                key={i}
                className="rounded-xl overflow-hidden flex flex-col border"
                style={{
                  backgroundColor: theme.codeBg,
                  borderColor: 'rgba(255,255,255,0.1)',
                  color: theme.codeText,
                }}
              >
                <div
                  className="px-3 py-1.5 flex items-center justify-between border-b"
                  style={{ borderColor: 'rgba(255,255,255,0.08)' }}
                >
                  <div className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-rose-400/80" />
                    <span className="w-2 h-2 rounded-full bg-amber-400/80" />
                    <span className="w-2 h-2 rounded-full bg-emerald-400/80" />
                  </div>
                  <span
                    className={`font-mono font-semibold truncate ${
                      compact ? 'text-[6px]' : 'text-[11px]'
                    }`}
                    style={{ color: theme.codeHeader }}
                  >
                    {card.heading}
                  </span>
                </div>
                <pre
                  className={`p-3 sm:p-4 font-mono whitespace-pre-wrap leading-relaxed overflow-hidden flex-1 ${
                    compact ? 'text-[5.5px]' : 'text-[10.5px] sm:text-xs'
                  }`}
                >
                  {(card.bullets || []).join('\n')}
                </pre>
              </div>
            ))}
          </div>
        )}

        {/* FORMULA + BULLETS (Framed Sculptural Equation Stage) */}
        {slide.layout === 'formula-bullets' && (
          <div className="flex flex-col gap-3 justify-center h-full">
            <div
              className="relative rounded-xl border px-5 py-3.5 text-center"
              style={{
                backgroundColor: theme.surface,
                borderColor: theme.surfaceBorder,
              }}
            >
              {/* Delicate architectural corner brackets */}
              <span
                className="pointer-events-none absolute top-1.5 left-1.5 w-2.5 h-2.5 border-t-2 border-l-2"
                style={{ borderColor: theme.accent }}
              />
              <span
                className="pointer-events-none absolute bottom-1.5 right-1.5 w-2.5 h-2.5 border-b-2 border-r-2"
                style={{ borderColor: theme.accent }}
              />
              {slide.formula ? (
                <FormulaBlock latex={slide.formula} />
              ) : (
                <div className="italic" style={{ color: theme.textMuted }}>
                  {slide.subtitle}
                </div>
              )}
            </div>

            <div
              className="rounded-xl border p-3.5 sm:p-5 flex-1"
              style={{
                backgroundColor: theme.surface,
                borderColor: theme.surfaceBorder,
              }}
            >
              <ul className="space-y-2 leading-snug">
                {(slide.bullets || []).map((b, bi) => (
                  <li key={bi} className="flex items-start gap-2.5">
                    <span
                      className="mt-[0.45em] rounded-full shrink-0"
                      style={{
                        width: compact ? '3.5px' : '6px',
                        height: compact ? '3.5px' : '6px',
                        backgroundColor: theme.accent,
                      }}
                    />
                    <span className="flex-1">
                      <MathText text={b} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Quiet Editorial Folio Footer */}
      <div
        className="relative z-10 flex items-center justify-between pt-1.5 border-t"
        style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}
      >
        <div className="flex items-center gap-2 truncate">
          <BkCubeLogo className={compact ? 'w-3 h-3' : 'w-4 h-4'} />
          <span className={compact ? 'text-[5.5px]' : 'text-[10.5px]'}>
            {deck.classGroupLabel} · {deck.subjectName}
          </span>
        </div>
        <span className={`font-mono ${compact ? 'text-[6px]' : 'text-[11px]'}`}>
          {String(pageNumber).padStart(2, '0')}
        </span>
      </div>
    </div>
  );
};
