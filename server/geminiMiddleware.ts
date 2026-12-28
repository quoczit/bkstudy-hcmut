import type { Plugin } from 'vite';
import { loadEnv } from 'vite';
import { GoogleGenAI } from '@google/genai';
import type { IncomingMessage, ServerResponse } from 'node:http';

const ALLOWED_MODELS = new Set([
  'gemini-helium',
  'gemini-4-neon',
  'gemini-3.5-flash-lite',
]);

function resolveModel(requested?: string, fallback = 'gemini-helium'): string {
  if (requested && ALLOWED_MODELS.has(requested)) return requested;
  return fallback;
}

interface AttachmentPayload {
  kind: 'image' | 'document';
  mimeType: string;
  data: string;
}

function buildInputParts(
  promptText: string,
  attachments?: AttachmentPayload[]
): Array<Record<string, unknown>> {
  const parts: Array<Record<string, unknown>> = [];
  if (Array.isArray(attachments)) {
    for (const att of attachments.slice(0, 6)) {
      if (!att?.data || !att?.mimeType) continue;
      parts.push({
        type: att.kind === 'document' ? 'document' : 'image',
        data: att.data,
        mime_type: att.mimeType,
      });
    }
  }
  parts.push({ type: 'text', text: promptText });
  return parts;
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    const MAX_BYTES = 25 * 1024 * 1024; // 25MB limit for PDFs/images

    req.on('data', (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BYTES) {
        reject(new Error('Tệp tải lên quá lớn (tối đa 25MB).'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? (JSON.parse(text) as Record<string, unknown>) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

export function geminiDevProxyPlugin(): Plugin {
  return {
    name: 'bkstudy-gemini-dev-proxy',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '');
      const apiKey = (env.GEMINI_API_KEY || process.env.GEMINI_API_KEY || '').trim();

      server.middlewares.use('/api/gemini', async (req, res, next) => {
        if (req.method !== 'POST') {
          if (req.method === 'OPTIONS') {
            res.statusCode = 204;
            res.end();
            return;
          }
          next();
          return;
        }

        if (!apiKey) {
          sendJson(res, 503, {
            error: 'Chưa cấu hình GEMINI_API_KEY trên máy chủ.',
          });
          return;
        }

        try {
          const body = await readJsonBody(req);
          const action = String(body.action || '');
          const ai = new GoogleGenAI({ apiKey });

          if (action === 'chat') {
            const prompt = String(body.prompt || '').trim();
            const attachments = body.attachments as AttachmentPayload[] | undefined;
            if (!prompt && (!attachments || attachments.length === 0)) {
              sendJson(res, 400, { error: 'Thiếu nội dung câu hỏi.' });
              return;
            }

            const model = resolveModel(
              typeof body.model === 'string' ? body.model : undefined,
              'gemini-helium'
            );
            const studentContext = String(body.studentContext || '').trim();
            const systemInstruction = [
              'Bạn là trợ lý học tập AI của BKStudy dành riêng cho sinh viên Trường Đại học Bách Khoa TP.HCM (HCMUT).',
              'Hãy trả lời bằng tiếng Việt rõ ràng, súc tích, chính xác về mặt học thuật.',
              'Khi giải bài tập Toán, Vật lý, Hóa học, Kỹ thuật: trình bày từng bước rõ ràng, dùng công thức LaTeX chuẩn với $...$ cho công thức cùng dòng và $$...$$ (trên dòng riêng) cho công thức khối.',
              'Không bịa dữ kiện; nếu ảnh đề bài bị mờ hãy chỉ rõ chỗ chưa rõ.',
              studentContext ? `Ngữ cảnh sinh viên: ${studentContext}` : '',
            ]
              .filter(Boolean)
              .join('\n');

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const interaction = await (ai.interactions.create as any)({
              model,
              system_instruction: systemInstruction,
              input: buildInputParts(
                prompt || 'Hãy đọc và giải bài tập trong tệp đính kèm.',
                attachments
              ),
              ...(body.previousInteractionId
                ? { previous_interaction_id: String(body.previousInteractionId) }
                : {}),
            });

            sendJson(res, 200, {
              text: interaction.output_text || '',
              interactionId: interaction.id || null,
              model,
            });
            return;
          }

          if (action === 'parse_transcript') {
            const attachments = body.attachments as AttachmentPayload[] | undefined;
            const rawText = String(body.rawText || '').trim();
            if ((!attachments || attachments.length === 0) && !rawText) {
              sendJson(res, 400, { error: 'Thiếu tệp bảng điểm để phân tích.' });
              return;
            }

            const model = resolveModel(
              typeof body.model === 'string' ? body.model : undefined,
              'gemini-helium'
            );
            const prompt = [
              'Hãy trích xuất toàn bộ các môn học từ bảng điểm ĐHBK TP.HCM (MyBK) trong ảnh/PDF đính kèm thành JSON.',
              'Quy tắc BẮT BUỘC:',
              '- Lấy ĐÚNG điểm tổng kết học phần thang 10 (score10, từ 0.0 đến 10.0), tuyệt đối KHÔNG nhầm với điểm thành phần (BT, BTL, GK, CK, TN).',
              '- Nếu môn có điểm ký hiệu đặc biệt (DT, MT, P, KD, RT, CH, VT, CT, BL, I, W) thì để score10 = null và ghi specialCode bằng mã in hoa đó.',
              "- semester: định dạng chuẩn VD 'Học kỳ 1 (2025-2026)' và semesterCode: 5 chữ số VD '20251' (năm bắt đầu + học kỳ 1/2/3). Nếu không thấy học kỳ thì dùng 'Bảng điểm chung' và '00000'.",
              '- courseCode: mã môn 6 ký tự chuẩn HCMUT viết hoa (VD: MT1003, PH1003, EE1007, CH1003, PE1009, MI1003).',
              '- credits: số nguyên tín chỉ (0..12).',
              "- Không đưa các dòng tổng kết học kỳ ('Số tín chỉ đăng ký', 'Điểm trung bình...') vào danh sách entries.",
              rawText ? `\nVăn bản bổ sung:\n${rawText.slice(0, 12000)}` : '',
            ].join('\n');

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const interaction = await (ai.interactions.create as any)({
              model,
              input: buildInputParts(prompt, attachments),
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: {
                  type: 'object',
                  properties: {
                    entries: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          semester: { type: 'string' },
                          semesterCode: { type: 'string' },
                          courseCode: { type: 'string' },
                          courseName: { type: 'string' },
                          credits: { type: 'number' },
                          score10: { type: ['number', 'null'] },
                          specialCode: { type: ['string', 'null'] },
                        },
                        required: [
                          'semester',
                          'semesterCode',
                          'courseCode',
                          'courseName',
                          'credits',
                          'score10',
                        ],
                      },
                    },
                  },
                  required: ['entries'],
                },
              },
            });

            const parsed = JSON.parse(interaction.output_text || '{"entries":[]}');
            sendJson(res, 200, { entries: parsed.entries || [], model });
            return;
          }

          if (action === 'analyze_document') {
            const mode = String(body.mode || 'both');
            const courseCode = String(body.courseCode || '').trim();
            const courseName = String(body.courseName || '').trim();
            const fileName = String(body.fileName || 'Tài liệu học tập').trim();
            const pageRangeLabel = String(body.pageRangeLabel || '').trim();
            const extraInstruction = String(body.extraInstruction || '').trim();
            const rawExtractedText = String(body.extractedText || '').trim();
            const attachments = body.attachments as AttachmentPayload[] | undefined;

            if ((!attachments || attachments.length === 0) && !rawExtractedText) {
              sendJson(res, 400, { error: 'Thiếu nội dung tài liệu để phân tích.' });
              return;
            }

            // Strip copyright notices / ISBN / legal lines that cause false-positive recitation blocks
            const sanitizeStudyText = (src: string): string => {
              const legalRe =
                /(all rights reserved|no part of this (book|publication|work)|copyright\s*©|©\s*\d{4}|isbn[\s:-]*[\dX-]+|library of congress|printed in the|pearson education|mcgraw[\s-]*hill|cengage learning|john wiley|springer nature|elsevier)/i;
              return src
                .split(/\r?\n/)
                .filter((ln) => !legalRe.test(ln))
                .join('\n')
                .replace(/\n{3,}/g, '\n\n')
                .trim();
            };

            // Sample evenly across large text instead of only taking first 45k chars (which is often preface/TOC)
            const sampleLargeText = (src: string, maxChars = 36000): string => {
              if (src.length <= maxChars) return src;
              const seg = Math.floor(maxChars / 3);
              const midStart = Math.floor((src.length - seg) / 2);
              return [
                src.slice(0, seg),
                '\n[... lược bớt phần giữa ...]\n',
                src.slice(midStart, midStart + seg),
                '\n[... lược bớt phần tiếp theo ...]\n',
                src.slice(-seg),
              ].join('');
            };

            // Distill raw textbook text into compact topic/heading/formula cues (zero verbatim prose)
            // Used automatically if Gemini returns 400 copyright/recitation!
            const distillToConceptOutline = (src: string): string => {
              const lines = src
                .split(/\r?\n/)
                .map((l) => l.trim())
                .filter((l) => l.length >= 3 && l.length <= 180);
              const picked: string[] = [];
              const signalRe =
                /^(chương|chapter|phần|part|bài|section|\d+(\.\d+)*\.?\s|[A-ZÀ-Ỹ][A-ZÀ-Ỹ0-9\s-]{4,}$|định nghĩa|định lý|tính chất|công thức|ví dụ|example|theorem|definition|formula|problem|exercise)|[=∫∑√±≤≥→⇒]/i;
              for (const ln of lines) {
                if (signalRe.test(ln) || picked.length < 30) {
                  picked.push(ln.slice(0, 140));
                }
                if (picked.join('\n').length >= 12000) break;
              }
              return picked.join('\n');
            };

            const extractedText = sampleLargeText(sanitizeStudyText(rawExtractedText), 36000);

            const model = resolveModel(
              typeof body.model === 'string' ? body.model : undefined,
              'gemini-helium'
            );

            const responseSchema = {
              type: 'object',
              properties: {
                title: { type: 'string' },
                summary: {
                  type: ['object', 'null'],
                  properties: {
                    overview: { type: 'string' },
                    chapters: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          chapterTitle: { type: 'string' },
                          overview: { type: 'string' },
                          keyConcepts: {
                            type: 'array',
                            items: {
                              type: 'object',
                              properties: {
                                term: { type: 'string' },
                                definition: { type: 'string' },
                              },
                              required: ['term', 'definition'],
                            },
                          },
                          formulas: {
                            type: 'array',
                            items: {
                              type: 'object',
                              properties: {
                                name: { type: 'string' },
                                latex: { type: 'string' },
                                variables: { type: 'string' },
                                note: { type: 'string' },
                              },
                              required: ['name', 'latex', 'variables'],
                            },
                          },
                          takeaways: { type: 'array', items: { type: 'string' } },
                          examTips: { type: 'array', items: { type: 'string' } },
                        },
                        required: [
                          'chapterTitle',
                          'overview',
                          'keyConcepts',
                          'formulas',
                          'takeaways',
                          'examTips',
                        ],
                      },
                    },
                  },
                  required: ['overview', 'chapters'],
                },
                exercises: {
                  type: ['object', 'null'],
                  properties: {
                    title: { type: 'string' },
                    chapters: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          chapterTitle: { type: 'string' },
                          questions: {
                            type: 'array',
                            items: {
                              type: 'object',
                              properties: {
                                number: { type: 'string' },
                                type: {
                                  type: 'string',
                                  enum: [
                                    'multiple-choice',
                                    'calculation',
                                    'short-answer',
                                  ],
                                },
                                difficulty: {
                                  type: 'string',
                                  enum: ['co-ban', 'trung-binh', 'nang-cao'],
                                },
                                statement: { type: 'string' },
                                options: {
                                  type: 'array',
                                  items: {
                                    type: 'object',
                                    properties: {
                                      label: { type: 'string' },
                                      text: { type: 'string' },
                                    },
                                    required: ['label', 'text'],
                                  },
                                },
                                correctAnswer: { type: 'string' },
                                unit: { type: 'string' },
                                hints: { type: 'array', items: { type: 'string' } },
                                solutionSteps: {
                                  type: 'array',
                                  items: {
                                    type: 'object',
                                    properties: {
                                      title: { type: 'string' },
                                      content: { type: 'string' },
                                      formula: { type: 'string' },
                                    },
                                    required: ['title', 'content'],
                                  },
                                },
                              },
                              required: [
                                'number',
                                'type',
                                'difficulty',
                                'statement',
                                'correctAnswer',
                                'hints',
                                'solutionSteps',
                              ],
                            },
                          },
                        },
                        required: ['chapterTitle', 'questions'],
                      },
                    },
                  },
                  required: ['title', 'chapters'],
                },
              },
              required: ['title'],
            };

            const buildStudyPrompt = (contentText: string, paraphraseStrictly: boolean) =>
              [
                `Hãy đóng vai giảng viên trợ giảng ĐHBK TP.HCM tổng hợp ghi chú ôn tập và biên soạn bộ câu hỏi tự luyện bằng tiếng Việt dựa trên chủ đề trong tài liệu "${fileName}"${pageRangeLabel ? ` (${pageRangeLabel})` : ''} cho môn ${courseCode ? `${courseCode} - ` : ''}${courseName || 'ĐHBK TP.HCM'}.`,
                `Chế độ yêu cầu: ${mode} ('summary' = tóm tắt kiến thức; 'exercises' = tạo bộ bài tập tự luyện; 'both' = cả hai).`,
                extraInstruction ? `Yêu cầu ưu tiên của sinh viên: ${extraInstruction}` : '',
                'QUY TẮC QUAN TRỌNG (tránh sao chép nguyên văn sách giáo khoa):',
                '- Diễn giải lại hoàn toàn bằng văn phong giảng dạy tiếng Việt dễ hiểu, cô đọng; KHÔNG chép lại nguyên văn đoạn dài từ sách gốc.',
                '- Dùng LaTeX chuẩn ($...$ cho inline, $$...$$ cho công thức khối) trong giải thích và dùng LaTeX thuần (không bọc $) trong trường `latex` / `formula`.',
                '- Với phần tóm tắt (`summary`): chia theo các chương/chủ đề chính có trong phạm vi tài liệu, nêu khái niệm cốt lõi, bảng công thức kèm giải thích đại lượng, ý chính cần nhớ và mẹo làm bài thi ĐHBK.',
                '- Với phần bài tập (`exercises`): biên soạn các câu hỏi ôn tập bám sát dạng bài và kiến thức từng chương (biến đổi số liệu và diễn đạt lại bằng tiếng Việt rõ ràng để sinh viên tự luyện; gồm cả trắc nghiệm và tính toán). MỖI câu phải có đáp án chuẩn xác, 2 gợi ý tăng dần và lời giải từng bước.',
                paraphraseStrictly
                  ? '- Lưu ý đặc biệt: Đây là giáo trình xuất bản có bản quyền, hãy CHỈ tổng hợp khung kiến thức bằng lời văn của riêng bạn và TỰ SÁNG TÁC số liệu/đề bài tập tương đương để minh họa, tuyệt đối không trích dẫn nguyên văn.'
                  : '',
                contentText
                  ? `\nGhi chú trích xuất từ tài liệu để tham khảo chủ đề & công thức:\n${contentText}`
                  : '',
              ]
                .filter(Boolean)
                .join('\n');

            const runAnalysisCall = async (
              promptText: string,
              atts?: AttachmentPayload[]
            ) => {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const interaction = await (ai.interactions.create as any)({
                model,
                input: buildInputParts(promptText, atts),
                response_format: {
                  type: 'text',
                  mime_type: 'application/json',
                  schema: responseSchema,
                },
              });
              return JSON.parse(interaction.output_text || '{}');
            };

            let parsed: Record<string, unknown>;
            let distilledFallbackUsed = false;

            try {
              parsed = await runAnalysisCall(
                buildStudyPrompt(extractedText, false),
                attachments
              );
            } catch (firstErr) {
              const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
              const isCopyrightBlock = /copyright|recitation|blocked/i.test(msg);
              if (!isCopyrightBlock) {
                throw firstErr;
              }
              // Automatic graceful retry: distill to concept/formula outline only (no verbatim prose / no copyrighted PDF binary)
              distilledFallbackUsed = true;
              const outlineOnly = rawExtractedText
                ? distillToConceptOutline(sanitizeStudyText(rawExtractedText))
                : `Chủ đề tài liệu: ${fileName} ${pageRangeLabel} — Môn ${courseCode} ${courseName}.`;
              parsed = await runAnalysisCall(
                buildStudyPrompt(outlineOnly, true),
                undefined
              );
            }

            sendJson(res, 200, {
              result: parsed,
              model,
              distilledFallbackUsed,
            });
            return;
          }

          if (action === 'gpa_advisor') {
            const model = resolveModel(
              typeof body.model === 'string' ? body.model : undefined,
              'gemini-helium'
            );
            const payloadText = JSON.stringify(body.context || {}, null, 2);
            const prompt = [
              'Bạn là cố vấn học tập ĐHBK TP.HCM (HCMUT) am hiểu Quy chế học vụ QĐ 2931 & 2933/QĐ-ĐHBK (thang 4 với A+/A=4.0, B+=3.5, B=3.0, C+=2.5, C=2.0, D+=1.5, D=1.0, F=0.0; học cải thiện lấy điểm cao nhất; học lại môn F > 5% tổng TC giảm bậc tốt nghiệp Giỏi/Xuất sắc).',
              'Dựa trên dữ liệu thực tế của sinh viên dưới đây (ngành học, bảng điểm hiện tại, môn còn lại trong CTĐT, lịch học hiện tại và mục tiêu GPA thang 4), hãy phân tích chi tiết và đề xuất kế hoạch học tập tối ưu bằng tiếng Việt:',
              payloadText,
            ].join('\n\n');

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const interaction = await (ai.interactions.create as any)({
              model,
              input: prompt,
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: {
                  type: 'object',
                  properties: {
                    headline: { type: 'string' },
                    diagnosis: { type: 'string' },
                    feasibilityNote: { type: 'string' },
                    retakeRecommendations: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          courseCode: { type: 'string' },
                          courseName: { type: 'string' },
                          currentScore10: { type: 'number' },
                          currentLetter: { type: 'string' },
                          credits: { type: 'number' },
                          priority: {
                            type: 'string',
                            enum: ['cao', 'trung-binh', 'thap'],
                          },
                          reason: { type: 'string' },
                          expectedGpaGain: { type: 'string' },
                        },
                        required: [
                          'courseCode',
                          'courseName',
                          'currentScore10',
                          'currentLetter',
                          'credits',
                          'priority',
                          'reason',
                          'expectedGpaGain',
                        ],
                      },
                    },
                    nextSemesterPlan: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          semesterLabel: { type: 'string' },
                          recommendedCredits: { type: 'number' },
                          focus: { type: 'string' },
                          courses: {
                            type: 'array',
                            items: {
                              type: 'object',
                              properties: {
                                courseCode: { type: 'string' },
                                courseName: { type: 'string' },
                                credits: { type: 'number' },
                                reason: { type: 'string' },
                              },
                              required: ['courseCode', 'courseName', 'credits', 'reason'],
                            },
                          },
                        },
                        required: [
                          'semesterLabel',
                          'recommendedCredits',
                          'focus',
                          'courses',
                        ],
                      },
                    },
                    studyStrategies: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          title: { type: 'string' },
                          detail: { type: 'string' },
                        },
                        required: ['title', 'detail'],
                      },
                    },
                  },
                  required: [
                    'headline',
                    'diagnosis',
                    'feasibilityNote',
                    'retakeRecommendations',
                    'nextSemesterPlan',
                    'studyStrategies',
                  ],
                },
              },
            });

            const parsed = JSON.parse(interaction.output_text || '{}');
            sendJson(res, 200, { report: parsed, model });
            return;
          }

          if (action === 'thesis_assist') {
            const task = String(body.task || 'draft_section');
            const model = resolveModel(
              typeof body.model === 'string' ? body.model : undefined,
              'gemini-helium'
            );
            const titleVi = String(body.titleVi || '').trim();
            const titleEn = String(body.titleEn || '').trim();
            const majorName = String(body.majorName || '').trim();
            const facultyName = String(body.facultyName || '').trim();
            const sectionTitle = String(body.sectionTitle || '').trim();
            const currentContent = String(body.currentContent || '').trim();
            const extraInstruction = String(body.extraInstruction || '').trim();
            const allSectionsSummary = String(body.allSectionsSummary || '').trim();

            if (task === 'outline') {
              const prompt = [
                `Hãy lập dàn ý chi tiết chuẩn Luận văn Tốt nghiệp ĐHBK TP.HCM (${facultyName} - Ngành ${majorName}) cho đề tài:`,
                `Tên tiếng Việt: ${titleVi || '(chưa đặt tên)'}`,
                titleEn ? `Tên tiếng Anh: ${titleEn}` : '',
                extraInstruction ? `Mô tả / Yêu cầu bổ sung: ${extraInstruction}` : '',
                'Trả về JSON gồm danh sách các chương (Chương 1..5 và Tóm tắt Việt-Anh) với dàn ý chi tiết từng mục 1.1, 1.2, 2.1... viết bằng văn phong học thuật kỹ thuật Bách Khoa.',
              ]
                .filter(Boolean)
                .join('\n');

              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const interaction = await (ai.interactions.create as any)({
                model,
                input: prompt,
                response_format: {
                  type: 'text',
                  mime_type: 'application/json',
                  schema: {
                    type: 'object',
                    properties: {
                      suggestedTitleEn: { type: 'string' },
                      sections: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            id: { type: 'string' },
                            title: { type: 'string' },
                            content: { type: 'string' },
                          },
                          required: ['id', 'title', 'content'],
                        },
                      },
                    },
                    required: ['sections'],
                  },
                },
              });

              const parsed = JSON.parse(interaction.output_text || '{"sections":[]}');
              sendJson(res, 200, { result: parsed, model });
              return;
            }

            if (task === 'review') {
              const prompt = [
                `Đóng vai Giảng viên phản biện Hội đồng chấm Luận văn Tốt nghiệp ĐHBK TP.HCM (${facultyName} - ${majorName}).`,
                `Đề tài: ${titleVi || '(chưa đặt tên)'}`,
                'Hãy chấm điểm tham khảo (thang 10), nhận xét tổng quan, chỉ ra điểm mạnh, điểm cần chỉnh sửa về học thuật/hình thức, và liệt kê 5-6 câu hỏi phản biện sắc bén có thể gặp khi bảo vệ trước hội đồng.',
                `Nội dung bản thảo hiện tại:\n${allSectionsSummary.slice(0, 35000)}`,
              ].join('\n\n');

              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const interaction = await (ai.interactions.create as any)({
                model,
                input: prompt,
                response_format: {
                  type: 'text',
                  mime_type: 'application/json',
                  schema: {
                    type: 'object',
                    properties: {
                      overallScore10: { type: 'number' },
                      summary: { type: 'string' },
                      strengths: { type: 'array', items: { type: 'string' } },
                      improvements: { type: 'array', items: { type: 'string' } },
                      defenseQuestions: { type: 'array', items: { type: 'string' } },
                    },
                    required: [
                      'overallScore10',
                      'summary',
                      'strengths',
                      'improvements',
                      'defenseQuestions',
                    ],
                  },
                },
              });

              const parsed = JSON.parse(interaction.output_text || '{}');
              sendJson(res, 200, { review: parsed, model });
              return;
            }

            // Text generation tasks: draft_section, polish_section, references
            const taskPrompts: Record<string, string> = {
              draft_section: [
                `Viết nội dung bản nháp học thuật chuẩn Luận văn Tốt nghiệp ĐHBK TP.HCM cho mục "${sectionTitle}".`,
                `Đề tài: "${titleVi}"${titleEn ? ` (${titleEn})` : ''}. Khoa/Ngành: ${facultyName} - ${majorName}.`,
                currentContent
                  ? `Ghi chú / Dàn ý hiện có trong mục này:\n${currentContent}`
                  : '',
                extraInstruction ? `Yêu cầu cụ thể của sinh viên: ${extraInstruction}` : '',
                'Viết trực tiếp nội dung sạch để dán vào quyển luận văn (không mở đầu xã giao kiểu "Dưới đây là..."), chia tiểu mục đánh số rõ ràng (1.1, 1.2...), văn phong khoa học khách quan, không bịa đặt số liệu đo thực nghiệm giả (nếu cần số liệu thực nghiệm hãy ghi rõ [Điền số liệu đo thực tế]).',
              ]
                .filter(Boolean)
                .join('\n\n'),
              polish_section: [
                `Hãy biên tập và chuẩn hóa văn phong học thuật chuẩn Luận văn Tốt nghiệp ĐHBK TP.HCM cho đoạn văn dưới đây thuộc mục "${sectionTitle}" (đề tài: "${titleVi}").`,
                'Yêu cầu: giữ nguyên 100% ý nghĩa kỹ thuật và số liệu gốc, sửa lỗi diễn đạt lủng củng/khẩu ngữ thành văn phong khoa học khách quan, mạch lạc. Trả về trực tiếp bản đã chỉnh sửa (không lời mở đầu thừa).',
                extraInstruction ? `Ghi chú thêm: ${extraInstruction}` : '',
                `Bản gốc:\n${currentContent}`,
              ]
                .filter(Boolean)
                .join('\n\n'),
              references: [
                `Gợi ý 8–10 tài liệu tham khảo uy tín (sách giáo trình chuẩn, tiêu chuẩn kỹ thuật, bài báo IEEE/Springer/Elsevier kinh điển) phù hợp cho Luận văn Tốt nghiệp ĐHBK TP.HCM ngành ${majorName} với đề tài "${titleVi}".`,
                'Trình bày đúng định dạng trích dẫn IEEE đánh số [1], [2]... và ghi chú rõ từng tài liệu dùng cho chương nào. Tránh bịa đặt DOI/số trang không chắc chắn (ghi rõ nguồn/sách tiêu chuẩn để sinh viên tra cứu).',
                extraInstruction ? `Yêu cầu thêm: ${extraInstruction}` : '',
              ]
                .filter(Boolean)
                .join('\n\n'),
            };

            const prompt = taskPrompts[task] || taskPrompts.draft_section;

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const interaction = await (ai.interactions.create as any)({
              model,
              input: prompt,
            });

            sendJson(res, 200, {
              text: interaction.output_text || '',
              model,
            });
            return;
          }

          if (action === 'btl_assist') {
            const task = String(body.task || 'draft_section');
            const model = resolveModel(
              typeof body.model === 'string' ? body.model : undefined,
              'gemini-helium'
            );
            const courseCode = String(body.courseCode || '').trim();
            const courseName = String(body.courseName || '').trim();
            const topicTitle = String(body.topicTitle || '').trim();
            const facultyName = String(body.facultyName || '').trim();
            const sectionTitle = String(body.sectionTitle || '').trim();
            const currentContent = String(body.currentContent || '').trim();
            const extraInstruction = String(body.extraInstruction || '').trim();
            const allSectionsSummary = String(body.allSectionsSummary || '').trim();
            const memberCount = Number(body.memberCount || 5);

            const tone = String(body.tone || 'academic');
            const length = String(body.length || 'medium');
            const simTool = String(body.simTool || 'none').trim();

            const toneDesc: Record<string, string> = {
              academic: 'Chuẩn học thuật Bách khoa (trang trọng, khách quan, mạch lạc, dùng ngôi thứ ba hoặc "nhóm tác giả")',
              technical: 'Kỹ thuật chuyên sâu (giàu công thức toán học LaTeX, phân tích tham số, đánh giá sai số & điều kiện biên)',
              concise: 'Súc tích trực diện (đi thẳng trọng tâm, rõ ràng dễ đọc, tránh diễn giải rườm rà)',
            };
            const lengthDesc: Record<string, string> = {
              short: 'Ngắn gọn (~250–350 từ)',
              medium: 'Tiêu chuẩn (~500–650 từ)',
              detailed: 'Chi tiết chuyên sâu (~850–1200 từ)',
            };
            const styleGuide = [
              `- Phong cách viết: ${toneDesc[tone] || toneDesc.academic}.`,
              `- Độ dài mục tiêu: ${lengthDesc[length] || lengthDesc.medium}.`,
              simTool && simTool !== 'none'
                ? `- Công cụ / ngôn ngữ mô phỏng sử dụng trong BTL: ${simTool} (khi đưa mã nguồn hãy bọc trong \`\`\`...\`\`\` sạch đẹp).`
                : '',
            ]
              .filter(Boolean)
              .join('\n');

            if (task === 'outline') {
              const prompt = [
                `Lập dàn ý chuẩn Báo cáo Bài tập lớn ĐHBK TP.HCM (format 4 chương La Mã: CHƯƠNG I. MỞ ĐẦU, CHƯƠNG II. CƠ SỞ LÝ THUYẾT, CHƯƠNG III. MÔ PHỎNG / TRIỂN KHAI VÀ PHÂN TÍCH BÀI TOÁN, CHƯƠNG IV. KẾT LUẬN, kèm Tóm tắt bài báo cáo và TÀI LIỆU THAM KHẢO chuẩn IEEE).`,
                `Môn học: ${courseCode ? `${courseCode} - ` : ''}${courseName || 'Môn học ĐHBK'}. Khoa: ${facultyName}.`,
                `Đề tài BTL: ${topicTitle || '(chưa đặt tên)'}. Số thành viên nhóm: ${memberCount}.`,
                styleGuide,
                extraInstruction ? `Yêu cầu thêm của sinh viên: ${extraInstruction}` : '',
                'Trả về JSON gồm `sections` (các mục: tom-tat, chuong-1, chuong-2, chuong-3, chuong-4, tai-lieu-tham-khao) với các đề mục 1., 1.1., 1.2. rõ ràng, có gợi ý vị trí chèn Hình X.Y, Bảng X.Y và khung Mã nguồn nếu phù hợp; kèm `suggestedTasks` phân công đều cho các thành viên.',
              ]
                .filter(Boolean)
                .join('\n');

              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const interaction = await (ai.interactions.create as any)({
                model,
                input: prompt,
                response_format: {
                  type: 'text',
                  mime_type: 'application/json',
                  schema: {
                    type: 'object',
                    properties: {
                      sections: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            id: { type: 'string' },
                            title: { type: 'string' },
                            content: { type: 'string' },
                          },
                          required: ['id', 'title', 'content'],
                        },
                      },
                      suggestedTasks: {
                        type: 'array',
                        items: { type: 'string' },
                      },
                    },
                    required: ['sections'],
                  },
                },
              });

              const parsed = JSON.parse(interaction.output_text || '{"sections":[]}');
              sendJson(res, 200, { result: parsed, model });
              return;
            }

            if (task === 'review_btl') {
              const prompt = [
                `Đóng vai Giảng viên hướng dẫn (GVHD) khó tính nhưng tận tâm tại ĐHBK TP.HCM (${facultyName}) đang chấm điểm Báo cáo Bài tập lớn môn ${courseCode ? `${courseCode} - ` : ''}${courseName}.`,
                `Đề tài: ${topicTitle || '(chưa đặt tên)'}.`,
                'Hãy đánh giá khách quan toàn bộ bản thảo BTL hiện tại: chấm điểm dự kiến (thang 10, VD: 8.2), nhận xét tổng quan, 3–4 điểm mạnh, 4–5 điểm cần bổ sung/chỉnh sửa cụ thể (cả nội dung chuyên môn lẫn hình thức trình bày chuẩn BK), và 5 câu hỏi vấn đáp sắc bén mà GVHD hay hỏi khi bảo vệ BTL.',
                `Nội dung bản thảo BTL:\n${allSectionsSummary.slice(0, 35000)}`,
              ].join('\n\n');

              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const interaction = await (ai.interactions.create as any)({
                model,
                input: prompt,
                response_format: {
                  type: 'text',
                  mime_type: 'application/json',
                  schema: {
                    type: 'object',
                    properties: {
                      score10: { type: 'number' },
                      summary: { type: 'string' },
                      strengths: { type: 'array', items: { type: 'string' } },
                      improvements: { type: 'array', items: { type: 'string' } },
                      defenseQuestions: { type: 'array', items: { type: 'string' } },
                    },
                    required: [
                      'score10',
                      'summary',
                      'strengths',
                      'improvements',
                      'defenseQuestions',
                    ],
                  },
                },
              });

              const parsed = JSON.parse(interaction.output_text || '{}');
              sendJson(res, 200, { review: parsed, model });
              return;
            }

            const prompts: Record<string, string> = {
              draft_section: [
                `Viết nội dung bản thảo chuẩn Báo cáo Bài tập lớn ĐHBK TP.HCM cho mục "${sectionTitle}".`,
                `Môn học: ${courseCode ? `${courseCode} - ` : ''}${courseName}. Đề tài: "${topicTitle}".`,
                styleGuide,
                currentContent ? `Dàn ý / nội dung hiện có:\n${currentContent}` : '',
                extraInstruction ? `Yêu cầu cụ thể của sinh viên: ${extraInstruction}` : '',
                'Trình bày mạch lạc theo cấu trúc đánh số 1., 1.1., 1.2., a), b); dùng công thức LaTeX ($...$ / $$...$$) khi cần, có thể kèm khung mã nguồn mẫu bọc ``` hoặc bảng tổng hợp. Trả về trực tiếp nội dung sạch không câu mở đầu xã giao.',
              ]
                .filter(Boolean)
                .join('\n\n'),
              expand_section: [
                `Hãy MỞ RỘNG & ĐÀO SÂU chuyên môn cho mục "${sectionTitle}" trong Báo cáo BTL ĐHBK TP.HCM (môn ${courseName}, đề tài "${topicTitle}").`,
                styleGuide,
                'Giữ nguyên ý chính và cấu trúc sẵn có, bổ sung thêm lập luận kỹ thuật, giải thích ý nghĩa vật lý/toán học của công thức, phân tích ưu nhược điểm hoặc nhận xét đánh giá sâu hơn. Trả về trực tiếp bản đã mở rộng.',
                extraInstruction ? `Yêu cầu thêm: ${extraInstruction}` : '',
                `Nội dung hiện tại:\n${currentContent}`,
              ]
                .filter(Boolean)
                .join('\n\n'),
              shorten_section: [
                `Hãy RÚT GỌN SÚC TÍCH mục "${sectionTitle}" trong Báo cáo BTL ĐHBK TP.HCM (môn ${courseName}, đề tài "${topicTitle}").`,
                'Loại bỏ câu chữ thừa thãi, lặp ý nhưng vẫn giữ trọn vẹn các số liệu, công thức quan trọng và mạch logic học thuật. Trả về trực tiếp bản đã rút gọn.',
                extraInstruction ? `Yêu cầu thêm: ${extraInstruction}` : '',
                `Nội dung hiện tại:\n${currentContent}`,
              ]
                .filter(Boolean)
                .join('\n\n'),
              add_example_code: [
                `Hãy tạo một VÍ DỤ TÍNH TOÁN MINH HỌA CHI TIẾT kèm ĐOẠN MÃ NGUỒN MÔ PHỎNG (${simTool && simTool !== 'none' ? simTool : 'MATLAB hoặc Python'}) phù hợp trực tiếp cho mục "${sectionTitle}" trong Báo cáo BTL môn ${courseCode} - ${courseName}, đề tài "${topicTitle}".`,
                'Trình bày gồm: (1) Thiết lập thông số đầu vào ví dụ, (2) Các bước giải/tính tay có công thức LaTeX ($...$ / $$...$$), (3) Mã nguồn chạy được có chú thích tiếng Việt đặt trong khối ```...```, và (4) Nhận xét kết quả đối chiếu. Trả về trực tiếp nội dung sạch để chèn vào báo cáo.',
                extraInstruction ? `Yêu cầu cụ thể: ${extraInstruction}` : '',
                currentContent ? `Ngữ cảnh mục hiện tại:\n${currentContent.slice(0, 3000)}` : '',
              ]
                .filter(Boolean)
                .join('\n\n'),
              polish_section: [
                `Chuẩn hóa văn phong học thuật chuẩn Báo cáo BTL ĐHBK TP.HCM cho mục "${sectionTitle}" (môn ${courseName}, đề tài "${topicTitle}").`,
                styleGuide,
                'Giữ nguyên mọi số liệu, công thức và mã nguồn gốc; chỉnh sửa ngữ pháp, liên kết đoạn và thuật ngữ chuyên ngành cho sắc nét. Trả về trực tiếp bản đã chỉnh sửa.',
                extraInstruction ? `Ghi chú thêm: ${extraInstruction}` : '',
                `Nội dung gốc:\n${currentContent}`,
              ]
                .filter(Boolean)
                .join('\n\n'),
              references: [
                `Gợi ý 6–8 tài liệu tham khảo chuẩn định dạng IEEE ([1], [2]...) cho Báo cáo Bài tập lớn môn ${courseCode} - ${courseName}, đề tài "${topicTitle}". Ưu tiên giáo trình ĐHBK / ĐHQG TP.HCM và sách/bài báo kinh điển; không bịa đặt DOI không chắc chắn.`,
                extraInstruction ? `Ghi chú thêm: ${extraInstruction}` : '',
              ]
                .filter(Boolean)
                .join('\n'),
            };

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const interaction = await (ai.interactions.create as any)({
              model,
              input: prompts[task] || prompts.draft_section,
            });
            sendJson(res, 200, { text: interaction.output_text || '', model });
            return;
          }

          if (action === 'slides_assist') {
            const task = String(body.task || 'generate_deck');
            const model = resolveModel(
              typeof body.model === 'string' ? body.model : undefined,
              'gemini-helium'
            );

            if (task === 'polish_slide') {
              const slideJson = JSON.stringify(body.slide || {});
              const extra = String(body.extraInstruction || '').trim();
              const editAction = String(body.editAction || 'shorten');

              const actionDirections: Record<string, string> = {
                shorten:
                  'RÚT GỌN & LÀM SẮC NÉT slide này (mỗi ý tối đa 1 dòng súc tích, dễ nhìn khi chiếu 16:9, giữ nguyên layout hiện tại).',
                expand:
                  'LÀM CHI TIẾT & SÂU SẮC HƠN nội dung slide này (bổ sung luận điểm kỹ thuật, số liệu hoặc ý diễn giải rõ hơn nhưng vẫn gọn gàng đúng khung 16:9, giữ nguyên layout).',
                restyle_layout:
                  'CHUYỂN ĐỔI SANG BỐ CỤC (layout) HCMUT TRỰC QUAN HƠN phù hợp nhất với nội dung slide này (VD: chuyển danh sách chữ sang "three-cards" 3 thẻ nổi bật, hoặc "table" bảng so sánh, hoặc "steps-flow" lưu đồ từng bước, hoặc "formula-bullets", hoặc "two-cards") và điền đầy đủ dữ liệu tương ứng với layout mới!',
                add_formula:
                  'BỔ SUNG CÔNG THỨC TOÁN HỌC (LaTeX thuần không bọc $ trong trường `formula`) và/hoặc VÍ DỤ SỐ LIỆU MINH HỌA rõ ràng cho slide này, giữ nguyên layout hiện tại.',
                write_script:
                  'GIỮ NGUYÊN nội dung chữ trên slide và VIẾT KỊCH BẢN LỜI THUYẾT TRÌNH TỰ NHIÊN dài khoảng 45–60 giây bằng tiếng Việt (xưng "em / nhóm em", có câu dẫn chuyển ý mượt mà như sinh viên Bách khoa đang báo cáo trước lớp) vào trường `speakerNotes`.',
              };

              const prompt = [
                `Nhiệm vụ chỉnh sửa 1 slide thuyết trình chuẩn ĐHBK TP.HCM: ${actionDirections[editAction] || actionDirections.shorten}`,
                extra ? `Yêu cầu cụ thể của sinh viên: ${extra}` : '',
                `Slide hiện tại (JSON):\n${slideJson}`,
              ]
                .filter(Boolean)
                .join('\n\n');

              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const interaction = await (ai.interactions.create as any)({
                model,
                input: prompt,
                response_format: {
                  type: 'text',
                  mime_type: 'application/json',
                  schema: {
                    type: 'object',
                    properties: {
                      layout: {
                        type: 'string',
                        enum: [
                          'cover',
                          'team',
                          'agenda',
                          'section-divider',
                          'two-cards',
                          'three-cards',
                          'table',
                          'steps-flow',
                          'code-split',
                          'formula-bullets',
                          'thank-you',
                        ],
                      },
                      title: { type: 'string' },
                      subtitle: { type: 'string' },
                      bullets: { type: 'array', items: { type: 'string' } },
                      formula: { type: 'string' },
                      callout: { type: 'string' },
                      cards: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            heading: { type: 'string' },
                            bullets: { type: 'array', items: { type: 'string' } },
                            formula: { type: 'string' },
                            highlight: { type: 'boolean' },
                          },
                          required: ['heading', 'bullets'],
                        },
                      },
                      tableHeaders: { type: 'array', items: { type: 'string' } },
                      tableRows: {
                        type: 'array',
                        items: { type: 'array', items: { type: 'string' } },
                      },
                      speakerNotes: { type: 'string' },
                    },
                    required: ['title'],
                  },
                },
              });

              const parsed = JSON.parse(interaction.output_text || '{}');
              sendJson(res, 200, { slide: parsed, model });
              return;
            }

            // Generate full HCMUT presentation slide deck (supports text outline AND uploaded BTL PDF/DOCX reports!)
            const topicTitle = String(body.topicTitle || '').trim();
            const subjectName = String(body.subjectName || '').trim();
            const targetCount = Math.max(8, Math.min(22, Number(body.slideCount || 14)));
            const sourceOutline = String(body.sourceOutline || '').trim();
            const fileName = String(body.fileName || '').trim();
            const extraInstruction = String(body.extraInstruction || '').trim();
            const style = String(body.style || 'academic');
            const density = String(body.density || 'balanced');
            const language = String(body.language || 'vi');
            const attachments = Array.isArray(body.attachments)
              ? (body.attachments as AttachmentPayload[])
              : undefined;

            const styleText: Record<string, string> = {
              academic: 'Học thuật chuẩn ĐHBK TP.HCM (cân bằng cơ sở lý thuyết, công thức, mô phỏng và bảng kết luận)',
              minimal: 'Tối giản hiện đại (cực ít chữ, nhấn mạnh từ khóa lớn, số liệu nổi bật, tập trung lời nói ở speakerNotes)',
              technical: 'Kỹ thuật / Code & Demo (ưu tiên lưu đồ steps-flow, 2 khung mã nguồn code-split, bảng thông số & đánh giá hiệu năng)',
            };
            const densityText: Record<string, string> = {
              concise: 'Siêu gọn (tối đa 2–3 gạch đầu dòng cực ngắn dưới 12 từ mỗi thẻ)',
              balanced: 'Cân bằng (3–4 ý súc tích dễ đọc khi chiếu phòng học)',
              detailed: 'Chi tiết (đầy đủ ý giải thích để sinh viên/GVHD có thể tự đọc hiểu trực tiếp trên slide)',
            };
            const langText: Record<string, string> = {
              vi: 'Tiếng Việt chuẩn học thuật.',
              bilingual: 'Tiếng Việt kết hợp giữ nguyên các thuật ngữ chuyên ngành tiếng Anh trong ngoặc (VD: Biến đổi Fourier nhanh (FFT)).',
              en: 'English (Academic Engineering Presentation for HCMUT OISP / Advanced Program — keep slide text in natural technical English; speakerNotes in Vietnamese or English).',
            };

            // Preserve both front-matter (cover/members/chapters 1-3) AND ending (results/conclusions) for long PDF reports
            let condensedSource = sourceOutline;
            if (condensedSource.length > 45000) {
              condensedSource = `${condensedSource.slice(0, 34000)}\n\n[... phần giữa báo cáo được rút gọn ...]\n\n${condensedSource.slice(-11000)}`;
            }

            const hasReportFile = Boolean(fileName || (attachments && attachments.length > 0));
            const prompt = [
              hasReportFile
                ? `Bạn nhận được một FILE BÁO CÁO BÀI TẬP LỚN ĐHBK TP.HCM (${fileName || 'PDF đính kèm'}). Hãy đọc kỹ toàn bộ báo cáo để trích xuất đầy đủ thông tin hành chính (tên đề tài, môn học, lớp – nhóm, GVHD, danh sách thành viên + MSSV + % đóng góp nếu có) VÀ tạo trọn bộ slide thuyết trình chuẩn ĐHBK TP.HCM (16:9) gồm khoảng ${targetCount} slide bám sát nội dung báo cáo.`
                : `Tạo bộ slide thuyết trình chuẩn ĐHBK TP.HCM (16:9) gồm khoảng ${targetCount} slide cho đề tài: "${topicTitle}" (Môn: ${subjectName || 'ĐHBK TP.HCM'}).`,
              `TÙY BIẾN THEO YÊU CẦU SINH VIÊN:`,
              `- Phong cách trình bày: ${styleText[style] || styleText.academic}`,
              `- Mật độ chữ trên slide: ${densityText[density] || densityText.balanced}`,
              `- Ngôn ngữ: ${langText[language] || langText.vi}`,
              topicTitle && hasReportFile ? `Gợi ý tên đề tài (ưu tiên lấy chính xác từ bìa báo cáo nếu có): ${topicTitle}` : '',
              subjectName && hasReportFile ? `Gợi ý môn học (ưu tiên lấy chính xác từ bìa báo cáo nếu có): ${subjectName}` : '',
              extraInstruction ? `Yêu cầu thêm của sinh viên: ${extraInstruction}` : '',
              condensedSource
                ? `NỘI DUNG BÁO CÁO BÀI TẬP LỚN NGUỒN:\n${condensedSource}`
                : '',
              'QUY TẮC BỐ CỤC CHUẨN BÁCH KHOA (bắt buộc đa dạng hóa các layout sau):',
              '- Trả về `metadata` trích xuất chính xác từ báo cáo (title, subjectName, classGroupLabel, advisorName, dateLabel, members gồm fullName, studentId, contributionPct). Nếu không thấy mục nào trong báo cáo thì bỏ qua trường đó.',
              '- Slide 1: layout="cover" (trang bìa — `title` là tên đề tài chuẩn, `subtitle` là tên môn học), Slide 2: layout="team" (danh sách nhóm, `chapterBadge`="0"), Slide 3: layout="agenda" (mục lục các chương đúng theo báo cáo trong `bullets`).',
              '- Giữa các chương lớn dùng layout="section-divider" (nền Navy đậm, `chapterBadge`="CHƯƠNG II"..., `title` ngắn gọn, `subtitle` mô tả 1 dòng).',
              '- Các slide nội dung xen kẽ thông minh: "two-cards" (2 thẻ song song + `formula` LaTeX nếu có), "three-cards" (3 thẻ song song với thẻ giữa `highlight: true` + `callout` tóm tắt tùy chọn), "table" (bảng số liệu/so sánh/kết quả thực nghiệm từ báo cáo + `callout` kết luận), "steps-flow" (lưu đồ 4–5 bước xử lý trong `cards` với bước 3-4 `highlight: true`), "code-split" (2 khung code trích đoạn cốt lõi nếu đề tài/báo cáo có lập trình/mô phỏng), "formula-bullets" (công thức LaTeX quan trọng ở trên + 3 ý giải thích đại lượng ở dưới).',
              '- Slide cuối: layout="thank-you" (`title`: "Cảm ơn Thầy và các bạn đã lắng nghe", `subtitle`: "Nhóm em xin nhận câu hỏi và góp ý").',
              '- Mọi slide nội dung phải có `sectionLabel` (VD: "1. MỞ ĐẦU", "2. CƠ SỞ LÝ THUYẾT", "3. MÔ PHỎNG & PHÂN TÍCH", "4. KẾT LUẬN") và `chapterBadge` ("1", "2", "3", "4").',
              '- Luôn viết kèm `speakerNotes` (2–3 câu lời nói tự nhiên để sinh viên tập thuyết trình).',
            ]
              .filter(Boolean)
              .join('\n');

            const inputPayload =
              attachments && attachments.length > 0
                ? buildInputParts(prompt, attachments)
                : prompt;

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const interaction = await (ai.interactions.create as any)({
              model,
              input: inputPayload,
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: {
                  type: 'object',
                  properties: {
                    metadata: {
                      type: 'object',
                      properties: {
                        title: { type: 'string' },
                        subjectName: { type: 'string' },
                        classGroupLabel: { type: 'string' },
                        advisorName: { type: 'string' },
                        dateLabel: { type: 'string' },
                        members: {
                          type: 'array',
                          items: {
                            type: 'object',
                            properties: {
                              fullName: { type: 'string' },
                              studentId: { type: 'string' },
                              contributionPct: { type: 'number' },
                            },
                            required: ['fullName', 'studentId'],
                          },
                        },
                      },
                    },
                    slides: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          layout: {
                            type: 'string',
                            enum: [
                              'cover',
                              'team',
                              'agenda',
                              'section-divider',
                              'two-cards',
                              'three-cards',
                              'table',
                              'steps-flow',
                              'code-split',
                              'formula-bullets',
                              'thank-you',
                            ],
                          },
                          sectionLabel: { type: 'string' },
                          chapterBadge: { type: 'string' },
                          title: { type: 'string' },
                          subtitle: { type: 'string' },
                          bullets: { type: 'array', items: { type: 'string' } },
                          formula: { type: 'string' },
                          callout: { type: 'string' },
                          cards: {
                            type: 'array',
                            items: {
                              type: 'object',
                              properties: {
                                heading: { type: 'string' },
                                bullets: { type: 'array', items: { type: 'string' } },
                                formula: { type: 'string' },
                                highlight: { type: 'boolean' },
                              },
                              required: ['heading', 'bullets'],
                            },
                          },
                          tableHeaders: { type: 'array', items: { type: 'string' } },
                          tableRows: {
                            type: 'array',
                            items: { type: 'array', items: { type: 'string' } },
                          },
                          speakerNotes: { type: 'string' },
                        },
                        required: ['layout', 'title'],
                      },
                    },
                  },
                  required: ['slides'],
                },
              },
            });

            const parsed = JSON.parse(interaction.output_text || '{"slides":[]}');
            sendJson(res, 200, {
              metadata: parsed.metadata || undefined,
              slides: parsed.slides || [],
              model,
            });
            return;
          }

          sendJson(res, 400, { error: `Unsupported action: ${action}` });
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Lỗi gọi Gemini API';
          sendJson(res, 500, { error: message });
        }
      });
    },
  };
}
