import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Send, Sparkles, Trash2, User, ArrowRight } from 'lucide-react';
import type { InspectorTarget, StateFile, YearbookDigest } from '../types/gcff';
import { buildUniverseFacts } from '../utils/universeContext';

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  source?: 'gemini' | 'local' | 'local_fallback';
}

interface AiChatSectionProps {
  state: StateFile;
  digest: YearbookDigest;
  onInspect?: (target: InspectorTarget) => void;
  compact?: boolean;
}

const PRESET_PROMPTS = [
  'Who was the oldest ever player in universe history?',
  'Who has won the most Ballon d\'Or awards?',
  'Who is the all-time top goalscorer across all seasons?',
  'Which club has won the most Champions Cups and league titles?',
  'Who are the highest rated active wonderkids right now?',
  'What are the wildest records currently held in our universe?',
];

export function AiChatSection({
  state,
  digest,
  onInspect,
  compact = false,
}: AiChatSectionProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      role: 'model',
      text: `Hello! I'm your AI Football Desk Host & Universe Oracle. I have the entire historical archive of your football universe in memory (Season ${state.meta?.year || 2026}, ${state.history?.length || 0} seasons simulated).\n\nYou can ask me anything—from historical trivia like *"who was the oldest ever player"* or *"who won the most Ballon d'Ors"*, to scouting wonderkids and analyzing dynasty clubs!`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const universeFacts = useMemo(() => {
    return buildUniverseFacts(state, digest);
  }, [state, digest]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  const handleSend = async (customPrompt?: string) => {
    const textToSend = (customPrompt || input).trim();
    if (!textToSend || loading) return;

    const userMsg: ChatMessage = {
      id: `user_${Date.now()}`,
      role: 'user',
      text: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!customPrompt) setInput('');
    setLoading(true);

    try {
      const history = messages
        .filter((m) => m.id !== 'welcome')
        .map((m) => ({ role: m.role, text: m.text }));

      const response = await fetch('/api/universe-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: textToSend,
          history,
          context: universeFacts,
        }),
      });

      const data = await response.json();
      const replyText = data.reply || data.error || 'No response received from the oracle.';

      const botMsg: ChatMessage = {
        id: `bot_${Date.now()}`,
        role: 'model',
        text: replyText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        source: data.source,
      };

      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      const errorMsg: ChatMessage = {
        id: `err_${Date.now()}`,
        role: 'model',
        text: `Error communicating with AI Desk: ${err instanceof Error ? err.message : 'Unknown error'}. Please try asking again.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setMessages([
      {
        id: `reset_${Date.now()}`,
        role: 'model',
        text: `Conversation cleared. Ask me any question about your universe (e.g. oldest players, Ballon d'Or winners, club records, or wonderkids)!`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  };

  // Render text with basic markdown formatting (bold, bullet lines)
  const renderFormattedText = (text: string) => {
    const lines = text.split('\n');
    return (
      <div className="space-y-1.5 leading-relaxed">
        {lines.map((line, idx) => {
          if (!line.trim()) return <div key={idx} className="h-1" />;

          // Process markdown bold (**text**)
          const parts = line.split(/(\*\*.*?\*\*)/g);
          const parsedParts = parts.map((part, pIdx) => {
            if (part.startsWith('**') && part.endsWith('**')) {
              return (
                <strong key={pIdx} className="font-semibold text-slate-100">
                  {part.slice(2, -2)}
                </strong>
              );
            }
            if (part.startsWith('*') && part.endsWith('*')) {
              return (
                <em key={pIdx} className="italic text-slate-300">
                  {part.slice(1, -1)}
                </em>
              );
            }
            return part;
          });

          if (line.trim().startsWith('- ') || line.trim().startsWith('• ')) {
            return (
              <div key={idx} className="flex items-start gap-2 pl-2">
                <span className="text-amber-400 select-none">•</span>
                <span>{parsedParts}</span>
              </div>
            );
          }

          if (/^\d+\.\s/.test(line.trim())) {
            return (
              <div key={idx} className="flex items-start gap-2 pl-2 font-medium">
                <span>{parsedParts}</span>
              </div>
            );
          }

          return <p key={idx}>{parsedParts}</p>;
        })}
      </div>
    );
  };

  return (
    <div className={`flex flex-col rounded-lg border border-amber-400/25 bg-[#121824] ${compact ? 'h-[600px]' : 'min-h-[500px]'}`}>
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="rounded-md border border-amber-400/30 bg-amber-400/10 p-2 text-amber-400">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold text-slate-100 flex items-center gap-2">
              AI Football Historian &amp; Universe Oracle
              <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-mono text-amber-300 border border-amber-400/30">
                gemini-4-hydrogen
              </span>
            </h3>
            <p className="text-xs text-slate-400">
              Ask anything about all {state.history?.length || 0} seasons, {universeFacts.totalActivePlayers + universeFacts.totalRetiredPlayers} players, records &amp; dynasties
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClear}
          className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-slate-200 transition-colors"
          title="Clear chat history"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {/* Suggested Quick Prompts */}
      <div className="border-b border-white/5 bg-[#0B0F17]/50 px-5 py-2.5 overflow-x-auto scrollbar-thin">
        <div className="flex items-center gap-2 text-xs whitespace-nowrap">
          <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider shrink-0">
            Quick Ask:
          </span>
          {PRESET_PROMPTS.map((prompt, idx) => (
            <button
              key={idx}
              type="button"
              disabled={loading}
              onClick={() => handleSend(prompt)}
              className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#121824] px-3 py-1 text-[11px] text-slate-300 hover:border-amber-400 hover:text-amber-300 transition-colors shrink-0 disabled:opacity-50"
            >
              <span>{prompt}</span>
              <ArrowRight className="h-3 w-3 opacity-60" />
            </button>
          ))}
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {messages.map((m) => {
          const isUser = m.role === 'user';
          return (
            <div
              key={m.id}
              className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
            >
              <div
                className={`shrink-0 rounded-full p-2 text-xs ${
                  isUser
                    ? 'bg-amber-400 text-[#0B0F17]'
                    : 'bg-white/10 text-amber-400 border border-white/10'
                }`}
              >
                {isUser ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
              </div>

              <div
                className={`max-w-[85%] rounded-lg p-4 text-xs ${
                  isUser
                    ? 'bg-amber-400/15 border border-amber-400/30 text-slate-100'
                    : 'bg-[#0B0F17] border border-white/10 text-slate-200 shadow-lg'
                }`}
              >
                <div className="flex items-center justify-between gap-4 mb-1.5 text-[10px] text-slate-400 font-mono">
                  <span className="font-semibold text-slate-300">
                    {isUser ? 'You' : 'Universe Oracle'}
                  </span>
                  <span>{m.timestamp}</span>
                </div>
                {renderFormattedText(m.text)}
              </div>
            </div>
          );
        })}

        {loading && (
          <div className="flex items-start gap-3">
            <div className="shrink-0 rounded-full p-2 bg-white/10 text-amber-400 border border-white/10">
              <Bot className="h-3.5 w-3.5 animate-spin" />
            </div>
            <div className="rounded-lg bg-[#0B0F17] border border-white/10 p-4 text-xs text-slate-400 flex items-center gap-2">
              <span className="inline-block h-2 w-2 rounded-full bg-amber-400 animate-ping" />
              <span>Consulting universe historical archive...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Bar */}
      <div className="border-t border-white/10 bg-[#0B0F17] p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask anything... (e.g. 'who was the oldest ever player', 'top scorer', 'who is the wonderkid?')"
            disabled={loading}
            className="flex-1 rounded-md border border-white/15 bg-[#121824] px-4 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-4 py-2.5 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50 transition-colors shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
