import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  FileText,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import type { Course, StudentUser } from '../types';
import type { EffectiveMajorContext } from '../data/hcmutCurriculum';
import {
  askGeminiTutor,
  fileToAiAttachment,
  type AiAttachment,
  type GeminiModelChoice,
} from '../utils/aiClient';
import { MathText } from './MathText';

interface AssistantViewProps {
  user: StudentUser;
  majorContext: EffectiveMajorContext;
  courses: Course[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  attachments?: { fileName: string; kind: 'image' | 'document'; previewUrl?: string }[];
  modelUsed?: string;
  timestamp: number;
}

export const AssistantView: React.FC<AssistantViewProps> = ({
  user,
  majorContext,
  courses,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [model, setModel] = useState<GeminiModelChoice>('gemini-helium');
  const [previousInteractionId, setPreviousInteractionId] = useState<string | null>(null);
  const [pendingFiles, setPendingFiles] = useState<
    { id: string; file: File; previewUrl?: string; kind: 'image' | 'document' }[]
  >([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const studentContext = useMemo(() => {
    const sampleCourses = courses
      .slice(0, 12)
      .map((c) => `${c.code} ${c.name}`)
      .join(', ');
    return `Sinh viên ${user.fullName}, khóa ${user.cohort}, ${majorContext.facultyName}, ngành ${majorContext.majorName}. Một số môn trong CTĐT: ${sampleCourses}.`;
  }, [user, majorContext, courses]);

  const quickPrompts = useMemo(() => {
    const firstCourse = courses.find((c) => !c.elective)?.name || 'Giải tích 1';
    return [
      `Tóm tắt các định lý và công thức cốt lõi cần nhớ của môn ${firstCourse}`,
      'Giải thích bản chất trực quan của tích phân đường và ứng dụng trong Vật lý',
      'Hướng dẫn từng bước cách giải phương trình vi phân cấp 2 hệ số hằng',
      'Cho tôi 3 câu hỏi tự kiểm tra kiến thức kèm đáp án và gợi ý',
    ];
  }, [courses]);

  const addFiles = (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList).slice(0, 4);
    const next = incoming
      .filter((f) => {
        const lower = f.name.toLowerCase();
        return (
          f.type.startsWith('image/') ||
          f.type === 'application/pdf' ||
          /\.(pdf|png|jpe?g|webp)$/.test(lower)
        );
      })
      .map((file) => {
        const isPdf =
          file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        return {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          file,
          kind: (isPdf ? 'document' : 'image') as 'image' | 'document',
          previewUrl: isPdf ? undefined : URL.createObjectURL(file),
        };
      });

    if (next.length > 0) {
      setPendingFiles((prev) => [...prev, ...next].slice(0, 4));
      setError(null);
    }
  };

  const removePendingFile = (id: string) => {
    setPendingFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (const item of Array.from(items)) {
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      addFiles(files);
    }
  };

  const handleResetChat = () => {
    setMessages([]);
    setPreviousInteractionId(null);
    setError(null);
    pendingFiles.forEach((f) => {
      if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
    });
    setPendingFiles([]);
  };

  const handleSend = async (overridePrompt?: string) => {
    const promptText = (overridePrompt ?? input).trim();
    if ((!promptText && pendingFiles.length === 0) || sending) return;

    setError(null);
    setSending(true);

    const filesToSend = [...pendingFiles];
    if (!overridePrompt) setInput('');
    setPendingFiles([]);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: promptText || 'Giải giúp mình bài tập trong tệp đính kèm.',
      attachments: filesToSend.map((f) => ({
        fileName: f.file.name,
        kind: f.kind,
        previewUrl: f.previewUrl,
      })),
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);

    try {
      const aiAttachments: AiAttachment[] = await Promise.all(
        filesToSend.map((f) => fileToAiAttachment(f.file))
      );

      const res = await askGeminiTutor({
        prompt: promptText,
        model,
        previousInteractionId,
        attachments: aiAttachments,
        studentContext,
      });

      if (res.interactionId) {
        setPreviousInteractionId(res.interactionId);
      }

      const aiMsg: ChatMessage = {
        id: `m-${Date.now()}`,
        role: 'model',
        text: res.text || 'Mình chưa nhận được phản hồi từ Gemini. Bạn thử gửi lại nhé.',
        modelUsed: res.model,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể kết nối Gemini lúc này.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-7rem)] lg:h-[calc(100vh-4.5rem)] max-w-4xl mx-auto">
      {/* Clean Header */}
      <header className="pb-4 border-b border-neutral-200/80 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1C1B18] dark:text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#0B4EA2] dark:text-sky-400" />
            Trợ lý AI
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Hỏi đáp học thuật, giải bài tập từng bước (hỗ trợ dán ảnh đề bài / PDF & hiển thị công thức KaTeX).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={model}
            onChange={(e) => setModel(e.target.value as GeminiModelChoice)}
            className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs font-medium text-neutral-700 dark:text-neutral-200 cursor-pointer"
          >
            <option value="gemini-helium">Gemini Helium (Tiêu chuẩn)</option>
            <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash-Lite (Siêu nhanh)</option>
          </select>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleResetChat}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Đoạn chat mới
            </button>
          )}
        </div>
      </header>

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto py-5 space-y-5 pr-1">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-6">
            <div className="space-y-2 max-w-md">
              <div className="w-11 h-11 rounded-2xl bg-[#0B4EA2]/10 dark:bg-sky-500/10 text-[#0B4EA2] dark:text-sky-400 flex items-center justify-center mx-auto">
                <Sparkles className="w-5 h-5" />
              </div>
              <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                Bạn đang cần giải bài hay ôn môn nào?
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                Gõ câu hỏi, bấm biểu tượng kẹp giấy để đính kèm ảnh/PDF đề bài, hoặc nhấn{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 font-mono">
                  Ctrl+V
                </kbd>{' '}
                dán thẳng ảnh chụp bài tập vào khung chat.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-2xl">
              {quickPrompts.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void handleSend(q)}
                  className="text-left p-3.5 rounded-xl border border-neutral-200/80 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-[#0B4EA2]/60 text-xs text-neutral-700 dark:text-neutral-200 leading-relaxed transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] sm:max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#0B4EA2] text-white'
                    : 'bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 text-neutral-800 dark:text-neutral-100'
                }`}
              >
                {msg.attachments && msg.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-2.5">
                    {msg.attachments.map((att, idx) =>
                      att.previewUrl ? (
                        <img
                          key={idx}
                          src={att.previewUrl}
                          alt={att.fileName}
                          className="max-h-40 rounded-lg border border-white/20 object-contain bg-black/10"
                        />
                      ) : (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/15 text-xs"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span className="truncate max-w-[180px]">{att.fileName}</span>
                        </span>
                      )
                    )}
                  </div>
                )}

                {msg.role === 'user' ? (
                  <div className="whitespace-pre-wrap">{msg.text}</div>
                ) : (
                  <div className="space-y-1.5">
                    <MathText text={msg.text} className="text-[13.5px] leading-relaxed" />
                    {msg.modelUsed && (
                      <div className="pt-1.5 text-[10.5px] text-neutral-400 font-mono">
                        {msg.modelUsed}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {sending && (
          <div className="flex justify-start">
            <div className="rounded-2xl px-4 py-3 bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 text-xs text-neutral-500 inline-flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B4EA2]" />
              Gemini đang suy nghĩ và giải bài...
            </div>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="pt-3 border-t border-neutral-200/80 dark:border-neutral-800 shrink-0 space-y-2">
        {pendingFiles.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {pendingFiles.map((f) => (
              <div
                key={f.id}
                className="inline-flex items-center gap-2 pl-2 pr-1.5 py-1 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-xs text-neutral-700 dark:text-neutral-200"
              >
                {f.kind === 'image' ? (
                  <ImageIcon className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-[#0B4EA2] dark:text-sky-400" />
                )}
                <span className="max-w-[160px] truncate">{f.file.name}</span>
                <button
                  type="button"
                  onClick={() => removePendingFile(f.id)}
                  className="p-0.5 text-neutral-400 hover:text-rose-600 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-end gap-2 bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 p-2 focus-within:border-[#0B4EA2] transition-colors">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,image/png,image/jpeg,image/webp"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) addFiles(e.target.files);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-2 rounded-xl text-neutral-500 hover:text-[#0B4EA2] hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer shrink-0"
            title="Đính kèm ảnh đề bài hoặc file PDF"
          >
            <Paperclip className="w-4 h-4" />
          </button>

          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onPaste={handlePaste}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder="Nhập câu hỏi hoặc dán ảnh đề bài (Ctrl+V)..."
            className="flex-1 resize-none bg-transparent py-2 px-1 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none max-h-36"
          />

          <button
            type="button"
            disabled={sending || (!input.trim() && pendingFiles.length === 0)}
            onClick={() => void handleSend()}
            className="p-2 rounded-xl bg-[#0B4EA2] hover:bg-[#093f85] disabled:opacity-40 text-white transition-colors cursor-pointer shrink-0"
            title="Gửi câu hỏi"
          >
            {sending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
