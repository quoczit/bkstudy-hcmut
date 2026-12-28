import PptxGenJS from 'pptxgenjs';
import type { SlideDeck, SlideItem } from '../types';
import { resolveSlideTheme, type ResolvedSlideTheme } from './slideThemes';

function hex(c: string): string {
  return c.replace('#', '').toUpperCase();
}

function cleanFormulaForPptx(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/^\$\$?|\$\$?$/g, '')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
    .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
    .replace(/\\sum_\{([^}]+)\}\^\{([^}]+)\}/g, 'Σ[$1→$2]')
    .replace(/\\cdot/g, '·')
    .replace(/\\times/g, '×')
    .replace(/\\approx/g, '≈')
    .replace(/\\neq/g, '≠')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\in/g, '∈')
    .replace(/\\mathbb\{R\}/g, 'ℝ')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\theta/g, 'θ')
    .replace(/\\dots/g, '...')
    .replace(/[{}]/g, '')
    .trim();
}

function addEditorialChrome(
  pptx: PptxGenJS,
  s: PptxGenJS.Slide,
  deck: SlideDeck,
  slide: SlideItem,
  pageNumber: number,
  t: ResolvedSlideTheme
) {
  const BG = hex(t.bg);
  const PRIMARY = hex(t.primary);
  const ACCENT = hex(t.accent);
  const BORDER = hex(t.surfaceBorder);
  const TEXT = hex(t.text);
  const MUTED = hex(t.textMuted);
  const HEAD_FONT = t.pptxHeadingFont;
  const BODY_FONT = t.pptxBodyFont;

  s.background = { color: BG };

  // Geometric top dual-tone bar
  if (t.decorStyle === 'geometric') {
    s.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 9.6,
      h: 0.08,
      fill: { color: PRIMARY },
    });
    s.addShape(pptx.ShapeType.rect, {
      x: 9.6,
      y: 0,
      w: 3.733,
      h: 0.08,
      fill: { color: ACCENT },
    });
  }

  // Accent dot + eyebrow section label
  const chapterNum = (slide.chapterBadge || '01').padStart(2, '0');
  s.addShape(pptx.ShapeType.ellipse, {
    x: 0.62,
    y: 0.37,
    w: 0.12,
    h: 0.12,
    fill: { color: ACCENT },
  });
  s.addText((slide.sectionLabel || `CHƯƠNG ${chapterNum}`).toUpperCase(), {
    x: 0.84,
    y: 0.28,
    w: 9.2,
    h: 0.3,
    fontFace: BODY_FONT,
    fontSize: 10.5,
    bold: true,
    color: ACCENT,
    valign: 'middle',
  });

  // Main editorial slide title
  s.addText(slide.title, {
    x: 0.62,
    y: 0.58,
    w: 11.4,
    h: 0.62,
    fontFace: HEAD_FONT,
    fontSize: 24,
    bold: true,
    color: t.isDark ? TEXT : PRIMARY,
    valign: 'middle',
  });

  // Fine header divider hairline
  s.addShape(pptx.ShapeType.rect, {
    x: 0.62,
    y: 1.28,
    w: 12.1,
    h: 0.015,
    fill: { color: BORDER },
  });

  // Fine footer divider + folio
  s.addShape(pptx.ShapeType.rect, {
    x: 0.62,
    y: 6.92,
    w: 12.1,
    h: 0.015,
    fill: { color: BORDER },
  });
  s.addText(`${deck.classGroupLabel} · ${deck.subjectName}`, {
    x: 0.62,
    y: 7.0,
    w: 9.5,
    h: 0.32,
    fontFace: BODY_FONT,
    fontSize: 10,
    color: MUTED,
  });
  s.addText(String(pageNumber).padStart(2, '0'), {
    x: 11.7,
    y: 7.0,
    w: 1.02,
    h: 0.32,
    fontFace: 'Consolas',
    fontSize: 10.5,
    color: MUTED,
    align: 'right',
  });
}

/**
 * Export SlideDeck to a genuine 16:9 PowerPoint (.pptx) matching the active
 * BKStudy artistic theme, custom Primary/Accent colors, and font pairing.
 */
export async function exportSlideDeckToPptx(deck: SlideDeck): Promise<void> {
  const t = resolveSlideTheme(deck.theme);
  const BG = hex(t.bg);
  const SURFACE = hex(t.surface);
  const BORDER = hex(t.surfaceBorder);
  const SUBTLE = hex(t.subtleFill);
  const PRIMARY = hex(t.primary);
  const ON_PRIMARY = hex(t.onPrimary);
  const ACCENT = hex(t.accent);
  const ON_ACCENT = hex(t.onAccent);
  const TEXT = hex(t.text);
  const MUTED = hex(t.textMuted);
  const CODE_BG = hex(t.codeBg);
  const CODE_HDR = hex(t.codeHeader);
  const CODE_TXT = hex(t.codeText);
  const HEAD_FONT = t.pptxHeadingFont;
  const BODY_FONT = t.pptxBodyFont;

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in
  pptx.author = 'BKStudy HCMUT Studio';
  pptx.title = deck.title || 'Slide thuyết trình HCMUT';

  deck.slides.forEach((slide, idx) => {
    const pageNum = idx + 1;
    const s = pptx.addSlide();

    if (slide.speakerNotes) {
      s.addNotes(slide.speakerNotes);
    }

    // 1. COVER SLIDE — 4 MASTERED ARTISTIC COMPOSITIONS
    if (slide.layout === 'cover') {
      const advisorText = deck.advisorName.startsWith('GVHD')
        ? deck.advisorName
        : `GVHD: ${deck.advisorName}`;

      // 1A. EDITORIAL POSTER COVER
      if (t.coverStyle === 'editorial-poster') {
        const posterBg = t.isDark ? BG : PRIMARY;
        const posterFg = t.isDark ? TEXT : ON_PRIMARY;
        s.background = { color: posterBg };
        s.addShape(pptx.ShapeType.rect, {
          x: 0.45,
          y: 0.3,
          w: 12.433,
          h: 6.9,
          line: { color: t.isDark ? ACCENT : ON_PRIMARY, pt: 0.75, transparency: 72 },
        });
        s.addShape(pptx.ShapeType.ellipse, {
          x: 9.6,
          y: -0.9,
          w: 4.5,
          h: 4.5,
          fill: { color: ACCENT, transparency: 85 },
          line: { color: ACCENT, pt: 1.2, transparency: 65 },
        });
        s.addText('ĐẠI HỌC QUỐC GIA TP. HỒ CHÍ MINH\nTRƯỜNG ĐẠI HỌC BÁCH KHOA', {
          x: 0.8,
          y: 0.55,
          w: 7.5,
          h: 0.7,
          fontFace: BODY_FONT,
          fontSize: 11,
          bold: true,
          color: posterFg,
        });
        s.addText(deck.dateLabel, {
          x: 10.2,
          y: 0.62,
          w: 2.3,
          h: 0.35,
          fontFace: 'Consolas',
          fontSize: 10,
          color: ACCENT,
          align: 'right',
        });
        s.addShape(pptx.ShapeType.rect, {
          x: 0.8,
          y: 2.2,
          w: 0.95,
          h: 0.06,
          fill: { color: ACCENT },
        });
        s.addText('BÁO CÁO BÀI TẬP LỚN', {
          x: 1.9,
          y: 2.04,
          w: 6.5,
          h: 0.35,
          fontFace: BODY_FONT,
          fontSize: 12,
          bold: true,
          color: ACCENT,
        });
        s.addText(slide.title || deck.title, {
          x: 0.8,
          y: 2.55,
          w: 10.8,
          h: 1.9,
          fontFace: HEAD_FONT,
          fontSize: 36,
          bold: true,
          color: posterFg,
        });
        s.addText(`Môn học: ${slide.subtitle || deck.subjectName}`, {
          x: 0.8,
          y: 4.55,
          w: 10.2,
          h: 0.48,
          fontFace: BODY_FONT,
          fontSize: 16,
          italic: true,
          color: posterFg,
          transparency: 20,
        });
        s.addShape(pptx.ShapeType.rect, {
          x: 0.8,
          y: 6.18,
          w: 11.7,
          h: 0.015,
          fill: { color: posterFg, transparency: 78 },
        });
        s.addText(deck.classGroupLabel, {
          x: 0.8,
          y: 6.32,
          w: 5.5,
          h: 0.4,
          fontFace: BODY_FONT,
          fontSize: 13,
          bold: true,
          color: posterFg,
        });
        s.addText(advisorText, {
          x: 6.8,
          y: 6.32,
          w: 5.7,
          h: 0.4,
          fontFace: BODY_FONT,
          fontSize: 13,
          color: posterFg,
          transparency: 18,
          align: 'right',
        });
        return;
      }

      // 1B. FRAMED GALLERY COVER (Museum Double-Inset Frame)
      if (t.coverStyle === 'framed-gallery') {
        s.background = { color: BG };
        s.addShape(pptx.ShapeType.rect, {
          x: 0.55,
          y: 0.38,
          w: 12.233,
          h: 6.74,
          line: { color: PRIMARY, pt: 1.5 },
        });
        s.addShape(pptx.ShapeType.rect, {
          x: 0.72,
          y: 0.54,
          w: 11.893,
          h: 6.42,
          line: { color: ACCENT, pt: 0.75, transparency: 30 },
        });
        s.addText('ĐẠI HỌC QUỐC GIA TP. HỒ CHÍ MINH\nTRƯỜNG ĐẠI HỌC BÁCH KHOA', {
          x: 1.5,
          y: 0.8,
          w: 10.33,
          h: 0.75,
          fontFace: BODY_FONT,
          fontSize: 11.5,
          bold: true,
          color: t.isDark ? TEXT : PRIMARY,
          align: 'center',
        });
        s.addText('—  BÁO CÁO BÀI TẬP LỚN  —', {
          x: 1.5,
          y: 2.05,
          w: 10.33,
          h: 0.4,
          fontFace: BODY_FONT,
          fontSize: 12,
          bold: true,
          color: ACCENT,
          align: 'center',
        });
        s.addText(slide.title || deck.title, {
          x: 1.25,
          y: 2.55,
          w: 10.83,
          h: 1.85,
          fontFace: HEAD_FONT,
          fontSize: 33,
          bold: true,
          color: t.isDark ? TEXT : PRIMARY,
          align: 'center',
          valign: 'middle',
        });
        s.addText(`Môn học: ${slide.subtitle || deck.subjectName}`, {
          x: 1.5,
          y: 4.5,
          w: 10.33,
          h: 0.45,
          fontFace: BODY_FONT,
          fontSize: 15,
          italic: true,
          color: MUTED,
          align: 'center',
        });
        s.addShape(pptx.ShapeType.rect, {
          x: 1.2,
          y: 5.95,
          w: 10.93,
          h: 0.015,
          fill: { color: BORDER },
        });
        s.addText(deck.classGroupLabel, {
          x: 1.2,
          y: 6.12,
          w: 3.6,
          h: 0.4,
          fontFace: BODY_FONT,
          fontSize: 11.5,
          bold: true,
          color: TEXT,
        });
        s.addText(advisorText, {
          x: 4.8,
          y: 6.12,
          w: 3.8,
          h: 0.4,
          fontFace: BODY_FONT,
          fontSize: 11.5,
          color: MUTED,
          align: 'center',
        });
        s.addText(deck.dateLabel, {
          x: 8.6,
          y: 6.12,
          w: 3.5,
          h: 0.4,
          fontFace: 'Consolas',
          fontSize: 11,
          color: MUTED,
          align: 'right',
        });
        return;
      }

      // 1C. DIAGONAL MODERN COVER (Swiss / Bauhaus Poster)
      if (t.coverStyle === 'diagonal-modern') {
        s.background = { color: BG };
        s.addShape(pptx.ShapeType.trapezoid, {
          x: 8.5,
          y: 0,
          w: 4.833,
          h: 7.5,
          fill: { color: PRIMARY },
        });
        s.addShape(pptx.ShapeType.ellipse, {
          x: 10.2,
          y: 1.0,
          w: 2.1,
          h: 2.1,
          fill: { color: ACCENT, transparency: 12 },
        });
        s.addText('ĐẠI HỌC QUỐC GIA TP. HỒ CHÍ MINH\nTRƯỜNG ĐẠI HỌC BÁCH KHOA', {
          x: 0.72,
          y: 0.55,
          w: 7.4,
          h: 0.72,
          fontFace: BODY_FONT,
          fontSize: 11,
          bold: true,
          color: t.isDark ? TEXT : PRIMARY,
        });
        s.addShape(pptx.ShapeType.roundRect, {
          x: 0.72,
          y: 2.05,
          w: 2.55,
          h: 0.36,
          fill: { color: ACCENT },
          rectRadius: 0.08,
        });
        s.addText('BÁO CÁO BÀI TẬP LỚN', {
          x: 0.72,
          y: 2.05,
          w: 2.55,
          h: 0.36,
          fontFace: 'Consolas',
          fontSize: 10.5,
          bold: true,
          color: ON_ACCENT,
          align: 'center',
          valign: 'middle',
        });
        s.addText(slide.title || deck.title, {
          x: 0.72,
          y: 2.6,
          w: 7.4,
          h: 2.0,
          fontFace: HEAD_FONT,
          fontSize: 32,
          bold: true,
          color: t.isDark ? TEXT : PRIMARY,
        });
        s.addText(slide.subtitle || deck.subjectName, {
          x: 0.72,
          y: 4.65,
          w: 7.3,
          h: 0.45,
          fontFace: BODY_FONT,
          fontSize: 14.5,
          color: MUTED,
        });
        s.addText(`${deck.classGroupLabel}   ·   ${advisorText}   ·   ${deck.dateLabel}`, {
          x: 0.72,
          y: 6.45,
          w: 7.6,
          h: 0.4,
          fontFace: BODY_FONT,
          fontSize: 11,
          bold: true,
          color: MUTED,
        });
        return;
      }

      // 1D. SPLIT-PANEL COVER (Asymmetric 67% / 33% Sculpted Atelier)
      s.background = { color: BG };

      // Right sculpted primary column (33%)
      s.addShape(pptx.ShapeType.rect, {
        x: 8.95,
        y: 0,
        w: 4.383,
        h: 7.5,
        fill: { color: PRIMARY },
      });
      // Vertical accent spine
      s.addShape(pptx.ShapeType.rect, {
        x: 8.95,
        y: 0,
        w: 0.08,
        h: 7.5,
        fill: { color: ACCENT },
      });
      // Artistic rings on right panel
      s.addShape(pptx.ShapeType.ellipse, {
        x: 10.6,
        y: -0.9,
        w: 3.4,
        h: 3.4,
        line: { color: ACCENT, pt: 1.5, transparency: 45 },
      });
      s.addShape(pptx.ShapeType.ellipse, {
        x: 9.8,
        y: 4.7,
        w: 3.1,
        h: 3.1,
        line: { color: ON_PRIMARY, pt: 1, transparency: 78 },
      });
      s.addText('HCMUT · STUDIO', {
        x: 9.3,
        y: 0.45,
        w: 3.6,
        h: 0.35,
        fontFace: 'Consolas',
        fontSize: 10,
        color: ON_PRIMARY,
        transparency: 30,
        align: 'right',
      });
      s.addText('BK', {
        x: 9.35,
        y: 5.55,
        w: 3.4,
        h: 1.0,
        fontFace: HEAD_FONT,
        fontSize: 54,
        bold: true,
        color: ON_PRIMARY,
        transparency: 78,
      });
      s.addText(`${deck.members.length} THÀNH VIÊN`, {
        x: 9.35,
        y: 6.55,
        w: 3.4,
        h: 0.35,
        fontFace: BODY_FONT,
        fontSize: 10,
        color: ON_PRIMARY,
        transparency: 28,
      });

      // Left university masthead
      s.addText(
        'ĐẠI HỌC QUỐC GIA TP. HỒ CHÍ MINH\nTRƯỜNG ĐẠI HỌC BÁCH KHOA',
        {
          x: 0.72,
          y: 0.55,
          w: 7.5,
          h: 0.75,
          fontFace: BODY_FONT,
          fontSize: 11.5,
          bold: true,
          color: t.isDark ? TEXT : PRIMARY,
        }
      );

      // Accent rule + label
      s.addShape(pptx.ShapeType.rect, {
        x: 0.72,
        y: 2.15,
        w: 0.85,
        h: 0.05,
        fill: { color: ACCENT },
      });
      s.addText('BÁO CÁO BÀI TẬP LỚN', {
        x: 1.72,
        y: 2.0,
        w: 6.5,
        h: 0.35,
        fontFace: BODY_FONT,
        fontSize: 12,
        bold: true,
        color: ACCENT,
      });

      // Oversized editorial cover title
      s.addText(slide.title || deck.title, {
        x: 0.72,
        y: 2.5,
        w: 7.75,
        h: 2.0,
        fontFace: HEAD_FONT,
        fontSize: 32,
        bold: true,
        color: t.isDark ? TEXT : PRIMARY,
        valign: 'top',
      });

      s.addText(`Môn học: ${slide.subtitle || deck.subjectName}`, {
        x: 0.72,
        y: 4.55,
        w: 7.6,
        h: 0.45,
        fontFace: BODY_FONT,
        fontSize: 15,
        italic: true,
        color: MUTED,
      });

      // Bottom colophon bar
      s.addShape(pptx.ShapeType.rect, {
        x: 0.72,
        y: 6.1,
        w: 7.65,
        h: 0.015,
        fill: { color: BORDER },
      });
      s.addText(
        `${deck.classGroupLabel}\n${
          deck.advisorName.startsWith('GVHD')
            ? deck.advisorName
            : `GVHD: ${deck.advisorName}`
        }`,
        {
          x: 0.72,
          y: 6.26,
          w: 5.5,
          h: 0.78,
          fontFace: BODY_FONT,
          fontSize: 12.5,
          bold: true,
          color: TEXT,
        }
      );
      s.addText(deck.dateLabel, {
        x: 6.2,
        y: 6.45,
        w: 2.2,
        h: 0.4,
        fontFace: 'Consolas',
        fontSize: 11,
        color: MUTED,
        align: 'right',
      });
      return;
    }

    // 2. DRAMATIC EDITORIAL SECTION DIVIDER
    if (slide.layout === 'section-divider') {
      s.background = { color: PRIMARY };
      if (t.decorStyle !== 'minimal') {
        s.addShape(pptx.ShapeType.rect, {
          x: 0.45,
          y: 0.35,
          w: 12.433,
          h: 6.8,
          line: { color: ON_PRIMARY, pt: 0.75, transparency: 82 },
        });
      }
      const watermark = (slide.chapterBadge || '01')
        .replace(/chương\s*/i, '')
        .trim();
      s.addText(watermark, {
        x: 8.4,
        y: 1.5,
        w: 4.3,
        h: 4.2,
        fontFace: HEAD_FONT,
        fontSize: 140,
        bold: true,
        color: ON_PRIMARY,
        transparency: 90,
        align: 'right',
        valign: 'middle',
      });
      s.addShape(pptx.ShapeType.rect, {
        x: 0.95,
        y: 2.55,
        w: 0.95,
        h: 0.06,
        fill: { color: ACCENT },
      });
      s.addText((slide.chapterBadge || 'CHƯƠNG').toUpperCase(), {
        x: 2.08,
        y: 2.4,
        w: 8.5,
        h: 0.36,
        fontFace: BODY_FONT,
        fontSize: 14,
        bold: true,
        color: ACCENT,
      });
      s.addText(slide.title, {
        x: 0.95,
        y: 2.95,
        w: 9.8,
        h: 1.35,
        fontFace: HEAD_FONT,
        fontSize: 36,
        bold: true,
        color: ON_PRIMARY,
      });
      if (slide.subtitle) {
        s.addText(slide.subtitle, {
          x: 0.95,
          y: 4.5,
          w: 9.4,
          h: 0.75,
          fontFace: BODY_FONT,
          fontSize: 16,
          color: ON_PRIMARY,
          transparency: 20,
        });
      }
      s.addText(String(pageNum).padStart(2, '0'), {
        x: 11.7,
        y: 0.55,
        w: 0.95,
        h: 0.35,
        fontFace: 'Consolas',
        fontSize: 11,
        color: ON_PRIMARY,
        transparency: 35,
        align: 'right',
      });
      return;
    }

    // 3. GALLERY CLOSING THANK-YOU SLIDE
    if (slide.layout === 'thank-you') {
      s.background = { color: PRIMARY };
      s.addShape(pptx.ShapeType.rect, {
        x: 0.5,
        y: 0.4,
        w: 12.333,
        h: 6.7,
        line: { color: ON_PRIMARY, pt: 0.75, transparency: 80 },
      });
      s.addShape(pptx.ShapeType.rect, {
        x: 6.15,
        y: 2.2,
        w: 1.03,
        h: 0.06,
        fill: { color: ACCENT },
      });
      s.addText(slide.title || 'Cảm ơn Thầy và các bạn đã lắng nghe', {
        x: 0.9,
        y: 2.45,
        w: 11.53,
        h: 1.15,
        fontFace: HEAD_FONT,
        fontSize: 36,
        bold: true,
        color: ON_PRIMARY,
        align: 'center',
      });
      s.addText(slide.subtitle || 'Nhóm em xin nhận câu hỏi và góp ý', {
        x: 1.2,
        y: 3.72,
        w: 10.93,
        h: 0.65,
        fontFace: BODY_FONT,
        fontSize: 18,
        color: ON_PRIMARY,
        transparency: 18,
        align: 'center',
      });
      s.addText(`${deck.classGroupLabel} · ${deck.advisorName} · ${deck.dateLabel}`, {
        x: 1.0,
        y: 6.25,
        w: 11.33,
        h: 0.4,
        fontFace: BODY_FONT,
        fontSize: 12.5,
        color: ON_PRIMARY,
        transparency: 30,
        align: 'center',
      });
      return;
    }

    // 4. EDITORIAL SPLIT AGENDA SLIDE
    if (slide.layout === 'agenda') {
      s.background = { color: BG };
      s.addShape(pptx.ShapeType.rect, {
        x: 0,
        y: 0,
        w: 4.5,
        h: 7.5,
        fill: { color: PRIMARY },
      });
      s.addShape(pptx.ShapeType.rect, {
        x: 0.65,
        y: 2.85,
        w: 0.85,
        h: 0.06,
        fill: { color: ACCENT },
      });
      s.addText(slide.title || 'MỤC LỤC', {
        x: 0.65,
        y: 3.05,
        w: 3.3,
        h: 0.95,
        fontFace: HEAD_FONT,
        fontSize: 32,
        bold: true,
        color: ON_PRIMARY,
      });
      s.addText('Cấu trúc nội dung trình bày', {
        x: 0.65,
        y: 4.05,
        w: 3.3,
        h: 0.45,
        fontFace: BODY_FONT,
        fontSize: 13,
        color: ON_PRIMARY,
        transparency: 28,
      });

      const items = (slide.bullets || []).slice(0, 6);
      const startY = 1.45;
      const stepY = Math.min(1.05, 4.8 / Math.max(1, items.length));
      items.forEach((item, i) => {
        const y = startY + i * stepY;
        s.addText(String(i + 1).padStart(2, '0'), {
          x: 5.15,
          y,
          w: 0.7,
          h: 0.6,
          fontFace: 'Consolas',
          fontSize: 18,
          bold: true,
          color: ACCENT,
          valign: 'middle',
        });
        s.addText(item, {
          x: 5.95,
          y,
          w: 6.75,
          h: 0.6,
          fontFace: HEAD_FONT,
          fontSize: 17,
          bold: true,
          color: TEXT,
          valign: 'middle',
        });
        if (i < items.length - 1) {
          s.addShape(pptx.ShapeType.rect, {
            x: 5.15,
            y: y + stepY - 0.14,
            w: 7.55,
            h: 0.015,
            fill: { color: BORDER },
          });
        }
      });

      s.addText(String(pageNum).padStart(2, '0'), {
        x: 11.7,
        y: 7.0,
        w: 1.0,
        h: 0.32,
        fontFace: 'Consolas',
        fontSize: 10.5,
        color: MUTED,
        align: 'right',
      });
      return;
    }

    // STANDARD CONTENT SLIDES WITH EDITORIAL CHROME
    addEditorialChrome(pptx, s, deck, slide, pageNum, t);

    // 5. TEAM SLIDE
    if (slide.layout === 'team') {
      const rows: PptxGenJS.TableRow[] = [
        [
          { text: '#', options: { bold: true, color: ON_PRIMARY, fill: { color: PRIMARY }, align: 'center' as PptxGenJS.HAlign } },
          { text: 'Họ và tên', options: { bold: true, color: ON_PRIMARY, fill: { color: PRIMARY }, align: 'left' as PptxGenJS.HAlign } },
          { text: 'MSSV', options: { bold: true, color: ON_PRIMARY, fill: { color: PRIMARY }, align: 'center' as PptxGenJS.HAlign } },
          { text: 'Phần trăm đóng góp', options: { bold: true, color: ON_PRIMARY, fill: { color: PRIMARY }, align: 'center' as PptxGenJS.HAlign } },
        ],
        ...deck.members.slice(0, 12).map((m, i): PptxGenJS.TableRow => {
          const fill = i % 2 === 1 ? SUBTLE : SURFACE;
          return [
            { text: String(i + 1).padStart(2, '0'), options: { align: 'center' as PptxGenJS.HAlign, fill: { color: fill }, color: MUTED } },
            { text: m.fullName, options: { fill: { color: fill }, color: TEXT, bold: true } },
            { text: m.studentId, options: { align: 'center' as PptxGenJS.HAlign, fill: { color: fill }, color: MUTED } },
            { text: `${m.contributionPct}%`, options: { align: 'center' as PptxGenJS.HAlign, fill: { color: fill }, color: ACCENT, bold: true } },
          ];
        }),
      ];
      s.addTable(rows, {
        x: 1.15,
        y: 1.65,
        w: 11.0,
        colW: [0.9, 5.0, 2.3, 2.8],
        fontFace: BODY_FONT,
        fontSize: 13,
        color: TEXT,
        border: { pt: 0.75, color: BORDER },
        valign: 'middle',
      });
      return;
    }

    // 6. TWO-CARDS SLIDE
    if (slide.layout === 'two-cards') {
      const cards = (slide.cards || []).slice(0, 2);
      cards.forEach((card, ci) => {
        const x = 0.62 + ci * 6.2;
        s.addShape(pptx.ShapeType.roundRect, {
          x,
          y: 1.62,
          w: 5.9,
          h: 5.0,
          fill: { color: SURFACE },
          line: { color: BORDER, pt: 1 },
          rectRadius: 0.14,
        });
        s.addShape(pptx.ShapeType.rect, {
          x: x + 0.02,
          y: 1.62,
          w: 5.86,
          h: 0.07,
          fill: { color: ci === 0 ? PRIMARY : ACCENT },
        });
        s.addText(card.heading, {
          x: x + 0.28,
          y: 1.85,
          w: 5.35,
          h: 0.45,
          fontFace: HEAD_FONT,
          fontSize: 16.5,
          bold: true,
          color: ci === 0 ? (t.isDark ? ACCENT : PRIMARY) : ACCENT,
        });
        let bodyY = 2.4;
        if (card.formula) {
          s.addShape(pptx.ShapeType.roundRect, {
            x: x + 0.32,
            y: bodyY,
            w: 5.26,
            h: 0.88,
            fill: { color: SUBTLE },
            line: { color: BORDER, pt: 0.75 },
            rectRadius: 0.1,
          });
          s.addText(cleanFormulaForPptx(card.formula), {
            x: x + 0.4,
            y: bodyY,
            w: 5.1,
            h: 0.88,
            fontFace: HEAD_FONT,
            fontSize: 16,
            italic: true,
            color: TEXT,
            align: 'center',
            valign: 'middle',
          });
          bodyY += 1.05;
        }
        const bulletItems = (card.bullets || []).map((b) => ({
          text: b,
          options: { bullet: true, paraSpaceAfter: 9 },
        }));
        if (bulletItems.length > 0) {
          s.addText(bulletItems, {
            x: x + 0.3,
            y: bodyY,
            w: 5.32,
            h: 6.45 - bodyY,
            fontFace: BODY_FONT,
            fontSize: 14,
            color: TEXT,
            valign: 'top',
          });
        }
      });
      return;
    }

    // 7. THREE-CARDS SLIDE
    if (slide.layout === 'three-cards') {
      const cards = (slide.cards || []).slice(0, 3);
      const hasCallout = Boolean(slide.callout);
      const cardY = hasCallout ? 1.72 : 2.15;
      const cardH = hasCallout ? 3.45 : 3.7;

      cards.forEach((card, ci) => {
        const isHighlight = card.highlight ?? ci === 1;
        const x = 0.62 + ci * 4.12;
        s.addShape(pptx.ShapeType.roundRect, {
          x,
          y: cardY,
          w: 3.88,
          h: cardH,
          fill: { color: isHighlight ? PRIMARY : SURFACE },
          line: { color: isHighlight ? PRIMARY : BORDER, pt: 1 },
          rectRadius: 0.14,
        });
        s.addText(String(ci + 1).padStart(2, '0'), {
          x: x + 0.24,
          y: cardY + 0.18,
          w: 1.0,
          h: 0.3,
          fontFace: 'Consolas',
          fontSize: 12,
          bold: true,
          color: ACCENT,
        });
        s.addText(card.heading, {
          x: x + 0.24,
          y: cardY + 0.5,
          w: 3.4,
          h: 0.48,
          fontFace: HEAD_FONT,
          fontSize: 15.5,
          bold: true,
          color: isHighlight ? ON_PRIMARY : t.isDark ? TEXT : PRIMARY,
        });
        s.addText(card.bullets.join('\n\n'), {
          x: x + 0.24,
          y: cardY + 1.05,
          w: 3.4,
          h: cardH - 1.25,
          fontFace: BODY_FONT,
          fontSize: 13.5,
          color: isHighlight ? ON_PRIMARY : TEXT,
          valign: 'top',
        });
      });

      if (slide.callout) {
        s.addShape(pptx.ShapeType.roundRect, {
          x: 0.62,
          y: 5.5,
          w: 12.12,
          h: 1.05,
          fill: { color: SUBTLE },
          line: { color: BORDER, pt: 0.75 },
          rectRadius: 0.12,
        });
        s.addShape(pptx.ShapeType.rect, {
          x: 0.62,
          y: 5.5,
          w: 0.1,
          h: 1.05,
          fill: { color: ACCENT },
        });
        s.addText(slide.callout, {
          x: 0.95,
          y: 5.55,
          w: 11.55,
          h: 0.95,
          fontFace: BODY_FONT,
          fontSize: 14.5,
          bold: true,
          color: TEXT,
          align: 'center',
          valign: 'middle',
        });
      }
      return;
    }

    // 8. TABLE SLIDE
    if (slide.layout === 'table') {
      const headers = slide.tableHeaders || ['Cột 1', 'Cột 2', 'Cột 3'];
      const rowsData = slide.tableRows || [];
      const tblRows: PptxGenJS.TableRow[] = [
        headers.map((h) => ({
          text: h,
          options: {
            bold: true,
            color: ON_PRIMARY,
            fill: { color: PRIMARY },
            align: 'center' as PptxGenJS.HAlign,
          },
        })),
        ...rowsData.map((r, ri) =>
          r.map((cell, ci) => ({
            text: cell,
            options: {
              bold: ci === 0,
              color: TEXT,
              fill: { color: ri % 2 === 1 ? SUBTLE : SURFACE },
              align: (ci === 0 ? 'left' : 'center') as PptxGenJS.HAlign,
            },
          }))
        ),
      ];
      s.addTable(tblRows, {
        x: 0.62,
        y: 1.65,
        w: 12.1,
        fontFace: BODY_FONT,
        fontSize: 13.5,
        color: TEXT,
        border: { pt: 0.75, color: BORDER },
        valign: 'middle',
      });

      if (slide.callout) {
        s.addShape(pptx.ShapeType.roundRect, {
          x: 0.62,
          y: 5.6,
          w: 12.1,
          h: 0.95,
          fill: { color: SUBTLE },
          line: { color: BORDER, pt: 0.75 },
          rectRadius: 0.12,
        });
        s.addShape(pptx.ShapeType.rect, {
          x: 0.62,
          y: 5.6,
          w: 0.1,
          h: 0.95,
          fill: { color: ACCENT },
        });
        s.addText(slide.callout, {
          x: 0.95,
          y: 5.65,
          w: 11.55,
          h: 0.85,
          fontFace: BODY_FONT,
          fontSize: 14,
          bold: true,
          color: TEXT,
          align: 'center',
          valign: 'middle',
        });
      }
      return;
    }

    // 9. STEPS-FLOW SLIDE
    if (slide.layout === 'steps-flow') {
      if (slide.formula) {
        s.addShape(pptx.ShapeType.roundRect, {
          x: 0.62,
          y: 1.6,
          w: 12.1,
          h: 1.45,
          fill: { color: SURFACE },
          line: { color: BORDER, pt: 1 },
          rectRadius: 0.14,
        });
        s.addText(cleanFormulaForPptx(slide.formula), {
          x: 0.9,
          y: 1.7,
          w: 11.5,
          h: 1.25,
          fontFace: HEAD_FONT,
          fontSize: 18,
          italic: true,
          color: TEXT,
          align: 'center',
          valign: 'middle',
        });
      }
      const steps = (slide.cards || []).slice(0, 5);
      const count = Math.max(1, steps.length);
      const totalW = 12.1;
      const gap = 0.24;
      const boxW = (totalW - gap * (count - 1)) / count;
      const boxY = slide.formula ? 3.45 : 2.15;
      const boxH = slide.formula ? 3.1 : 3.6;

      steps.forEach((st, si) => {
        const isHighlight = Boolean(st.highlight);
        const x = 0.62 + si * (boxW + gap);
        s.addShape(pptx.ShapeType.roundRect, {
          x,
          y: boxY,
          w: boxW,
          h: boxH,
          fill: { color: isHighlight ? PRIMARY : SURFACE },
          line: { color: isHighlight ? PRIMARY : BORDER, pt: 1 },
          rectRadius: 0.14,
        });
        s.addShape(pptx.ShapeType.ellipse, {
          x: x + boxW / 2 - 0.22,
          y: boxY + 0.24,
          w: 0.44,
          h: 0.44,
          fill: { color: ACCENT },
        });
        s.addText(String(si + 1), {
          x: x + boxW / 2 - 0.22,
          y: boxY + 0.24,
          w: 0.44,
          h: 0.44,
          fontFace: 'Consolas',
          fontSize: 12,
          bold: true,
          color: ON_ACCENT,
          align: 'center',
          valign: 'middle',
        });
        s.addText(st.heading, {
          x: x + 0.12,
          y: boxY + 0.82,
          w: boxW - 0.24,
          h: 0.42,
          fontFace: HEAD_FONT,
          fontSize: 13.5,
          bold: true,
          color: isHighlight ? ACCENT : t.isDark ? ACCENT : PRIMARY,
          align: 'center',
        });
        s.addText(st.bullets.join('\n'), {
          x: x + 0.14,
          y: boxY + 1.32,
          w: boxW - 0.28,
          h: boxH - 1.5,
          fontFace: BODY_FONT,
          fontSize: 12.5,
          color: isHighlight ? ON_PRIMARY : TEXT,
          align: 'center',
          valign: 'top',
        });
      });
      return;
    }

    // 10. CODE-SPLIT SLIDE
    if (slide.layout === 'code-split') {
      const cards = (slide.cards || []).slice(0, 2);
      cards.forEach((card, ci) => {
        const x = 0.62 + ci * 6.2;
        s.addShape(pptx.ShapeType.roundRect, {
          x,
          y: 1.65,
          w: 5.9,
          h: 4.95,
          fill: { color: CODE_BG },
          rectRadius: 0.14,
        });
        s.addText(card.heading, {
          x: x + 0.28,
          y: 1.85,
          w: 5.35,
          h: 0.42,
          fontFace: 'Consolas',
          fontSize: 13,
          bold: true,
          color: CODE_HDR,
        });
        s.addText(card.bullets.join('\n'), {
          x: x + 0.28,
          y: 2.38,
          w: 5.35,
          h: 4.0,
          fontFace: 'Consolas',
          fontSize: 11.5,
          color: CODE_TXT,
          valign: 'top',
        });
      });
      return;
    }

    // 11. FORMULA-BULLETS SLIDE
    if (slide.layout === 'formula-bullets') {
      s.addShape(pptx.ShapeType.roundRect, {
        x: 0.62,
        y: 1.62,
        w: 12.1,
        h: 1.6,
        fill: { color: SURFACE },
        line: { color: BORDER, pt: 1 },
        rectRadius: 0.14,
      });
      s.addText(cleanFormulaForPptx(slide.formula) || slide.subtitle || '', {
        x: 0.9,
        y: 1.75,
        w: 11.5,
        h: 1.35,
        fontFace: HEAD_FONT,
        fontSize: 20,
        italic: true,
        color: TEXT,
        align: 'center',
        valign: 'middle',
      });

      s.addShape(pptx.ShapeType.roundRect, {
        x: 0.62,
        y: 3.48,
        w: 12.1,
        h: 3.1,
        fill: { color: SURFACE },
        line: { color: BORDER, pt: 1 },
        rectRadius: 0.14,
      });
      const bulletItems = (slide.bullets || []).map((b) => ({
        text: b,
        options: { bullet: true, paraSpaceAfter: 10 },
      }));
      if (bulletItems.length > 0) {
        s.addText(bulletItems, {
          x: 0.92,
          y: 3.72,
          w: 11.5,
          h: 2.65,
          fontFace: BODY_FONT,
          fontSize: 14.5,
          color: TEXT,
          valign: 'top',
        });
      }
    }
  });

  const safeName = (deck.title || 'Slide_HCMUT')
    .replace(/[^\p{L}\p{N}_-]+/gu, '_')
    .slice(0, 40);
  await pptx.writeFile({ fileName: `Slide_${t.presetId}_${safeName}.pptx` });
}
