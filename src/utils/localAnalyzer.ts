import type {
  Course,
  DifficultyLevel,
  DocumentCategory,
  ExerciseBook,
  ExerciseHint,
  ExerciseQuestion,
  FlashcardItem,
  FormulaItem,
  KeyConcept,
  KnowledgeSummary,
  QuestionOption,
  SolutionStep,
} from '../types';

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Clean raw extracted text from PDF/DOCX/PPTX while preserving meaningful line structure.
 */
export function cleanDocumentText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

interface RawChapter {
  title: string;
  body: string;
}

/**
 * Split document text into chapters/sections based on Vietnamese academic headings.
 */
function splitIntoChapters(text: string, fallbackTitle: string, isSlides: boolean): RawChapter[] {
  const lines = text.split('\n');
  const chapterRegex =
    /^(?:CHƯƠNG|Chương|PHẦN|Phần|BÀI|Bài|UNIT|CHAPTER|Chủ đề|CHỦ ĐỀ)\s+([IVXLCDM]+|\d+)[\s:.\-–]*(.*)$/;
  const slideRegex = /^Slide\s+(\d+)[\s:.\-–]*(.*)$/i;
  const markdownHeadingRegex = /^#{1,2}\s+(.+)$/;

  const sections: RawChapter[] = [];
  let currentTitle = '';
  let currentLines: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      currentLines.push('');
      continue;
    }

    // Ignore pure exercise numbering like "Bài 1.2." when splitting chapters
    const isExerciseLine = /^(?:Bài|Câu|BT)\s+\d+\.\d+/i.test(line);

    const chapMatch = !isExerciseLine ? line.match(chapterRegex) : null;
    const mdMatch = line.match(markdownHeadingRegex);

    if (chapMatch && line.length < 130) {
      if (currentTitle || currentLines.join('').trim().length > 40) {
        sections.push({
          title: currentTitle || fallbackTitle,
          body: currentLines.join('\n').trim(),
        });
      }
      const suffix = chapMatch[2]?.trim();
      currentTitle = suffix
        ? `${line.split(/\s+/)[0]} ${chapMatch[1]}: ${suffix}`
        : `${line.split(/\s+/)[0]} ${chapMatch[1]}`;
      currentLines = [];
      continue;
    }

    if (mdMatch && line.length < 130) {
      if (currentTitle || currentLines.join('').trim().length > 40) {
        sections.push({
          title: currentTitle || fallbackTitle,
          body: currentLines.join('\n').trim(),
        });
      }
      currentTitle = mdMatch[1].trim();
      currentLines = [];
      continue;
    }

    currentLines.push(line);
  }

  if (currentTitle || currentLines.join('').trim().length > 0) {
    sections.push({
      title: currentTitle || fallbackTitle,
      body: currentLines.join('\n').trim(),
    });
  }

  // If slides didn't have explicit Chapter headings, group every 4 slides into a logical section
  if (sections.length <= 1 && isSlides) {
    const slideBlocks: { title: string; content: string }[] = [];
    let sTitle = '';
    let sBuf: string[] = [];
    for (const rawLine of lines) {
      const line = rawLine.trim();
      const sm = line.match(slideRegex);
      if (sm) {
        if (sTitle) slideBlocks.push({ title: sTitle, content: sBuf.join('\n').trim() });
        sTitle = sm[2]?.trim() ? `Slide ${sm[1]}: ${sm[2].trim()}` : `Slide ${sm[1]}`;
        sBuf = [];
      } else {
        sBuf.push(line);
      }
    }
    if (sTitle) slideBlocks.push({ title: sTitle, content: sBuf.join('\n').trim() });

    if (slideBlocks.length > 2) {
      const grouped: RawChapter[] = [];
      const groupSize = Math.max(2, Math.ceil(slideBlocks.length / 4));
      for (let i = 0; i < slideBlocks.length; i += groupSize) {
        const chunk = slideBlocks.slice(i, i + groupSize);
        const startNum = i + 1;
        const endNum = Math.min(i + groupSize, slideBlocks.length);
        const firstHeading = chunk[0].title.replace(/^Slide\s+\d+:\s*/i, '');
        grouped.push({
          title: `Phần ${grouped.length + 1} (Slide ${startNum}–${endNum}): ${firstHeading || fallbackTitle}`,
          body: chunk.map((c) => `${c.title}\n${c.content}`).join('\n\n'),
        });
      }
      return grouped;
    }
  }

  // Filter out empty TOC-like tiny chapters
  const meaningful = sections.filter((s) => s.body.length >= 30);
  if (meaningful.length === 0) {
    return [{ title: fallbackTitle, body: text }];
  }
  return meaningful;
}

/**
 * Extract equations / formulas from Vietnamese academic text.
 */
function extractFormulas(body: string): FormulaItem[] {
  const formulas: FormulaItem[] = [];
  const seen = new Set<string>();
  const lines = body.split('\n').map((l) => l.trim()).filter(Boolean);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length > 180) continue;

    // Explicit LaTeX inline or display formula
    const latexMatch = line.match(/\$\$?([^$]{3,110})\$\$?/);
    if (latexMatch) {
      const latex = latexMatch[1].trim();
      if (!seen.has(latex)) {
        seen.add(latex);
        const before = line.slice(0, latexMatch.index).replace(/[:\-–•*]+$/, '').trim();
        const name =
          before.length >= 4 && before.length <= 75
            ? before
            : lines[i - 1]?.length <= 75 && lines[i - 1]?.length >= 5
              ? lines[i - 1].replace(/^[\d.\-*•\s]+/, '').replace(/:$/, '')
              : `Công thức ${formulas.length + 1}`;
        formulas.push({
          id: uid('fm'),
          name,
          latex,
          variables: extractVariableHint(line, lines[i + 1]),
        });
      }
      continue;
    }

    // Heuristic math/physics equation line (contains '=' and math operators/symbols)
    const hasEquals = /(?:\b[a-zA-Zα-ωΑ-ΩΔ∑∫√⃗_]{1,8}\s*=\s*[^=]{2,})/.test(line);
    const hasMathSignal =
      /[+\-*/^²³√∫∑ΔπθαβγλμωΩ]|sin|cos|tan|ln|log|lim|det|frac|mv|ma|gh/i.test(line);
    const looksLikeSentence = line.split(' ').length > 22;

    if (hasEquals && hasMathSignal && !looksLikeSentence) {
      let name = `Công thức ${formulas.length + 1}`;
      let eqText = line;
      const colonIdx = line.indexOf(':');
      if (colonIdx > 2 && colonIdx < 65) {
        name = line.slice(0, colonIdx).replace(/^[\d.\-*•\s]+/, '').trim();
        eqText = line.slice(colonIdx + 1).trim();
      } else if (i > 0 && lines[i - 1].length > 4 && lines[i - 1].length < 70 && !lines[i - 1].includes('=')) {
        name = lines[i - 1].replace(/^[\d.\-*•\s]+/, '').replace(/:$/, '').trim();
      }

      const cleanLatex = eqText
        .replace(/²/g, '^2')
        .replace(/³/g, '^3')
        .replace(/×/g, '\\times ')
        .replace(/·/g, '\\cdot ')
        .replace(/Δ/g, '\\Delta ')
        .replace(/α/g, '\\alpha ')
        .replace(/β/g, '\\beta ')
        .replace(/θ/g, '\\theta ')
        .replace(/ω/g, '\\omega ')
        .replace(/π/g, '\\pi ')
        .replace(/μ/g, '\\mu ')
        .replace(/λ/g, '\\lambda ')
        .replace(/≤/g, '\\le ')
        .replace(/≥/g, '\\ge ')
        .replace(/≠/g, '\\neq ')
        .replace(/∞/g, '\\infty ')
        .replace(/→/g, '\\to ');

      if (!seen.has(cleanLatex) && cleanLatex.length >= 4 && cleanLatex.length <= 120) {
        seen.add(cleanLatex);
        formulas.push({
          id: uid('fm'),
          name,
          latex: cleanLatex,
          variables: extractVariableHint(line, lines[i + 1]),
        });
      }
    }

    if (formulas.length >= 12) break;
  }

  return formulas;
}

function extractVariableHint(currentLine: string, nextLine?: string): string {
  if (nextLine && /^(trong đó|với|ở đây|ký hiệu|đơn vị)/i.test(nextLine.trim())) {
    return nextLine.trim();
  }
  const whereMatch = currentLine.match(/(?:với|trong đó)\s+(.+)$/i);
  if (whereMatch) return `Trong đó: ${whereMatch[1].trim()}`;
  return 'Áp dụng thống nhất hệ đơn vị chuẩn SI khi thay số.';
}

/**
 * Extract structured knowledge summaries (per chapter) from any textbook/slides/notes locally.
 */
export function analyzeKnowledgeLocal(params: {
  rawText: string;
  course: Course;
  documentId: string;
  documentTitle: string;
  category: DocumentCategory;
}): KnowledgeSummary[] {
  const cleaned = cleanDocumentText(params.rawText);
  const chapters = splitIntoChapters(cleaned, params.documentTitle, params.category === 'slides');

  return chapters.map((chap, idx) => {
    const lines = chap.body
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    // 1. Overview: pick informative non-heading introductory lines
    const proseLines = lines.filter(
      (l) => l.length >= 30 && !/^(?:Bài|Câu|Đáp án|Đáp số|Slide)\s+\d/i.test(l)
    );
    const overview =
      proseLines.slice(0, 3).join(' ').slice(0, 420) ||
      `Tổng hợp kiến thức trọng tâm của ${chap.title} thuộc môn ${params.course.code} — ${params.course.name}.`;

    // 2. Key Concepts
    const keyConcepts: KeyConcept[] = [];
    const conceptRegex =
      /^(?:[-•*]\s*)?(?:Định nghĩa|Khái niệm|Định lý|Định luật|Nguyên lý|Tính chất|Hệ quả|Quy tắc)?\s*([^:–\-]{3,65}?)\s*[:–]\s*(.{15,280})$/;

    for (const line of lines) {
      if (keyConcepts.length >= 8) break;
      if (/^(?:Bài|Câu|Đáp số|Đáp án|Gợi ý|Lời giải)\s*\d*/i.test(line)) continue;
      const m = line.match(conceptRegex);
      if (m) {
        const term = m[1].replace(/^[\d.\-*•\s]+/, '').trim();
        const def = m[2].trim();
        if (term.length >= 3 && def.length >= 12 && !keyConcepts.some((c) => c.term === term)) {
          keyConcepts.push({ term, definition: def });
        }
      } else if (/(?:là đại lượng|được định nghĩa là|phát biểu rằng|là tập hợp|là hàm)/i.test(line) && line.length < 260) {
        const parts = line.split(/(?:là đại lượng|được định nghĩa là|phát biểu rằng|là tập hợp|là hàm)/i);
        if (parts[0] && parts[0].trim().length >= 3 && parts[0].trim().length <= 65) {
          keyConcepts.push({
            term: parts[0].replace(/^[\d.\-*•\s]+/, '').trim(),
            definition: line.replace(/^[\d.\-*•\s]+/, '').trim(),
          });
        }
      }
    }

    // 3. Formulas
    const formulas = extractFormulas(chap.body);

    // 4. Takeaways
    const takeaways: string[] = [];
    for (const line of lines) {
      if (takeaways.length >= 7) break;
      const isBullet = /^[-•*+▪▸]\s+/.test(line) || /^\d+\.\s+/.test(line);
      const isHighlight = /(?:quan trọng|trọng tâm|kết luận|bảo toàn|điều kiện|tổng quát|công thức|tính chất)/i.test(line);
      if ((isBullet || isHighlight) && line.length >= 22 && line.length <= 240) {
        const cleanedLine = line.replace(/^[-•*+▪▸\d.)\s]+/, '').trim();
        if (!takeaways.includes(cleanedLine)) {
          takeaways.push(cleanedLine);
        }
      }
    }
    if (takeaways.length === 0) {
      proseLines.slice(0, 4).forEach((l) => takeaways.push(l.slice(0, 220)));
    }

    // 5. Exam Tips
    const examTips: string[] = [];
    for (const line of lines) {
      if (examTips.length >= 4) break;
      if (/^(?:[-•*]\s*)?(?:Chú ý|Lưu ý|Nhận xét|Cẩn thận|Mẹo|Tip|Đặc biệt)/i.test(line)) {
        examTips.push(line.replace(/^[-•*]\s*/, '').trim());
      }
    }
    if (examTips.length === 0) {
      examTips.push(
        `Kiểm tra kỹ điều kiện áp dụng và đổi toàn bộ đại lượng về hệ đơn vị chuẩn trước khi thay số trong đề thi ${params.course.code}.`
      );
      if (formulas.length > 0) {
        examTips.push(
          `Nắm chắc mối liên hệ giữa ${formulas.length} công thức trọng tâm trong chương này để xử lý nhanh câu hỏi trắc nghiệm Bách Khoa.`
        );
      }
    }

    // 6. Auto-generate Flashcards
    const flashcards: FlashcardItem[] = [];
    for (const c of keyConcepts.slice(0, 4)) {
      flashcards.push({
        id: uid('fc'),
        front: `${c.term} là gì / được phát biểu như thế nào?`,
        back: c.definition,
      });
    }
    for (const f of formulas.slice(0, 4)) {
      flashcards.push({
        id: uid('fc'),
        front: `Viết công thức: ${f.name}`,
        back: `$$${f.latex}$$\n${f.variables}`,
      });
    }

    return {
      id: uid('sum'),
      courseId: params.course.id,
      documentId: params.documentId,
      sourceTitle: params.documentTitle,
      sourceCategory: params.category,
      chapterTitle: chap.title,
      order: idx + 1,
      overview,
      keyConcepts,
      formulas,
      takeaways,
      examTips,
      flashcards,
      createdAt: Date.now(),
    };
  });
}

// ============================================================================
// SMART VIETNAMESE EXERCISE BOOK PARSER ("GIỐNG Y CHANG SÁCH BÀI TẬP")
// ============================================================================

interface TopicRule {
  keywords: RegExp;
  topicName: string;
  hint1: string;
  hint2: string;
  hint3: string;
}

const ACADEMIC_HINT_RULES: TopicRule[] = [
  {
    keywords: /ném xiên|ném ngang|quỹ đạo|tầm xa|độ cao cực đại/i,
    topicName: 'Chuyển động ném (Động học chất điểm)',
    hint1: 'Chọn hệ trục tọa độ Oxy với Ox nằm ngang cùng chiều chuyển động, Oy thẳng đứng hướng lên (hoặc hướng xuống). Phân tích vận tốc đầu $\\vec{v}_0$ theo hai phương Ox và Oy.',
    hint2: 'Phương trình chuyển động: $x = v_0\\cos\\alpha \\cdot t$, $y = y_0 + v_0\\sin\\alpha \\cdot t - \\frac{1}{2}gt^2$. Tại đỉnh quỹ đạo có $v_y = 0$; khi chạm đất có $y = 0$.',
    hint3: 'Từ điều kiện biên (chạm đất hoặc đạt đỉnh) giải tìm thời gian $t$, sau đó thay ngược vào $x(t)$ hoặc $v = \\sqrt{v_x^2 + v_y^2}$ để tìm kết quả cuối cùng.',
  },
  {
    keywords: /gia tốc tiếp tuyến|gia tốc pháp tuyến|bán kính cong|chuyển động tròn|tốc độ góc|vận tốc góc|rad\/s/i,
    topicName: 'Chuyển động cong & Chuyển động tròn',
    hint1: 'Xác định dạng chuyển động tròn (đều hay biến đổi đều) và liệt kê các đại lượng góc ($\\omega_0, \\omega, \\beta, \\varphi$) hoặc đại lượng dài ($v, s, R$).',
    hint2: 'Áp dụng các công thức liên hệ: $v = R\\omega$, $a_t = \\frac{dv}{dt} = R\\beta$, $a_n = \\frac{v^2}{R} = R\\omega^2$, và gia tốc toàn phần $a = \\sqrt{a_t^2 + a_n^2}$.',
    hint3: 'Thay thời điểm $t$ đề bài cho vào biểu thức $\\omega(t)$ hoặc $v(t)$ để tính riêng $a_t$ và $a_n$, rồi tổng hợp ra gia tốc toàn phần $a$.',
  },
  {
    keywords: /phương trình chuyển động|tọa độ|vectơ vị trí|r\(t\)|x\(t\)|vận tốc tức thời|gia tốc tức thời/i,
    topicName: 'Động học chất điểm (Vi phân & Tích phân)',
    hint1: 'Xác định đại lượng đã cho là phương trình tọa độ $x(t), y(t)$ hay vận tốc $v(t)$, gia tốc $a(t)$ để quyết định lấy đạo hàm hay tích phân theo thời gian $t$.',
    hint2: 'Nhắc lại định nghĩa: $\\vec{v} = \\frac{d\\vec{r}}{dt}$ (đạo hàm tọa độ), $\\vec{a} = \\frac{d\\vec{v}}{dt} = \\frac{d^2\\vec{r}}{dt^2}$. Nếu tìm quỹ đạo, hãy khử tham số $t$ giữa $x(t)$ và $y(t)$.',
    hint3: 'Đạo hàm từng thành phần $v_x = x\'(t), v_y = y\'(t)$, tính độ lớn $v = \\sqrt{v_x^2 + v_y^2}$ tại thời điểm $t$ yêu cầu và kiểm tra đơn vị SI.',
  },
  {
    keywords: /ma sát|mặt phẳng nghiêng|ròng rọc|lực căng|định luật newton|khối lượng.*lực|hệ số ma sát/i,
    topicName: 'Động lực học chất điểm (Các định luật Newton)',
    hint1: 'Vẽ sơ đồ phân tích lực (Free-Body Diagram) cho từng vật: trọng lực $\\vec{P}$, phản lực $\\vec{N}$, lực ma sát $\\vec{F}_{ms}$, lực căng dây $\\vec{T}$ và ngoại lực $\\vec{F}$.',
    hint2: 'Viết phương trình định luật II Newton $\\sum \\vec{F} = m\\vec{a}$ rồi chiếu lên hệ trục gắn với mặt phẳng trượt ($Ox$ song song, $Oy$ vuông góc). Chú ý $F_{ms} = \\mu N$.',
    hint3: 'Từ trục $Oy$ tìm phản lực $N \\Rightarrow F_{ms}$, thay vào phương trình trục $Ox$ để giải tìm gia tốc $a$ hoặc lực căng dây $T$. Nếu có ròng rọc có khối lượng, nhớ xét thêm phương trình quay $M = I\\beta$.',
  },
  {
    keywords: /công|công suất|động năng|thế năng|cơ năng|bảo toàn năng lượng|lò xo|độ cứng k/i,
    topicName: 'Công, Công suất & Bảo toàn Cơ năng',
    hint1: 'Chọn mốc thế năng phù hợp (thường tại vị trí thấp nhất hoặc vị trí lò xo không biến dạng). Kiểm tra xem trong quá trình chuyển động có lực không thế (như lực ma sát) sinh công hay không.',
    hint2: 'Áp dụng định lý động năng $W_{đ2} - W_{đ1} = \\sum A_{\\text{ngoại lực}}$ hoặc định luật bảo toàn/biến thiên cơ năng: $E_2 - E_1 = A_{F_{ms}}$, với $W_đ = \\frac{1}{2}mv^2$, $W_t = mgh + \\frac{1}{2}kx^2$.',
    hint3: 'Lập phương trình năng lượng giữa trạng thái đầu (1) và trạng thái cuối (2), rút ra ẩn số (vận tốc $v$, độ cao $h$, hoặc độ nén lò xo $\\Delta l$) và thay số.',
  },
  {
    keywords: /động lượng|va chạm|đàn hồi|va chạm mềm|xung lượng|đạn bắn/i,
    topicName: 'Động lượng & Va chạm',
    hint1: 'Xét hệ cô lập (hoặc tổng ngoại lực theo phương va chạm bằng 0) để áp dụng định luật bảo toàn động lượng. Phân biệt rõ va chạm mềm (dính vào nhau) và va chạm đàn hồi.',
    hint2: 'Bảo toàn động lượng: $m_1\\vec{v}_1 + m_2\\vec{v}_2 = m_1\\vec{v}_1\' + m_2\\vec{v}_2\'$. Với va chạm mềm: $v\' = \\frac{m_1v_1 + m_2v_2}{m_1 + m_2}$. Với va chạm đàn hồi: bảo toàn thêm động năng.',
    hint3: 'Chiếu phương trình vectơ lên chiều dương đã chọn (lưu ý dấu âm nếu hai vật chuyển động ngược chiều), giải tìm vận tốc sau va chạm và phần nhiệt lượng tỏa ra $Q = W_{đ1} - W_{đ2}$ nếu cần.',
  },
  {
    keywords: /momen quán tính|vật rắn|quay quanh trục|momen lực|momen động lượng|trụ đặc|hình cầu|thanh đồng chất|lăn không trượt/i,
    topicName: 'Động lực học vật rắn quay',
    hint1: 'Xác định hình dạng vật rắn và vị trí trục quay để chọn đúng công thức momen quán tính $I$ (nhớ dùng định lý Huyghens–Steiner $I = I_G + md^2$ nếu trục quay không đi qua khối tâm).',
    hint2: 'Phương trình động lực học vật rắn quay: $M = I\\beta$. Động năng vật rắn lăn không trượt: $W_đ = \\frac{1}{2}mv_G^2 + \\frac{1}{2}I_G\\omega^2$ với điều kiện $v_G = R\\omega$.',
    hint3: 'Kết hợp phương trình tịnh tiến $F = ma_G$, phương trình quay $M = I_G\\beta$ và liên hệ $a_G = R\\beta$ (hoặc dùng bảo toàn cơ năng) để giải ẩn số nhanh gọn.',
  },
  {
    keywords: /dao động điều hòa|con lắc lò xo|con lắc đơn|tần số góc|biên độ|chu kỳ dao động|pha ban đầu/i,
    topicName: 'Dao động cơ điều hòa',
    hint1: 'Đọc phương trình dao động $x = A\\cos(\\omega t + \\varphi)$ hoặc xác định hệ dao động (con lắc lò xo hay con lắc đơn) để liệt kê $A, \\omega, m, k, l, g$.',
    hint2: 'Công thức trọng tâm: $\\omega_{\\text{lò xo}} = \\sqrt{\\frac{k}{m}}$, $T_{\\text{đơn}} = 2\\pi\\sqrt{\\frac{l}{g}}$, tốc độ cực đại $v_{\\max} = \\omega A$, gia tốc cực đại $a_{\\max} = \\omega^2 A$.',
    hint3: 'Đổi toàn bộ đại lượng về hệ đơn vị chuẩn ($m$ theo kg, $l$ theo m, $k$ theo N/m) rồi thay vào công thức để tính kết quả chính xác.',
  },
  {
    keywords: /điện tích|coulomb|điện trường|điện thông|gauss|điện thế|hiệu điện thế|tụ điện/i,
    topicName: 'Trường tĩnh điện & Định luật Coulomb – Gauss',
    hint1: 'Đổi các đơn vị tiền tố điện tích ($\\mu\\text{C} = 10^{-6}\\text{ C}$, $\\text{nC} = 10^{-9}\\text{ C}$), khoảng cách về mét và xác định hằng số điện môi $\\varepsilon$ (chân không $\\varepsilon = 1$).',
    hint2: 'Định luật Coulomb: $F = k\\frac{|q_1 q_2|}{\\varepsilon r^2}$; cường độ điện trường: $E = k\\frac{|q|}{\\varepsilon r^2}$ với $k = 9\\times 10^9\\text{ N}\\cdot\\text{m}^2/\\text{C}^2$.',
    hint3: 'Chú ý bình phương khoảng cách $r^2$ ở mẫu số và áp dụng nguyên lý chồng chất vectơ nếu có từ 2 điện tích nguồn trở lên.',
  },
  {
    keywords: /khí lý tưởng|đẳng nhiệt|đẳng áp|đẳng tích|đoạn nhiệt|nhiệt lượng|nội năng|entropy|carnot|động cơ nhiệt|nguyên lý i|nguyên lý ii/i,
    topicName: 'Nhiệt học & Nhiệt động lực học',
    hint1: 'Đổi toàn bộ nhiệt độ sang Kelvin ($T(K) = t(^\\circ C) + 273$), xác định bậc tự do $i$ của khí (đơn nguyên tử $i=3$, lưỡng nguyên tử $i=5$, đa nguyên tử $i=6$) và xác định tên quá trình biến đổi.',
    hint2: 'Áp dụng phương trình Clapeyron–Mendeleev $pV = \\nu RT$ và Nguyên lý I NĐLH: $Q = \\Delta U + A$, với $\\Delta U = \\frac{i}{2}\\nu R\\Delta T$. Hiệu suất chu trình Carnot: $\\eta = 1 - \\frac{T_2}{T_1}$.',
    hint3: 'Tính riêng công $A$ theo từng đẳng quá trình (đẳng tích $A=0$, đẳng áp $A=p\\Delta V$, đẳng nhiệt $A = \\nu RT\\ln\\frac{V_2}{V_1}$), cộng với $\\Delta U$ để tìm nhiệt lượng $Q$ hoặc hiệu suất.',
  },
  {
    keywords: /giới hạn|lim|vô cùng bé|l'hospital|liên tục/i,
    topicName: 'Giới hạn & Hàm số liên tục (Giải tích 1)',
    hint1: 'Thay giá trị $x \\to x_0$ để nhận diện dạng vô định ($\\frac{0}{0}$, $\\frac{\\infty}{\\infty}$, $1^\\infty$, $\\infty - \\infty$).',
    hint2: 'Ưu tiên dùng vô cùng bé tương đương ($\\sin u \\sim u$, $1-\\cos u \\sim \\frac{u^2}{2}$, $e^u - 1 \\sim u$, $\\ln(1+u) \\sim u$) hoặc quy tắc L\'Hospital / khai triển Taylor–Maclaurin.',
    hint3: 'Rút gọn nhân tử gây dạng vô định và thay giới hạn cuối cùng để ra kết quả chính xác.',
  },
  {
    keywords: /đạo hàm|vi phân|cực trị|tiếp tuyến|taylor|maclaurin/i,
    topicName: 'Đạo hàm, Vi phân & Khai triển (Giải tích 1)',
    hint1: 'Xác định quy tắc đạo hàm cần dùng (hàm hợp, tích, thương, đạo hàm hàm ẩn hoặc hàm tham số).',
    hint2: 'Tính $f\'(x)$ (và $f\'\'(x)$ nếu tìm cực trị/điểm uốn). Nghiệm của $f\'(x) = 0$ hoặc điểm không tồn tại đạo hàm là các điểm dừng/tới hạn.',
    hint3: 'Lập bảng biến thiên hoặc kiểm tra dấu $f\'\'(x_0)$ để kết luận giá trị cực đại, cực tiểu hoặc phương trình tiếp tuyến $y = f(x_0) + f\'(x_0)(x - x_0)$.',
  },
  {
    keywords: /tích phân|nguyên hàm|diện tích|thể tích|tích phân suy rộng|vi phân cấp/i,
    topicName: 'Tích phân & Phương trình vi phân (Giải tích 1)',
    hint1: 'Nhận dạng biểu thức dưới dấu tích phân để chọn phương pháp tối ưu: đổi biến số ($u = g(x)$), tích phân từng phần ($\\int u\\,dv = uv - \\int v\\,du$), hay phân tích phân thức hữu tỷ.',
    hint2: 'Nếu là tích phân xác định và bạn đổi biến, nhớ ĐỔI CẬN tương ứng. Với phương trình vi phân tuyến tính cấp 1 $y\' + p(x)y = q(x)$, dùng thừa số tích phân $\\mu(x) = e^{\\int p(x)dx}$.',
    hint3: 'Tính nguyên hàm $F(x)$, áp dụng công thức Newton–Leibniz $F(b) - F(a)$ và rút gọn kết quả cuối cùng.',
  },
  {
    keywords: /ma trận|định thức|det|hạng của ma trận|khả nghịch|nghịch đảo|trị riêng|vectơ riêng|chéo hóa|hệ phương trình tuyến tính|không gian vectơ|cơ sở|số chiều/i,
    topicName: 'Đại số tuyến tính (MT1007)',
    hint1: 'Viết ma trận hệ số $A$ (hoặc ma trận mở rộng $\\bar{A}$) và đưa về dạng bậc thang rút gọn bằng các phép biến đổi sơ cấp theo hàng (khử Gauss).',
    hint2: 'Kiểm tra công thức lõi: định thức $\\det(A)$, đa thức đặc trưng $\\det(A - \\lambda I) = 0$ (cho trị riêng), hoặc hệ $Ax = 0$ (cho không gian nghiệm/hạt nhân).',
    hint3: 'Từ dạng bậc thang hoặc phương trình đặc trưng, đọc trực tiếp hạng $r(A)$, tập nghiệm, các giá trị riêng $\\lambda_i$ và cơ sở tương ứng.',
  },
  {
    keywords: /xác suất|phân phối|kỳ vọng|phương sai|bayes|nhị thức|poisson|chuẩn|kiểm định|khoảng tin cậy|biến ngẫu nhiên/i,
    topicName: 'Xác suất & Thống kê (MT2013)',
    hint1: 'Gọi tên rõ các biến cố hoặc biến ngẫu nhiên $X$ và xác định phân phối của nó (Nhị thức $B(n,p)$, Poisson $P(\\lambda)$, hay Chuẩn $N(\\mu, \\sigma^2)$).',
    hint2: 'Áp dụng công thức tương ứng: xác suất đầy đủ/Bayes, chuẩn hóa $Z = \\frac{X - \\mu}{\\sigma}$ để tra bảng $\\Phi(z)$, hoặc công thức khoảng tin cậy $\\bar{x} \\pm z_{\\alpha/2}\\frac{\\sigma}{\\sqrt{n}}$.',
    hint3: 'Thay số cẩn thận, chú ý phân biệt phương sai $\\sigma^2$ và độ lệch chuẩn $\\sigma$, làm tròn theo quy ước đề bài (thường 4 chữ số thập phân cho xác suất).',
  },
  {
    keywords: /độ phức tạp|big-o|cây nhị phân|bst|avl|heap|đồ thị|bfs|dfs|dijkstra|linked list|stack|queue|sắp xếp|quicksort|mergesort/i,
    topicName: 'Cấu trúc dữ liệu & Giải thuật (CO2003)',
    hint1: 'Mô phỏng từng bước trạng thái cấu trúc dữ liệu (danh sách, cây, hàng đợi hoặc bảng khoảng cách đồ thị) theo đúng quy tắc của thuật toán.',
    hint2: 'Xác định trường hợp xấu nhất / trung bình để đánh giá độ phức tạp thời gian $O(\\cdot)$ và kiểm tra các điều kiện cân bằng (hệ số cân bằng AVL $BF \\in \\{-1,0,1\\}$, tính chất Heap).',
    hint3: 'Kiểm tra lại thứ tự duyệt (Preorder/Inorder/Postorder/Level-order) hoặc đỉnh cuối cùng sau khi thực hiện đầy đủ các thao tác đề yêu cầu.',
  },
];

function generateTopicHints(statement: string, course: Course, extractedHint?: string): ExerciseHint[] {
  const matched = ACADEMIC_HINT_RULES.find((r) => r.keywords.test(statement));

  if (matched) {
    return [
      {
        level: 1,
        title: `Gợi ý 1: Nhận diện dạng bài (${matched.topicName})`,
        content: extractedHint ? `${matched.hint1} (${extractedHint})` : matched.hint1,
      },
      {
        level: 2,
        title: 'Gợi ý 2: Công thức & Phương trình trọng tâm',
        content: matched.hint2,
      },
      {
        level: 3,
        title: 'Gợi ý 3: Hướng triển khai & tính toán',
        content: matched.hint3,
      },
    ];
  }

  return [
    {
      level: 1,
      title: 'Gợi ý 1: Tóm tắt dữ kiện & xác định yêu cầu',
      content:
        extractedHint ||
        `Đọc kỹ đề bài thuộc môn ${course.code} (${course.name}), gạch chân các dữ kiện đã cho, đổi về đơn vị chuẩn và xác định đại lượng cần tìm.`,
    },
    {
      level: 2,
      title: 'Gợi ý 2: Liên hệ định lý / công thức cốt lõi',
      content: `Tra cứu các công thức tương ứng trong mục "Tóm tắt kiến thức" của chương này để lập phương trình liên hệ giữa dữ kiện đã biết và ẩn số.`,
    },
    {
      level: 3,
      title: 'Gợi ý 3: Biến đổi đại số & kiểm tra đơn vị',
      content: `Rút gọn biểu thức theo ký hiệu trước khi thay số để tránh sai số làm tròn, sau đó kiểm tra lại tính hợp lý về mặt vật lý/toán học của đáp số.`,
    },
  ];
}

function extractGivenData(statement: string): string[] {
  const matches = statement.match(
    /\b[a-zA-Zα-ωΔ]{1,3}(?:_?[0-9a-zA-Z])?\s*=\s*-?\d+(?:[.,]\d+)?(?:\s*(?:×|\*)\s*10\^?-?\d+)?(?:\s*[a-zA-Z°/²³·µ]+(?:\/[a-zA-Z²³]+)?)?/g
  );
  if (!matches) return [];
  return Array.from(new Set(matches.map((m) => m.trim()))).slice(0, 6);
}

function detectUnit(answerStr: string): string | undefined {
  const unitRegex =
    /(m\/s²|m\/s\^2|m\/s|km\/h|rad\/s²|rad\/s|kg·m²|kg\.m²|N·m|kJ|MJ|J|kW|MW|W|kN|N|cm|mm|km|m|phút|giờ|s|kg|g|atm|Pa|kPa|K|°C|Hz|V|A|Ω|C|T|Wb)\b/;
  const m = answerStr.match(unitRegex);
  return m ? m[1] : undefined;
}

function normalizeQuestionKey(label: string): string {
  const m = label.match(/(\d+(?:[.\-]\d+)*)/);
  return m ? m[1].replace(/-/g, '.') : label.trim().toLowerCase();
}

function romanToNumber(roman: string): number | null {
  const map: Record<string, number> = {
    I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10,
    XI: 11, XII: 12, XIII: 13, XIV: 14, XV: 15,
  };
  return map[roman.toUpperCase()] ?? null;
}

function isTocLine(line: string): boolean {
  return /(?:\.{4,}|…{2,}|_{4,})\s*\d+\s*$/.test(line);
}

function isPageNumberLine(line: string): boolean {
  return /^(?:[-–—]\s*)?(?:Trang|Page)?\s*\d{1,4}(?:\s*[-–—])?$/i.test(line.trim());
}

/**
 * Parse trailing Answer Key section (e.g., "ĐÁP SỐ", "ĐÁP ÁN", "HƯỚNG DẪN GIẢI")
 * into a lookup map keyed by problem number (e.g., "1.1", "2.3", "5").
 * Supports both multi-line solutions and compact Azota/HCMUT answer grids like "1.A  2.B  3.C".
 */
function extractTrailingAnswerMap(text: string): {
  mainBody: string;
  answerMap: Map<string, { answer: string; solution?: string }>;
} {
  const answerMap = new Map<string, { answer: string; solution?: string }>();

  const headingRegex =
    /\n[ \t]*(?:PHẦN\s+)?(?:ĐÁP\s*ÁN|ĐÁP\s*SỐ|HƯỚNG\s*DẪN\s*GIẢI|LỜI\s*GIẢI)(?:\s+(?:VÀ\s+)?(?:HƯỚNG\s*DẪN\s*GIẢI|ĐÁP\s*SỐ|ĐÁP\s*ÁN|CHI\s*TIẾT|THAM\s*KHẢO|CÁC\s*CHƯƠNG|CHƯƠNG\s*\d+))?[ \t]*:?[ \t]*\n/gi;

  let splitIndex = -1;
  let match: RegExpExecArray | null;
  while ((match = headingRegex.exec(text)) !== null) {
    if (match.index > text.length * 0.3) {
      const candidateSection = text.slice(match.index + match[0].length);
      const hasNumberedEntries =
        /(?:^|\n|\s)(?:Bài|Câu|BT)?\s*\d+(?:[.\-]\d+)*\s*[:.)\-–]\s*\S+/i.test(candidateSection);
      const hasMultipleChoiceOptions = /\n\s*A\.\s+.+\n\s*B\.\s+/i.test(candidateSection);
      if (hasNumberedEntries && !hasMultipleChoiceOptions) {
        splitIndex = match.index;
        break;
      }
    }
  }

  if (splitIndex === -1) {
    return { mainBody: text, answerMap };
  }

  const mainBody = text.slice(0, splitIndex).trim();
  const answerSection = text.slice(splitIndex).trim();

  // 1. Check compact MCQ answer table tokens like "1.A  2.B  3-C  1.1: D"
  const compactMcqRegex = /(?:^|[\s;])(\d+(?:[.\-]\d+)*)\s*[.:)\-–]\s*([A-D])(?=(?:[\s,;]|$))/g;
  let cm: RegExpExecArray | null;
  while ((cm = compactMcqRegex.exec(answerSection)) !== null) {
    const key = cm[1].replace(/-/g, '.');
    if (!answerMap.has(key)) {
      answerMap.set(key, { answer: cm[2].toUpperCase() });
    }
  }

  // 2. Multi-line or full answer/solution entries like "Bài 1.1:", "1.1.", "1-1:", "Câu 1:"
  const entryRegex =
    /(?:^|\n)\s*(?:Bài|Câu|BT|Đáp số|Đáp án)?\s*(\d+(?:[.\-]\d+)*)\s*[:.)\-–]\s*([^\n]+(?:\n(?!\s*(?:Bài|Câu|BT)?\s*\d+(?:[.\-]\d+)*\s*[:.)\-–])[^\n]+)*)/gi;

  let m: RegExpExecArray | null;
  while ((m = entryRegex.exec(answerSection)) !== null) {
    const key = m[1].trim().replace(/-/g, '.');
    const content = m[2].trim();
    const lines = content.split('\n').map((l) => l.trim()).filter(Boolean);
    const firstLine = lines[0] ?? content;

    const explicitAns = content.match(/(?:Đáp\s*(?:án|số)|ĐS|Kết quả)\s*[:\-–]\s*([^\n]+)/i);
    if (explicitAns) {
      answerMap.set(key, {
        answer: explicitAns[1].trim(),
        solution: content,
      });
    } else if (lines.length > 1) {
      answerMap.set(key, {
        answer: firstLine,
        solution: lines.join('\n'),
      });
    } else if (!answerMap.has(key) || firstLine.length > 1) {
      answerMap.set(key, { answer: firstLine });
    }
  }

  return { mainBody, answerMap };
}

/**
 * Parse multiple-choice options A, B, C, D even when multiple options appear on the same line.
 */
function parseMcqOptions(statementPart: string): {
  cleanStatement: string;
  options: QuestionOption[];
} {
  // Normalize "(A)" style to "A." for matching
  const normalized = statementPart.replace(/(?:^|\n|\s+)\(([A-D])\)\s+/g, '\n$1. ');

  const markerRegex = /(?:^|\n|[ \t]+)([A-D])\s*[.)]\s+/g;
  const markers: { label: string; start: number; contentStart: number }[] = [];
  let m: RegExpExecArray | null;

  while ((m = markerRegex.exec(normalized)) !== null) {
    markers.push({
      label: m[1].toUpperCase(),
      start: m.index,
      contentStart: m.index + m[0].length,
    });
  }

  // Find a valid A -> B (-> C -> D) sequence (prefer the last valid sequence in the block)
  let startIdx = -1;
  for (let i = 0; i < markers.length; i++) {
    if (markers[i].label === 'A') {
      const next = markers[i + 1];
      if (next && next.label === 'B') {
        startIdx = i;
      }
    }
  }

  if (startIdx === -1) {
    return { cleanStatement: statementPart, options: [] };
  }

  const validMarkers = markers.slice(startIdx);
  const options: QuestionOption[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < validMarkers.length; i++) {
    const cur = validMarkers[i];
    if (seen.has(cur.label)) continue;
    seen.add(cur.label);
    const nextStart = validMarkers[i + 1]?.start ?? normalized.length;
    const text = normalized.slice(cur.contentStart, nextStart).replace(/\s+/g, ' ').trim();
    if (text) {
      options.push({ label: cur.label, text });
    }
  }

  if (options.length < 2) {
    return { cleanStatement: statementPart, options: [] };
  }

  const cleanStatement = normalized.slice(0, validMarkers[0].start).trim();
  return { cleanStatement, options };
}

/**
 * Parse an uploaded Exercise Book or Past Exam into a faithful ExerciseBook + ExerciseQuestion[]
 * preserving exact chapter structure, problem numbers, verbatim statements, options, answers, and hints!
 */
export function parseExerciseBookLocal(params: {
  rawText: string;
  course: Course;
  documentId: string;
  documentTitle: string;
}): { book: ExerciseBook; questions: ExerciseQuestion[] } {
  const cleaned = cleanDocumentText(params.rawText);
  const { mainBody, answerMap } = extractTrailingAnswerMap(cleaned);

  const bookId = uid('book');
  const book: ExerciseBook = {
    id: bookId,
    courseId: params.course.id,
    documentId: params.documentId,
    title: params.documentTitle,
    subtitle: `Trích xuất nguyên văn từ tài liệu bạn tải lên · ${params.course.code}`,
    author: 'Tài liệu bạn tải lên',
    createdAt: Date.now(),
    isBuiltIn: false,
  };

  const rawLines = mainBody.split('\n');
  let currentChapter = 'Chương 1';
  const chapterNameByNumber = new Map<number, string>();

  const chapterHeaderRegex =
    /^(?:CHƯƠNG|Chương|PHẦN|Phần|CHỦ ĐỀ|Chủ đề|CHAPTER|UNIT)\s+([IVXLCDM]+|\d+)(?:[\s:.\-–]+(.*))?$/;

  // Pattern 1: Explicit keyword ("Bài 1.1", "Bài 1", "Câu 1", "BT 2", "Problem 1")
  const explicitQRegex =
    /^(Bài|Câu|BT|Bài tập|Problem|Question)\s+(\d+(?:[.\-]\d+)*)\s*[:.)\-–/]?\s*(.*)$/i;

  // Pattern 2: Chapter.Number or Chapter-Number ("1.1.", "1.1)", "1-1.", "2.15 Một vật...")
  const chapterDotQRegex = /^(\d{1,2}[.\-]\d{1,3})\s*(?:[.):\-–/]\s*|\s+)(.*)$/;
  const standaloneChapterDotRegex = /^(\d{1,2}[.\-]\d{1,3})\s*[.):\-–/]?$/;

  // Pattern 3: Plain sequential numbers ("1. Một vật...", "2. Một ô tô...", "3) Tính...")
  const plainNumberQRegex = /^(\d{1,3})\s*[.)]\s+(.+)$/;

  interface RawProblem {
    chapter: string;
    chapterNum?: number;
    number: string;
    key: string;
    isExplicit: boolean;
    lines: string[];
  }

  // First pass: check whether the document predominantly uses explicit/chapter.num style or plain "1. 2. 3."
  let explicitOrDotCount = 0;
  let plainSeqCount = 0;
  for (const rl of rawLines) {
    const l = rl.trim();
    if (!l || isTocLine(l) || isPageNumberLine(l)) continue;
    if (explicitQRegex.test(l) || chapterDotQRegex.test(l) || standaloneChapterDotRegex.test(l)) {
      explicitOrDotCount++;
    } else if (plainNumberQRegex.test(l)) {
      plainSeqCount++;
    }
  }
  const allowPlainNumbering = explicitOrDotCount < 3 && plainSeqCount >= 2;

  const rawProblems: RawProblem[] = [];
  let currentProb: RawProblem | null = null;
  let lastPlainNum = 0;

  for (let idx = 0; idx < rawLines.length; idx++) {
    const line = rawLines[idx].trim();

    if (!line) {
      if (currentProb) currentProb.lines.push('');
      continue;
    }

    if (isTocLine(line) || isPageNumberLine(line)) {
      continue;
    }

    // 1. Detect Chapter Heading (including 2-line headings like "CHƯƠNG 1\nĐỘNG HỌC CHẤT ĐIỂM")
    const isNumberedProblem = /^(?:Bài|Câu|BT)\s+\d+/i.test(line);
    const chapMatch = !isNumberedProblem ? line.match(chapterHeaderRegex) : null;
    if (chapMatch && line.length < 130) {
      if (currentProb) {
        rawProblems.push(currentProb);
        currentProb = null;
      }
      const rawNum = chapMatch[1];
      const numVal = /^\d+$/.test(rawNum) ? Number.parseInt(rawNum, 10) : romanToNumber(rawNum);
      let suffix = (chapMatch[2] || '').trim();

      // Peek next non-empty line if heading title is on the next line
      if (!suffix) {
        let peek = idx + 1;
        while (peek < rawLines.length && !rawLines[peek].trim()) peek++;
        const nextLine = rawLines[peek]?.trim() || '';
        if (
          nextLine &&
          nextLine.length <= 105 &&
          !isTocLine(nextLine) &&
          !explicitQRegex.test(nextLine) &&
          !chapterDotQRegex.test(nextLine) &&
          !standaloneChapterDotRegex.test(nextLine) &&
          !plainNumberQRegex.test(nextLine) &&
          !/^(?:MỤC LỤC|TÓM TẮT|BÀI TẬP|PHẦN\s+[A-Z])/i.test(nextLine)
        ) {
          suffix = nextLine;
          idx = peek;
        }
      }

      const labelPrefix = numVal ? `Chương ${numVal}` : `Chương ${rawNum}`;
      currentChapter = suffix ? `${labelPrefix}: ${suffix}` : labelPrefix;
      if (numVal) {
        chapterNameByNumber.set(numVal, currentChapter);
      }
      lastPlainNum = 0;
      continue;
    }

    // 2. Match Explicit Question ("Bài 1.1", "Câu 1", "Bài 2")
    const expMatch = line.match(explicitQRegex);
    if (expMatch) {
      const prefixRaw = expMatch[1];
      const numStr = expMatch[2];
      const rest = (expMatch[3] || '').trim();
      const leadChapMatch = numStr.match(/^(\d{1,2})[.\-]\d+/);
      const inferredChapNum = leadChapMatch ? Number.parseInt(leadChapMatch[1], 10) : undefined;

      if (currentProb) rawProblems.push(currentProb);
      const nicePrefix =
        prefixRaw.toLowerCase() === 'bt'
          ? 'Bài'
          : prefixRaw.charAt(0).toUpperCase() + prefixRaw.slice(1).toLowerCase();

      currentProb = {
        chapter: currentChapter,
        chapterNum: inferredChapNum,
        number: `${nicePrefix} ${numStr.replace(/-/g, '.')}`,
        key: normalizeQuestionKey(numStr),
        isExplicit: true,
        lines: rest ? [rest] : [],
      };
      continue;
    }

    // 3. Match "1.1." / "1-1." / standalone "1.1"
    const dotMatch = line.match(chapterDotQRegex) || line.match(standaloneChapterDotRegex);
    if (dotMatch) {
      const numStr = dotMatch[1];
      const rest = (dotMatch[2] || '').trim();
      const [chapPartStr, probPartStr] = numStr.split(/[.\-]/);
      const chapNum = Number.parseInt(chapPartStr, 10);
      const probNum = Number.parseInt(probPartStr, 10);

      // Guard against decimal measurements or years like "9.8 m/s", "2024.5", "0.5 kg"
      const looksLikeMeasurement =
        chapNum === 0 ||
        chapNum > 25 ||
        probNum === 0 ||
        /^(?:m\/s|kg|cm|mm|km|rad|mol|atm|Pa|Hz|V|A|N|J|W|K|°C|%)/i.test(rest);

      if (!looksLikeMeasurement) {
        if (currentProb) rawProblems.push(currentProb);
        currentProb = {
          chapter: currentChapter,
          chapterNum: chapNum,
          number: `Bài ${numStr.replace(/-/g, '.')}`,
          key: normalizeQuestionKey(numStr),
          isExplicit: false,
          lines: rest ? [rest] : [],
        };
        continue;
      }
    }

    // 4. Match Plain Sequential Numbers ("1. Một chất điểm...", "2. ...") when chapter uses plain numbering
    if (allowPlainNumbering) {
      const plainMatch = line.match(plainNumberQRegex);
      if (plainMatch) {
        const num = Number.parseInt(plainMatch[1], 10);
        const rest = plainMatch[2].trim();
        const isSequential = num === 1 || (num > lastPlainNum && num <= lastPlainNum + 3);
        const looksLikeQuestion = rest.length >= 18 || /[?=0-9]/.test(rest);
        if (isSequential && looksLikeQuestion) {
          if (currentProb) rawProblems.push(currentProb);
          lastPlainNum = num;
          currentProb = {
            chapter: currentChapter,
            number: `Câu ${num}`,
            key: String(num),
            isExplicit: false,
            lines: [rest],
          };
          continue;
        }
      }
    }

    if (currentProb) {
      currentProb.lines.push(line);
    }
  }

  if (currentProb) {
    rawProblems.push(currentProb);
  }

  const questions: ExerciseQuestion[] = [];

  for (let i = 0; i < rawProblems.length; i++) {
    const rp = rawProblems[i];
    const fullBlock = rp.lines.join('\n').trim();

    // Filter out tiny non-exercise headings like "1.1. Khái niệm vectơ vị trí" with no body
    if (fullBlock.length < 18) continue;
    if (
      !rp.isExplicit &&
      fullBlock.length < 55 &&
      !fullBlock.includes('\n') &&
      !/[?0-9=]|(?:tính|tìm|xác định|hãy|chứng minh|cho\s|một\s|hai\s|ba\s)/i.test(fullBlock)
    ) {
      continue;
    }

    // Resolve chapter name accurately (auto-group by X.Y prefix if heading was missing/image)
    let resolvedChapter = rp.chapter;
    if (rp.chapterNum) {
      const known = chapterNameByNumber.get(rp.chapterNum);
      if (known) {
        resolvedChapter = known;
      } else if (!new RegExp(`Chương\\s+${rp.chapterNum}\\b`, 'i').test(resolvedChapter)) {
        resolvedChapter = `Chương ${rp.chapterNum}`;
      }
    }

    let statementPart = fullBlock;
    let inlineAnswer = '';
    let inlineHint = '';
    let inlineSolution = '';

    const solutionSplit = statementPart.match(
      /(?:^|\n)\s*(?:Lời giải|Hướng dẫn giải|Bài giải|Giải)\s*[:.\-–]\s*([\s\S]+)$/i
    );
    if (solutionSplit && solutionSplit.index !== undefined) {
      inlineSolution = solutionSplit[1].trim();
      statementPart = statementPart.slice(0, solutionSplit.index).trim();
    }

    const hintSplit = statementPart.match(
      /(?:^|\n)\s*(?:Gợi ý|Hướng dẫn)\s*[:.\-–]\s*([\s\S]+?)(?=(?:\n\s*(?:Đáp số|Đáp án|ĐS|Kết quả)\s*[:.\-–])|$)/i
    );
    if (hintSplit && hintSplit.index !== undefined) {
      inlineHint = hintSplit[1].trim();
      statementPart = (
        statementPart.slice(0, hintSplit.index) +
        statementPart.slice(hintSplit.index + hintSplit[0].length)
      ).trim();
    }

    const ansSplit = statementPart.match(/(?:^|\n|\s)(?:Đáp\s*(?:số|án)|ĐS|Kết quả)\s*[:.\-–]\s*([^\n]+)/i);
    if (ansSplit && ansSplit.index !== undefined) {
      inlineAnswer = ansSplit[1].trim();
      statementPart = (
        statementPart.slice(0, ansSplit.index) +
        statementPart.slice(ansSplit.index + ansSplit[0].length)
      ).trim();
    }

    if (!inlineAnswer && inlineSolution) {
      const ansInSol = inlineSolution.match(/(?:Đáp\s*(?:số|án)|ĐS|Kết quả|Vậy)\s*[:.\-–]?\s*([^\n]+)/i);
      if (ansInSol) inlineAnswer = ansInSol[1].trim();
    }

    const mapped = answerMap.get(rp.key);
    const finalAnswerRaw = inlineAnswer || mapped?.answer || '';
    const finalSolutionRaw = inlineSolution || mapped?.solution || '';

    const { cleanStatement, options } = parseMcqOptions(statementPart);
    const isMCQ = options.length >= 2;

    let correctAnswer = finalAnswerRaw;
    if (isMCQ) {
      const letterMatch = finalAnswerRaw.match(/\b([A-D])\b/i);
      correctAnswer = letterMatch ? letterMatch[1].toUpperCase() : '';
    }
    if (!correctAnswer) {
      correctAnswer = 'Chưa có đáp án trong file (nhấn "AI giải" hoặc tự đối chiếu)';
    }

    const givenData = extractGivenData(cleanStatement);
    const unit = !isMCQ ? detectUnit(correctAnswer) : undefined;

    const subParts = (cleanStatement.match(/\b[a-d]\)/g) || []).length;
    const difficulty: DifficultyLevel =
      subParts >= 3 || cleanStatement.length > 360
        ? 'nang-cao'
        : subParts >= 2 || cleanStatement.length > 190
          ? 'trung-binh'
          : 'co-ban';

    const hints = generateTopicHints(cleanStatement, params.course, inlineHint || undefined);

    const solutionSteps: SolutionStep[] = [];
    if (finalSolutionRaw) {
      const solLines = finalSolutionRaw
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      solLines.forEach((sl, sIdx) => {
        solutionSteps.push({
          step: sIdx + 1,
          title:
            sIdx === 0
              ? 'Phân tích & Thiết lập'
              : sIdx === solLines.length - 1
                ? 'Kết luận'
                : `Bước ${sIdx + 1}`,
          content: sl,
        });
      });
    } else {
      solutionSteps.push(
        {
          step: 1,
          title: 'Phân tích đề & Tóm tắt dữ kiện',
          content:
            givenData.length > 0
              ? `Dữ kiện từ đề bài: ${givenData.join('; ')}. ${hints[0].content}`
              : hints[0].content,
        },
        {
          step: 2,
          title: 'Công thức áp dụng',
          content: hints[1].content,
        },
        {
          step: 3,
          title: 'Tính toán & Đáp số',
          content: finalAnswerRaw
            ? `Thay số theo hệ đơn vị chuẩn SI, đối chiếu với đáp số sách bài tập: **${finalAnswerRaw}**.`
            : `Tài liệu tải lên chưa kèm lời giải sẵn cho câu này. Bạn có thể giải theo 3 gợi ý trên hoặc nhập Gemini API Key ở mục Cài đặt rồi nhấn **"AI giải"** để giải chi tiết từng bước.`,
        }
      );
    }

    questions.push({
      id: uid('q'),
      bookId,
      courseId: params.course.id,
      chapter: resolvedChapter,
      number: rp.number,
      type: isMCQ ? 'multiple-choice' : 'calculation',
      difficulty,
      statement: cleanStatement,
      givenData: givenData.length > 0 ? givenData : undefined,
      options: isMCQ ? options : undefined,
      correctAnswer,
      unit,
      hints,
      solutionSteps,
      sourceRef: `${params.documentTitle} · ${resolvedChapter} · ${rp.number}`,
    });
  }

  return { book, questions };
}
