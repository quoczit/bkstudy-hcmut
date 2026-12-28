import JSZip from 'jszip';
import type { BtlProject } from '../types';

function escXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function p(
  text: string,
  opts?: {
    bold?: boolean;
    italic?: boolean;
    sizeHalfPt?: number; // 26 = 13pt
    align?: 'left' | 'center' | 'right' | 'both';
    spaceBefore?: number;
    spaceAfter?: number;
    firstLineIndent?: number;
    lineRule?: number; // 360 = 1.5 lines
    pageBreakBefore?: boolean;
    font?: string;
    color?: string;
  }
): string {
  const size = opts?.sizeHalfPt ?? 26;
  const align = opts?.align ?? 'both';
  const before = opts?.spaceBefore ?? 0;
  const after = opts?.spaceAfter ?? 100;
  const line = opts?.lineRule ?? 360;
  const font = opts?.font ?? 'Times New Roman';

  const pPr: string[] = [
    `<w:jc w:val="${align}"/>`,
    `<w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>`,
  ];
  if (opts?.firstLineIndent) pPr.push(`<w:ind w:firstLine="${opts.firstLineIndent}"/>`);
  if (opts?.pageBreakBefore) pPr.push('<w:pageBreakBefore/>');

  const rPr: string[] = [
    `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:eastAsia="${font}" w:cs="${font}"/>`,
    `<w:lang w:val="vi-VN"/>`,
    `<w:sz w:val="${size}"/>`,
    `<w:szCs w:val="${size}"/>`,
  ];
  if (opts?.bold) rPr.push('<w:b/>');
  if (opts?.italic) rPr.push('<w:i/>');
  if (opts?.color) rPr.push(`<w:color w:val="${opts.color}"/>`);

  return `<w:p><w:pPr>${pPr.join('')}</w:pPr><w:r><w:rPr>${rPr.join(
    ''
  )}</w:rPr><w:t xml:space="preserve">${escXml(text)}</w:t></w:r></w:p>`;
}

function makeTable(
  headers: string[],
  rows: string[][],
  colWidthsTwips: number[],
  opts?: { headerBg?: string; headerTextColor?: string; sizeHalfPt?: number }
): string {
  const sz = opts?.sizeHalfPt ?? 22; // 11pt table font
  const hdrBg = opts?.headerBg ?? 'FFFFFF';
  const hdrColor = opts?.headerTextColor ?? '000000';

  const gridCols = colWidthsTwips.map((w) => `<w:gridCol w:w="${w}"/>`).join('');

  const makeCell = (
    text: string,
    width: number,
    isHeader: boolean,
    align: 'left' | 'center' = 'left'
  ) => {
    const shd = isHeader && hdrBg !== 'FFFFFF'
      ? `<w:shd w:val="clear" w:color="auto" w:fill="${hdrBg}"/>`
      : '';
    return `<w:tc>
      <w:tcPr>
        <w:tcW w:w="${width}" w:type="dxa"/>
        ${shd}
        <w:vAlign w:val="center"/>
        <w:tcMar>
          <w:top w:w="70" w:type="dxa"/>
          <w:bottom w:w="70" w:type="dxa"/>
          <w:left w:w="100" w:type="dxa"/>
          <w:right w:w="100" w:type="dxa"/>
        </w:tcMar>
      </w:tcPr>
      ${p(text, {
        bold: isHeader,
        align: isHeader ? 'center' : align,
        sizeHalfPt: sz,
        spaceAfter: 0,
        lineRule: 260,
        color: isHeader ? hdrColor : undefined,
      })}
    </w:tc>`;
  };

  const headerRow = `<w:tr>${headers
    .map((h, i) => makeCell(h, colWidthsTwips[i] || 1400, true, 'center'))
    .join('')}</w:tr>`;

  const bodyRows = rows
    .map(
      (r) =>
        `<w:tr>${r
          .map((cell, i) =>
            makeCell(
              cell,
              colWidthsTwips[i] || 1400,
              false,
              i === 0 || i === 2 || i >= 4 ? 'center' : 'left'
            )
          )
          .join('')}</w:tr>`
    )
    .join('');

  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="0" w:type="auto"/>
      <w:jc w:val="center"/>
      <w:tblBorders>
        <w:top w:val="single" w:sz="6" w:space="0" w:color="000000"/>
        <w:left w:val="single" w:sz="6" w:space="0" w:color="000000"/>
        <w:bottom w:val="single" w:sz="6" w:space="0" w:color="000000"/>
        <w:right w:val="single" w:sz="6" w:space="0" w:color="000000"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/>
      </w:tblBorders>
    </w:tblPr>
    <w:tblGrid>${gridCols}</w:tblGrid>
    ${headerRow}
    ${bodyRows}
  </w:tbl>`;
}

function makeCodeBox(lines: string[]): string {
  const inner = lines
    .map((ln) =>
      p(ln, {
        font: 'Consolas',
        sizeHalfPt: 20, // 10pt
        align: 'left',
        spaceAfter: 20,
        lineRule: 240,
      })
    )
    .join('');

  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="8800" w:type="dxa"/>
      <w:jc w:val="center"/>
      <w:tblBorders>
        <w:top w:val="single" w:sz="6" w:space="0" w:color="111827"/>
        <w:left w:val="single" w:sz="6" w:space="0" w:color="111827"/>
        <w:bottom w:val="single" w:sz="6" w:space="0" w:color="111827"/>
        <w:right w:val="single" w:sz="6" w:space="0" w:color="111827"/>
      </w:tblBorders>
    </w:tblPr>
    <w:tblGrid><w:gridCol w:w="8800"/></w:tblGrid>
    <w:tr><w:tc>
      <w:tcPr>
        <w:tcW w:w="8800" w:type="dxa"/>
        <w:tcMar><w:top w:w="100" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:left w:w="140" w:type="dxa"/><w:right w:w="140" w:type="dxa"/></w:tcMar>
      </w:tcPr>
      ${inner}
    </w:tc></w:tr>
  </w:tbl>`;
}

/**
 * Export a genuine HCMUT BTL .docx matching the exact official format:
 * - Page 1: Cover page with double navy-blue border (#0A2A73), BK header, subject, topic, class/group, GVHD, 4-col member table, date
 * - Page i: 7-column Task Assignment & Signature Sheet (Báo cáo phân công nhiệm vụ) + Leader contact & signature
 * - Page ii: Advisor Evaluation & Score Sheet (Nhận xét của Giảng viên hướng dẫn)
 * - Pages iii–iv: Lời cảm ơn, Tóm tắt bài báo cáo
 * - Main Chapters CHƯƠNG I..IV + TÀI LIỆU THAM KHẢO (A4, Times New Roman 13pt, 1.5x line spacing, HCMUT margins)
 */
export async function exportBtlToDocx(project: BtlProject): Promise<Blob> {
  const zip = new JSZip();

  const facultyUpper = (project.facultyName || 'KHOA CHUYÊN MÔN').toUpperCase();
  const subjectLine = `${(project.courseName || 'MÔN HỌC').toUpperCase()}${
    project.courseCode ? ` – ${project.courseCode.toUpperCase()}` : ''
  }`;
  const topicUpper = (project.topicTitle || 'TÊN ĐỀ TÀI BÀI TẬP LỚN').toUpperCase();
  const classGroupLine = `LỚP ${project.classCode || 'L01'} – NHÓM ${
    project.groupNumber || '01'
  } – ${project.semesterCode || 'HK262'}`;
  const leader = project.members.find((m) => m.isLeader) || project.members[0];

  const coverParts: string[] = [
    p('ĐẠI HỌC QUỐC GIA TP. HỒ CHÍ MINH', {
      bold: true,
      sizeHalfPt: 26,
      align: 'center',
      spaceAfter: 40,
      lineRule: 260,
    }),
    p('TRƯỜNG ĐẠI HỌC BÁCH KHOA', {
      bold: true,
      sizeHalfPt: 28,
      align: 'center',
      spaceAfter: 40,
      lineRule: 260,
    }),
    p(facultyUpper, {
      bold: true,
      sizeHalfPt: 26,
      align: 'center',
      spaceAfter: 120,
      lineRule: 260,
    }),
    p('— • —', {
      align: 'center',
      sizeHalfPt: 24,
      spaceAfter: 280,
      color: '0A2A73',
    }),
    p('BK TP.HCM', {
      bold: true,
      sizeHalfPt: 36,
      align: 'center',
      spaceAfter: 300,
      color: '0B4EA2',
    }),
    p('BÁO CÁO BÀI TẬP LỚN', {
      bold: true,
      sizeHalfPt: 28,
      align: 'center',
      spaceAfter: 60,
      lineRule: 276,
    }),
    p(subjectLine, {
      bold: true,
      sizeHalfPt: 28,
      align: 'center',
      spaceAfter: 140,
      lineRule: 276,
    }),
    p('Đề tài:', {
      italic: true,
      sizeHalfPt: 26,
      align: 'center',
      spaceAfter: 80,
      lineRule: 260,
    }),
    p(topicUpper, {
      bold: true,
      sizeHalfPt: 34,
      align: 'center',
      spaceAfter: 200,
      lineRule: 300,
    }),
    p(classGroupLine, {
      bold: true,
      sizeHalfPt: 24,
      align: 'center',
      spaceAfter: 80,
      lineRule: 260,
    }),
    p(`GVHD: ${project.advisorName || '[Học hàm, học vị + Họ tên GVHD]'}`, {
      bold: true,
      sizeHalfPt: 26,
      align: 'center',
      spaceAfter: 260,
      lineRule: 260,
    }),
    makeTable(
      ['STT', 'Họ và tên', 'MSSV', 'Nội dung đóng góp'],
      project.members.map((m, idx) => [
        String(idx + 1),
        m.isLeader ? `${m.fullName} – Nhóm trưởng` : m.fullName,
        m.studentId,
        m.task,
      ]),
      [650, 2900, 1450, 3800],
      { sizeHalfPt: 22 }
    ),
    p(`Thành phố Hồ Chí Minh, ${project.reportDate || 'ngày ... tháng ... năm ...'}`, {
      italic: true,
      sizeHalfPt: 24,
      align: 'center',
      spaceBefore: 360,
      spaceAfter: 0,
    }),
    // Section break so ONLY Cover Page has the decorative double navy border!
    `<w:p><w:pPr><w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1417" w:right="1134" w:bottom="1417" w:left="1701" w:header="709" w:footer="709" w:gutter="0"/>
      <w:pgBorders w:offsetFrom="page">
        <w:top w:val="double" w:sz="18" w:space="24" w:color="0A2A73"/>
        <w:left w:val="double" w:sz="18" w:space="24" w:color="0A2A73"/>
        <w:bottom w:val="double" w:sz="18" w:space="24" w:color="0A2A73"/>
        <w:right w:val="double" w:sz="18" w:space="24" w:color="0A2A73"/>
      </w:pgBorders>
    </w:sectPr></w:pPr></w:p>`,
  ];

  // PAGE i: BÁO CÁO PHÂN CÔNG NHIỆM VỤ (7-column table matching Page 2 of sample)
  const taskSheetParts: string[] = [
    p(
      `BÁO CÁO PHÂN CÔNG NHIỆM VỤ VÀ KẾT QUẢ THỰC HIỆN ĐỀ TÀI CỦA TỪNG THÀNH VIÊN NHÓM ${
        project.groupNumber || '01'
      } – ${project.classCode || 'L01'} – ${project.semesterCode || 'HK262'}`,
      {
        bold: true,
        sizeHalfPt: 26,
        align: 'center',
        spaceAfter: 240,
        lineRule: 300,
      }
    ),
    makeTable(
      ['STT', 'HỌ VÀ TÊN', 'MSSV', 'NHIỆM VỤ', 'ĐÓNG GÓP', 'ĐIỂM BTL', 'CHỮ KÝ'],
      project.members.map((m, idx) => [
        String(idx + 1),
        m.fullName,
        m.studentId,
        m.task,
        `${m.contributionPct ?? 100}%`,
        '',
        '',
      ]),
      [550, 1900, 1150, 2300, 950, 950, 1000],
      { sizeHalfPt: 21 }
    ),
    p('Thông tin liên hệ của nhóm trưởng', {
      bold: true,
      sizeHalfPt: 24,
      align: 'left',
      spaceBefore: 260,
      spaceAfter: 40,
    }),
    p(`Email: ${project.leaderEmail || '...'}`, {
      sizeHalfPt: 24,
      align: 'left',
      spaceAfter: 40,
    }),
    p(`Số điện thoại: ${project.leaderPhone || '...'}`, {
      sizeHalfPt: 24,
      align: 'left',
      spaceAfter: 120,
    }),
    p('NHÓM TRƯỞNG', {
      bold: true,
      sizeHalfPt: 24,
      align: 'right',
      spaceBefore: 80,
      spaceAfter: 40,
    }),
    p('(Ký và ghi rõ họ tên)', {
      italic: true,
      sizeHalfPt: 22,
      align: 'right',
      spaceAfter: 600,
    }),
    p(leader?.fullName || '', {
      bold: true,
      sizeHalfPt: 24,
      align: 'right',
      spaceAfter: 0,
    }),
  ];

  // PAGE ii: NHẬN XÉT CỦA GIẢNG VIÊN HƯỚNG DẪN (matching Page 3 of sample)
  const advisorEvalParts: string[] = [
    p('NHẬN XÉT CỦA GIẢNG VIÊN HƯỚNG DẪN', {
      bold: true,
      sizeHalfPt: 26,
      align: 'center',
      spaceAfter: 240,
      pageBreakBefore: true,
    }),
    ...Array.from({ length: 16 }, () =>
      p(
        '........................................................................................................................................',
        { align: 'left', sizeHalfPt: 24, spaceAfter: 80, lineRule: 320 }
      )
    ),
    p(
      'Điểm đánh giá báo cáo bài tập lớn: ........................................................................',
      { align: 'left', sizeHalfPt: 26, spaceBefore: 160, spaceAfter: 80 }
    ),
    p(
      'Bằng chữ: ...............................................................................................................',
      { align: 'left', sizeHalfPt: 26, spaceAfter: 140 }
    ),
    p('Thành phố Hồ Chí Minh, ngày .......... tháng .......... năm 2026', {
      italic: true,
      align: 'left',
      sizeHalfPt: 26,
      spaceAfter: 160,
    }),
    p('Giảng viên hướng dẫn', {
      bold: true,
      align: 'right',
      sizeHalfPt: 26,
      spaceAfter: 40,
    }),
    p('(Ký và ghi rõ họ tên)', {
      italic: true,
      align: 'right',
      sizeHalfPt: 24,
      spaceAfter: 0,
    }),
  ];

  // SECTIONS & CHAPTERS
  const contentParts: string[] = [];
  for (const sec of project.sections) {
    contentParts.push(
      p(sec.title.toUpperCase(), {
        bold: true,
        sizeHalfPt: 28,
        align: 'center',
        spaceBefore: 80,
        spaceAfter: 220,
        pageBreakBefore: true,
      })
    );

    const rawLines = (sec.content || '').split(/\r?\n/);
    let inCode = false;
    let codeBuf: string[] = [];

    const flushCode = () => {
      if (codeBuf.length > 0) {
        contentParts.push(makeCodeBox(codeBuf));
        codeBuf = [];
      }
    };

    for (const rawLine of rawLines) {
      const trimmed = rawLine.trim();
      if (trimmed.startsWith('```')) {
        if (inCode) {
          flushCode();
          inCode = false;
        } else {
          inCode = true;
        }
        continue;
      }

      if (inCode) {
        codeBuf.push(rawLine);
        continue;
      }

      if (!trimmed) continue;

      const isLevel1 = /^\d+\.\s+/.test(trimmed);
      const isLevel2 = /^\d+\.\d+(?:\.\d+)?\.?\s+/.test(trimmed) || /^[a-z]\)\s+/.test(trimmed);
      const isCaption = /^(?:Hình|Bảng)\s+\d+\.\d+/i.test(trimmed);
      const isSource = /^Nguồn:/i.test(trimmed);
      const isBullet = /^[-•*]\s+/.test(trimmed) || /^\[\d+\]\s+/.test(trimmed);

      if (isLevel1) {
        contentParts.push(
          p(trimmed, {
            bold: true,
            sizeHalfPt: 26,
            align: 'left',
            spaceBefore: 180,
            spaceAfter: 100,
          })
        );
      } else if (isLevel2) {
        contentParts.push(
          p(trimmed, {
            bold: true,
            italic: true,
            sizeHalfPt: 26,
            align: 'left',
            spaceBefore: 140,
            spaceAfter: 80,
          })
        );
      } else if (isCaption) {
        contentParts.push(
          p(trimmed, {
            bold: true,
            sizeHalfPt: 24,
            align: 'center',
            spaceBefore: 100,
            spaceAfter: 40,
          })
        );
      } else if (isSource) {
        contentParts.push(
          p(trimmed, {
            italic: true,
            sizeHalfPt: 22,
            align: 'center',
            spaceAfter: 140,
          })
        );
      } else {
        contentParts.push(
          p(trimmed, {
            sizeHalfPt: 26,
            align: sec.kind === 'references' ? 'left' : 'both',
            spaceAfter: 100,
            firstLineIndent: isBullet || sec.kind === 'references' ? 0 : 567,
          })
        );
      }
    }
    flushCode();
  }

  const finalSectPr = `<w:sectPr>
    <w:pgSz w:w="11906" w:h="16838"/>
    <w:pgMar w:top="1701" w:right="1134" w:bottom="1701" w:left="1984" w:header="709" w:footer="709" w:gutter="0"/>
  </w:sectPr>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${coverParts.join('\n    ')}
    ${taskSheetParts.join('\n    ')}
    ${advisorEvalParts.join('\n    ')}
    ${contentParts.join('\n    ')}
    ${finalSectPr}
  </w:body>
</w:document>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/>
        <w:sz w:val="26"/>
        <w:szCs w:val="26"/>
        <w:lang w:val="vi-VN" w:eastAsia="vi-VN" w:bidi="ar-SA"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:after="100" w:line="360" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/>
      <w:lang w:val="vi-VN"/>
    </w:rPr>
  </w:style>
</w:styles>`;

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`
  );
  zip.folder('_rels')?.file(
    '.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );
  const wordFolder = zip.folder('word');
  wordFolder?.file('document.xml', documentXml);
  wordFolder?.file('styles.xml', stylesXml);
  wordFolder?.folder('_rels')?.file(
    'document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
  );

  return zip.generateAsync({
    type: 'blob',
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}
