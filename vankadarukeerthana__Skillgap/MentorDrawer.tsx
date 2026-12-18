import React, { useEffect, useRef, useState } from 'react';
import { X, Send, Trash2, AlertCircle } from 'lucide-react';
import { AntiToyProjectCard, ChatMessage, GapAnalysisResult } from '../types';

interface MentorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  targetRole: string;
  syllabusText: string;
  analysis: GapAnalysisResult;
  antiToyProjects: AntiToyProjectCard[];
  checklistProgress: number;
  completedTaskCount: number;
  totalTaskCount: number;
  queuedPrompt: string | null;
  onClearQueuedPrompt: () => void;
}

const STARTER_PROMPTS = [
  'Critique my syllabus against these job postings',
  'How do I explain my Anti-Toy project in an interview?',
  'Give me a 30-minute daily study schedule for Week 1',
];

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedMessage({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={i} className="h-1" />;
        }
        if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
          return (
            <div key={i} className="pt-1 text-xs font-semibold text-slate-900">
              {renderInlineBold(trimmed.replace(/^#{2,3}\s+/, ''))}
            </div>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span aria-hidden="true" className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-400" />
              <span>{renderInlineBold(trimmed.slice(2))}</span>
            </div>
          );
        }
        return <p key={i}>{renderInlineBold(trimmed)}</p>;
      })}
    </div>
  );
}

export const MentorDrawer: React.FC<MentorDrawerProps> = ({
  isOpen,
  onClose,
  targetRole,
  syllabusText,
  analysis,
  antiToyProjects,
  checklistProgress,
  completedTaskCount,
  totalTaskCount,
  queuedPrompt,
  onClearQueuedPrompt,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  const sendMessage = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isStreaming) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: Date.now(),
    };

    const assistantId = `a-${Date.now() + 1}`;
    const placeholderMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      timestamp: Date.now() + 1,
    };

    const historySnapshot = [...messages];
    setMessages((prev) => [...prev, userMsg, placeholderMsg]);
    setInput('');
    setIsStreaming(true);

    try {
      const response = await fetch('/api/advisor-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: historySnapshot.map((m) => ({ role: m.role, content: m.content })),
          context: {
            targetRole: targetRole || 'All Roles',
            matchingJobCount: analysis.matchingJobCount,
            readinessScore: analysis.readinessScore,
            coveredTopics: analysis.coveredTopics,
            missingSkills: analysis.missingSkills,
            lagAlerts: analysis.lagAlerts,
            antiToyProjects,
            checklistProgress,
            completedTaskCount,
            totalTaskCount,
            syllabusText,
          },
        }),
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(
          errBody.error || `Request failed with status ${response.status}`
        );
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('Streaming response body unavailable.');
      }

      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() || '';

        for (const chunk of chunks) {
          const line = chunk.trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          const event = JSON.parse(jsonStr);
          if (event.type === 'delta' && event.text) {
            accumulated += event.text;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: accumulated } : m
              )
            );
          } else if (event.type === 'error') {
            throw new Error(event.error || 'Advisor stream error.');
          }
        }
      }

      if (!accumulated) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: 'No response text was returned. Please try again.',
                  error: true,
                }
              : m
          )
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Unable to reach AI Career Mentor.';
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: msg, error: true }
            : m
        )
      );
    } finally {
      setIsStreaming(false);
    }
  };

  useEffect(() => {
    if (isOpen && queuedPrompt) {
      sendMessage(queuedPrompt);
      onClearQueuedPrompt();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, queuedPrompt]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="AI Career & Syllabus Mentor"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/25 transition-opacity"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 flex h-full w-full flex-col border-l border-slate-200 bg-white sm:w-[460px]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 truncate">
              AI Career & Syllabus Mentor
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 truncate font-mono tabular-nums">
              {targetRole || 'All Roles'} · {analysis.readinessScore}% Ready ·{' '}
              {analysis.missingSkills.length} Gaps · {checklistProgress}% Prep
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                title="Clear conversation"
                aria-label="Clear conversation"
                className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close mentor drawer"
              className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Starter Prompt Chips */}
        <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3">
          <div className="text-[11px] font-semibold text-slate-500">
            One-click grounded prompts
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {STARTER_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isStreaming}
                onClick={() => sendMessage(prompt)}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-900 disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        {/* Message List */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {messages.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 text-xs leading-relaxed text-slate-600">
              <p className="font-semibold text-slate-900">
                Grounded in your live workspace
              </p>
              <p className="mt-1">
                Every message automatically receives your target role ({targetRole || 'All Roles'}), pasted syllabus, top missing skills (
                {analysis.missingSkills
                  .slice(0, 3)
                  .map((s) => s.keyword)
                  .join(', ') || 'none'}
                ), and 4-week checklist progress ({completedTaskCount}/{totalTaskCount} tasks).
              </p>
              <p className="mt-2">
                Choose a prompt above or ask a specific question below.
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[92%] rounded-lg px-4 py-3 ${
                    msg.role === 'user'
                      ? 'bg-blue-700 text-white text-sm'
                      : msg.error
                        ? 'border border-red-200 bg-red-50/70 text-red-900'
                        : 'border border-slate-200 bg-slate-50/60 text-slate-800'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p className="text-sm leading-relaxed">{msg.content}</p>
                  ) : msg.error ? (
                    <div className="flex items-start gap-2 text-xs">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                      <span>{msg.content}</span>
                    </div>
                  ) : msg.content ? (
                    <FormattedMessage content={msg.content} />
                  ) : (
                    <span className="text-xs text-slate-500">Thinking...</span>
                  )}
                </div>
              </div>
            ))
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="border-t border-slate-200 bg-white p-4"
        >
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage(input);
                }
              }}
              placeholder="Ask about syllabus gaps, Anti-Toy architecture, or interview prep..."
              className="flex-1 resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || isStreaming}
              aria-label="Send message"
              className="inline-flex h-[42px] items-center justify-center rounded-lg bg-blue-700 px-3.5 text-white transition-colors hover:bg-blue-800 disabled:opacity-50 shrink-0"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
};
