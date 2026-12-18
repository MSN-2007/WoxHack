import { useState, useRef, useEffect } from 'react';
import { MessageSquare, X, Send, Loader2, Compass } from 'lucide-react';
import { api } from '../api';

interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
}

const ROLE_PROMPTS: Record<string, string[]> = {
  customer: [
    'Where is EM-PKG-0042?',
    'What was the last verified location of EM-PKG-0091?',
    'How do I verify my delivery with OTP?',
  ],
  company: [
    'Find the cheapest compatible vehicle for my shipment',
    'What reverse logistics opportunities are open?',
    'How much CO₂ and cost have we saved?',
  ],
  transporter: [
    'Find return cargo for TRK-102',
    'What should I do if TRK-309 breaks down?',
    'Which route stop is most profitable?',
  ],
};

export default function CargoPilotWidget({ role }: { role: string }) {
  const quickPrompts = ROLE_PROMPTS[role] || ROLE_PROMPTS.company;
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: 'assistant',
      text: 'Hello! I am CargoPilot — your intelligent logistics companion. Ask me about available trucks, return-load pooling, package tracking, misrouting alerts, or sustainability impact.',
    },
  ]);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;
    setInput('');
    const nextHistory: ChatMsg[] = [...messages, { role: 'user', text }];
    setMessages(nextHistory);
    setLoading(true);

    try {
      const res = await api.chatCargoPilot({
        message: text,
        role,
        history: nextHistory.slice(-6),
      });
      setMessages((prev) => [...prev, { role: 'assistant', text: res.reply }]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: err.message || 'Unable to reach CargoPilot right now.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Floating Launcher */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 z-40 cl-btn-primary px-4 py-3 text-xs shadow-md inline-flex items-center gap-2"
          aria-label="Open CargoPilot Assistant"
        >
          <MessageSquare className="w-4 h-4 text-[#B7C9A8]" />
          <span>CargoPilot</span>
          <span className="w-2 h-2 rounded-full bg-[#D77B55]" />
        </button>
      )}

      {/* Chat Drawer */}
      {open && (
        <div className="fixed bottom-5 right-5 z-50 w-[360px] max-w-[calc(100vw-2rem)] h-[520px] max-h-[calc(100vh-3rem)] bg-white border border-[#E3E1D8] rounded-[12px] shadow-xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 bg-[#173F35] text-[#F7F6F0] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#B7C9A8]" />
              <div>
                <div className="font-display font-bold text-sm leading-none">CargoPilot</div>
                <div className="text-[10px] text-[#B7C9A8] mt-0.5">
                  Your intelligent logistics companion
                </div>
              </div>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="p-1 rounded hover:bg-[#23584B] transition"
              aria-label="Close CargoPilot"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F7F6F0] text-xs">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] px-3 py-2.5 rounded-[8px] whitespace-pre-wrap leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[#173F35] text-white'
                      : 'bg-white text-[#202622] border border-[#E3E1D8]'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-[#5A635D] text-xs">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#173F35]" />
                Querying live CargoLoop data...
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Quick Prompts */}
          <div className="px-3 py-2 bg-white border-t border-[#E3E1D8] flex gap-1.5 overflow-x-auto">
            {quickPrompts.map((q) => (
              <button
                key={q}
                onClick={() => sendMessage(q)}
                className="shrink-0 px-2.5 py-1 rounded-[6px] bg-[#F7F6F0] border border-[#E3E1D8] text-[11px] text-[#202622] hover:border-[#173F35] transition"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-3 bg-white border-t border-[#E3E1D8] flex items-center gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask CargoPilot about trucks, routes, packages..."
              className="flex-1 px-3 py-2 text-xs rounded-[6px] border border-[#E3E1D8] bg-[#F7F6F0] focus:bg-white focus:outline-none focus:border-[#173F35]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="cl-btn-primary p-2 disabled:opacity-50"
              aria-label="Send message"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
