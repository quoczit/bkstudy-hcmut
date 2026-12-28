import React, { useMemo } from 'react';
import katex from 'katex';

interface MathTextProps {
  text: string;
  className?: string;
}

interface Token {
  type: 'text' | 'inline-math' | 'display-math' | 'bold' | 'code';
  value: string;
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  // Normalize \[...\] -> $$...$$ and \(...\) -> $...$ for KaTeX compatibility
  const normalized = input
    .replace(/\\\[([\s\S]+?)\\\]/g, (_m, inner) => `$$${inner}$$`)
    .replace(/\\\((.+?)\\\)/g, (_m, inner) => `$${inner}$`);
  // Match display math $$...$$, inline math $...$, bold **...**, inline code `...`
  const regex = /(\$\$[\s\S]+?\$\$|\$(?:\\.|[^$\n])+?\$|\*\*[^*\n]+?\*\*|`[^`\n]+?`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: normalized.slice(lastIndex, match.index) });
    }
    const raw = match[0];
    if (raw.startsWith('$$') && raw.endsWith('$$')) {
      tokens.push({ type: 'display-math', value: raw.slice(2, -2).trim() });
    } else if (raw.startsWith('$') && raw.endsWith('$')) {
      tokens.push({ type: 'inline-math', value: raw.slice(1, -1).trim() });
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push({ type: 'bold', value: raw.slice(2, -2) });
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push({ type: 'code', value: raw.slice(1, -1) });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < normalized.length) {
    tokens.push({ type: 'text', value: normalized.slice(lastIndex) });
  }

  return tokens;
}

function renderLatex(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      strict: false,
    });
  } catch {
    return latex;
  }
}

export const MathText: React.FC<MathTextProps> = ({ text, className = '' }) => {
  const tokens = useMemo(() => tokenize(text || ''), [text]);

  return (
    <span className={`whitespace-pre-line ${className}`}>
      {tokens.map((tok, i) => {
        if (tok.type === 'display-math') {
          return (
            <span
              key={i}
              className="block my-2 overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: renderLatex(tok.value, true) }}
            />
          );
        }
        if (tok.type === 'inline-math') {
          return (
            <span
              key={i}
              className="inline-block align-baseline mx-0.5"
              dangerouslySetInnerHTML={{ __html: renderLatex(tok.value, false) }}
            />
          );
        }
        if (tok.type === 'bold') {
          return (
            <strong key={i} className="font-semibold text-slate-900 dark:text-white">
              {tok.value}
            </strong>
          );
        }
        if (tok.type === 'code') {
          return (
            <code
              key={i}
              className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-blue-700 dark:text-sky-300 font-mono text-[0.88em] border border-slate-200 dark:border-slate-700"
            >
              {tok.value}
            </code>
          );
        }
        return <React.Fragment key={i}>{tok.value}</React.Fragment>;
      })}
    </span>
  );
};

export const FormulaBlock: React.FC<{ latex: string; className?: string }> = ({
  latex,
  className = '',
}) => {
  const html = useMemo(() => renderLatex(latex.replace(/^\$\$?|\$\$?$/g, '').trim(), true), [latex]);
  return (
    <div
      className={`overflow-x-auto py-1 ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
