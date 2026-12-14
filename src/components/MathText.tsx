import React, { useMemo } from 'react';
import katex from 'katex';

interface MathTextProps {
  text?: string | null;
  className?: string;
}

type Segment =
  | { type: 'text'; value: string }
  | { type: 'inline-math'; value: string }
  | { type: 'display-math'; value: string }
  | { type: 'code-block'; value: string };

function parseSegments(input: string): Segment[] {
  const segments: Segment[] = [];
  const tokenRegex = /(```[\s\S]*?```|\$\$[\s\S]*?\$\$|\$(?!\s)(?:\\.|[^$\n])+?\$(?!\d))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: input.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith('```') && token.endsWith('```')) {
      const stripped = token.replace(/^```[a-zA-Z0-9_-]*\n?/, '').replace(/```$/, '');
      segments.push({ type: 'code-block', value: stripped });
    } else if (token.startsWith('$$') && token.endsWith('$$')) {
      segments.push({ type: 'display-math', value: token.slice(2, -2).trim() });
    } else if (token.startsWith('$') && token.endsWith('$')) {
      segments.push({ type: 'inline-math', value: token.slice(1, -1).trim() });
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < input.length) {
    segments.push({ type: 'text', value: input.slice(lastIndex) });
  }
  return segments;
}

export const MathText: React.FC<MathTextProps> = ({ text, className = '' }) => {
  const safeText = text ?? '';
  const segments = useMemo(() => parseSegments(safeText), [safeText]);

  return (
    <span className={`whitespace-pre-wrap break-words leading-relaxed ${className}`}>
      {segments.map((seg, index) => {
        if (seg.type === 'text') {
          return <React.Fragment key={index}>{seg.value}</React.Fragment>;
        }
        if (seg.type === 'code-block') {
          return (
            <pre
              key={index}
              className="my-2 overflow-x-auto rounded-lg border border-[#2A1F42] bg-[#0F0B19] p-3 font-mono text-xs text-[#C4B5FD]"
            >
              <code>{seg.value}</code>
            </pre>
          );
        }

        const displayMode = seg.type === 'display-math';
        try {
          const html = katex.renderToString(seg.value, {
            displayMode,
            throwOnError: false,
            strict: false,
            trust: false,
            maxExpand: 100,
            maxSize: 20,
          });
          return displayMode ? (
            <span
              key={index}
              className="block my-2 overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          ) : (
            <span key={index} dangerouslySetInnerHTML={{ __html: html }} />
          );
        } catch {
          return (
            <code key={index} className="font-mono text-[#C4B5FD]">
              {seg.value}
            </code>
          );
        }
      })}
    </span>
  );
};
