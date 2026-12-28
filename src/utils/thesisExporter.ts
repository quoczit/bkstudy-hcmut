import JSZip from 'jszip';
import type { StudentUser, ThesisProject } from '../types';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function makeParagraph(
  text: string,
  opts?: {
    bold?: boolean;
    italic?: boolean;
    sizeHalfPt?: number; // 26 = 13pt, 28 = 14pt, 32 = 16pt
    align?: 'left' | 'center' | 'right' | 'both';
    spaceBefore?: number;
    spaceAfter?: number;
    firstLineIndent?: number;
    lineRule?: number; // 360 = 1.5 lines (240 * 1.5)
    pageBreakBefore?: boolean;
    borderBox?: boolean;
  }
): string {
  const size = opts?.sizeHalfPt ?? 26; // 13pt default per HCMUT standard
  const align = opts?.align ?? 'both';
  const spaceBefore = opts?.spaceBefore ?? 0;
  const spaceAfter = opts?.spaceAfter ?? 120; // 6pt
  const line = opts?.lineRule ?? 360; // 1.5x line spacing

  const pPrParts: string[] = [
    `<w:jc w:val="${align}"/>`,
    `<w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}" w:line="${line}" w:lineRule="auto"/>`,
  ];

  if (opts?.firstLineIndent) {
    pPrParts.push(`<w:ind w:firstLine="${opts.firstLineIndent}"/>`);
  }
  if (opts?.pageBreakBefore) {
    pPrParts.push('<w:pageBreakBefore/>');
  }
  if (opts?.borderBox) {
    pPrParts.push(
      '<w:pBdr><w:top w:val="single" w:sz="6" w:space="6" w:color="0B4EA2"/><w:bottom w:val="single" w:sz="6" w:space="6" w:color="0B4EA2"/></w:pBdr>'
    );
  }

  const rPrParts: string[] = [
    '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>',
    `<w:sz w:val="${size}"/>`,
    `<w:szCs w:val="${size}"/>`,
  ];
  if (opts?.bold) rPrParts.push('<w:b/>');
  if (opts?.italic) rPrParts.push('<w:i/>');

  return `<w:p><w:pPr>${pPrParts.join('')}</w:pPr><w:r><w:rPr>${rPrParts.join(
    ''
  )}</w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

/**
 * Generate a genuine, HCMUT-compliant .docx file using JSZip:
 * - A4 paper (11906 x 16838 twips)
 * - Exact HCMUT margins: Left 3.5cm (1984), Right 2.0cm (1134), Top 3.0cm (1701), Bottom 3.0cm (1701)
 * - Times New Roman 13pt, 1.5x line spacing, justified body text
 * - Double-framed HCMUT cover page + clean page breaks for every section/chapter
 */
export async function exportThesisToDocx(
  project: ThesisProject,
  user: StudentUser,
  majorName: string
): Promise<Blob> {
  const zip = new JSZip();

  const titleVi = (project.titleVi || 'TÊN ĐỀ TÀI LUẬN VĂN TỐT NGHIỆP').toUpperCase();
  const titleEn = project.titleEn ? project.titleEn.toUpperCase() : '';
  const facultyUpper = (user.facultyName || 'KHOA CHUYÊN MÔN').toUpperCase();
  const advisor = project.advisorName || '[Học hàm, học vị + Họ tên GVHD]';

  const bodyParts: string[] = [];

  // COVER PAGE (HCMUT Official Layout)
  bodyParts.push(
    makeParagraph('ĐẠI HỌC QUỐC GIA THÀNH PHỐ HỒ CHÍ MINH', {
      bold: true,
      sizeHalfPt: 26,
      align: 'center',
      spaceAfter: 60,
      lineRule: 276,
    })
  );
  bodyParts.push(
    makeParagraph('TRƯỜNG ĐẠI HỌC BÁCH KHOA', {
      bold: true,
      sizeHalfPt: 28,
      align: 'center',
      spaceAfter: 60,
      lineRule: 276,
    })
  );
  bodyParts.push(
    makeParagraph(facultyUpper, {
      bold: true,
      sizeHalfPt: 26,
      align: 'center',
      spaceAfter: 900,
      lineRule: 276,
    })
  );

  bodyParts.push(
    makeParagraph('LUẬN VĂN TỐT NGHIỆP ĐẠI HỌC', {
      bold: true,
      sizeHalfPt: 30,
      align: 'center',
      spaceBefore: 300,
      spaceAfter: 360,
      lineRule: 276,
    })
  );

  bodyParts.push(
    makeParagraph(titleVi, {
      bold: true,
      sizeHalfPt: 34,
      align: 'center',
      spaceBefore: 160,
      spaceAfter: titleEn ? 160 : 720,
      lineRule: 320,
      borderBox: true,
    })
  );

  if (titleEn) {
    bodyParts.push(
      makeParagraph(titleEn, {
        bold: true,
        italic: true,
        sizeHalfPt: 26,
        align: 'center',
        spaceBefore: 80,
        spaceAfter: 720,
        lineRule: 300,
      })
    );
  }

  bodyParts.push(
    makeParagraph(`NGÀNH: ${majorName.toUpperCase()}`, {
      bold: true,
      sizeHalfPt: 26,
      align: 'center',
      spaceAfter: 720,
    })
  );

  bodyParts.push(
    makeParagraph(`GIẢNG VIÊN HƯỚNG DẪN: ${advisor}`, {
      bold: true,
      sizeHalfPt: 26,
      align: 'left',
      spaceAfter: 120,
      firstLineIndent: 1400,
    })
  );
  bodyParts.push(
    makeParagraph(`SINH VIÊN THỰC HIỆN: ${user.fullName} (MSSV: ${user.studentId})`, {
      bold: true,
      sizeHalfPt: 26,
      align: 'left',
      spaceAfter: 1400,
      firstLineIndent: 1400,
    })
  );

  bodyParts.push(
    makeParagraph(
      `TP. HỒ CHÍ MINH — ${project.semesterLabel || 'NĂM 2026'}`,
      {
        bold: true,
        sizeHalfPt: 26,
        align: 'center',
        spaceBefore: 600,
        spaceAfter: 0,
      }
    )
  );

  // SECTIONS & CHAPTERS
  for (const sec of project.sections) {
    bodyParts.push(
      makeParagraph(sec.title.toUpperCase(), {
        bold: true,
        sizeHalfPt: 30, // 15pt Heading
        align: 'center',
        spaceBefore: 120,
        spaceAfter: 280,
        pageBreakBefore: true,
      })
    );

    const lines = (sec.content || '').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      // Detect sub-headings like "1.1. Đặt vấn đề" or "2.2.1 ..."
      const isSubHeading = /^\d+\.\d+(?:\.\d+)?\.?\s+/.test(line);
      const isBullet = /^[-•*]\s+/.test(line) || /^\[\d+\]\s+/.test(line);

      if (isSubHeading) {
        bodyParts.push(
          makeParagraph(line, {
            bold: true,
            sizeHalfPt: 26,
            align: 'left',
            spaceBefore: 200,
            spaceAfter: 120,
          })
        );
      } else {
        bodyParts.push(
          makeParagraph(line, {
            sizeHalfPt: 26,
            align: sec.kind === 'references' ? 'left' : 'both',
            spaceAfter: 120,
            firstLineIndent: isBullet || sec.kind === 'references' ? 0 : 567, // 1 cm indent
          })
        );
      }
    }
  }

  // Section properties: A4 + HCMUT margins (3.5cm left, 2.0cm right, 3.0cm top/bottom)
  const sectPr = `<w:sectPr>
    <w:pgSz w:w="11906" w:h="16838"/>
    <w:pgMar w:top="1701" w:right="1134" w:bottom="1701" w:left="1984" w:header="709" w:footer="709" w:gutter="0"/>
  </w:sectPr>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParts.join('\n    ')}
    ${sectPr}
  </w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  zip.file('[Content_Types].xml', contentTypesXml);
  zip.folder('_rels')?.file('.rels', rootRelsXml);
  zip.folder('word')?.file('document.xml', documentXml);

  return zip.generateAsync({
    type: 'blob',
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

function escapeLatex(text: string): string {
  // Keep $...$ math expressions intact while escaping stray LaTeX specials outside math
  return text
    .replace(/%/g, '\\%')
    .replace(/&/g, '\\&')
    .replace(/#/g, '\\#');
}

/**
 * Generate an Overleaf-ready HCMUT LaTeX (.tex) template containing all drafted chapters.
 */
export function exportThesisToLatex(
  project: ThesisProject,
  user: StudentUser,
  majorName: string
): string {
  const titleVi = project.titleVi || 'TÊN ĐỀ TÀI LUẬN VĂN TỐT NGHIỆP';
  const titleEn = project.titleEn || '';
  const advisor = project.advisorName || '[Họ tên Giảng viên hướng dẫn]';

  const sectionBlocks = project.sections
    .map((sec) => {
      const cleanBody = escapeLatex(sec.content || '');
      if (sec.kind === 'front') {
        return `\\chapter*{${escapeLatex(sec.title)}}\n\\addcontentsline{toc}{chapter}{${escapeLatex(
          sec.title
        )}}\n${cleanBody}\n`;
      }
      if (sec.kind === 'references') {
        return `\\chapter*{${escapeLatex(sec.title)}}\n\\addcontentsline{toc}{chapter}{${escapeLatex(
          sec.title
        )}}\n${cleanBody}\n`;
      }
      const cleanTitle = sec.title.replace(/^Chương\s+\d+\s*:\s*/i, '');
      return `\\chapter{${escapeLatex(cleanTitle)}}\n${cleanBody}\n`;
    })
    .join('\n\\clearpage\n');

  return `% Mẫu Luận văn Tốt nghiệp Đại học Bách Khoa TP.HCM (xuất từ BKStudy)
% Biên dịch tốt nhất trên Overleaf bằng XeLaTeX hoặc pdfLaTeX
\\documentclass[13pt,a4paper,oneside]{extreport}
\\usepackage[utf8]{inputenc}
\\usepackage[vietnamese]{babel}
\\usepackage{mathptmx} % Font Times New Roman
\\usepackage[a4paper,left=3.5cm,right=2.0cm,top=3.0cm,bottom=3.0cm]{geometry}
\\usepackage{setspace}
\\onehalfspacing
\\usepackage{amsmath,amssymb}
\\usepackage{graphicx}
\\usepackage{hyperref}
\\usepackage{tikz}
\\usetikzlibrary{calc}

\\begin{document}

% ===== TRANG BÌA CHUẨN ĐHBK TP.HCM =====
\\begin{titlepage}
  \\begin{tikzpicture}[remember picture,overlay]
    \\draw[line width=2pt] ($(current page.north west)+(3.0cm,-2.0cm)$) rectangle ($(current page.south east)+(-1.5cm,2.0cm)$);
    \\draw[line width=0.6pt] ($(current page.north west)+(3.15cm,-2.15cm)$) rectangle ($(current page.south east)+(-1.65cm,2.15cm)$);
  \\end{tikzpicture}
  \\centering
  \\textbf{ĐẠI HỌC QUỐC GIA THÀNH PHỐ HỒ CHÍ MINH}\\\\
  \\textbf{\\large TRƯỜNG ĐẠI HỌC BÁCH KHOA}\\\\
  \\textbf{${escapeLatex((user.facultyName || '').toUpperCase())}}\\\\[2.5cm]

  \\textbf{\\Large LUẬN VĂN TỐT NGHIỆP ĐẠI HỌC}\\\\[1cm]
  {\\LARGE \\textbf{${escapeLatex(titleVi.toUpperCase())}}}\\\\[0.5cm]
  ${titleEn ? `{\\large \\textit{${escapeLatex(titleEn.toUpperCase())}}}\\\\[1.2cm]` : '\\\\[1.2cm]'}

  \\textbf{NGÀNH: ${escapeLatex(majorName.toUpperCase())}}\\\\[2.2cm]

  \\begin{flushleft}
    \\hspace{2.5cm}\\textbf{Giảng viên hướng dẫn:} ${escapeLatex(advisor)}\\\\[0.3cm]
    \\hspace{2.5cm}\\textbf{Sinh viên thực hiện:} ${escapeLatex(user.fullName)} (MSSV: ${escapeLatex(user.studentId)})
  \\end{flushleft}

  \\vfill
  \\textbf{TP. HỒ CHÍ MINH — ${escapeLatex(project.semesterLabel || '2026')}}
\\end{titlepage}

\\pagenumbering{roman}
\\tableofcontents
\\clearpage
\\pagenumbering{arabic}

${sectionBlocks}

\\end{document}
`;
}
