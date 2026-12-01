import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bot,
  ChevronDown,
  ChevronUp,
  List,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import type { AiChatMessage, InspectorTarget, StateFile, YearbookDigest } from '../types/gcff';
import { buildUniverseFacts } from '../utils/universeContext';

export type ChatMessage = AiChatMessage;

interface AiChatSectionProps {
  state: StateFile;
  digest: YearbookDigest;
  messages: AiChatMessage[];
  loading: boolean;
  loadingStatus?: string | null;
  onSendMessage: (prompt: string, isRetry?: boolean) => void;
  onClearChat: () => void;
  onInspect?: (target: InspectorTarget) => void;
  compact?: boolean;
}

const PRESET_PROMPTS = [
  'Who won the last World Cup and holds the Golden Ball?',
  'Show the FIFA World Rankings top 10 and confederation leaders.',
  'Who holds the all-time international caps and goals records?',
  'Who was the oldest ever player in universe history?',
  "Who has won the most Ballon d'Or awards?",
  'Who is the all-time top goalscorer across all seasons?',
  'Which club has won the most Champions Cups and league titles?',
  'Who are the highest rated active wonderkids right now?',
];

export function AiChatSection({
  state,
  digest,
  messages,
  loading,
  loadingStatus,
  onSendMessage,
  onClearChat,
  compact = false,
}: AiChatSectionProps) {
  const [input, setInput] = useState('');
  const [showQuestionIndex, setShowQuestionIndex] = useState(false);
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [showJumpLatest, setShowJumpLatest] = useState(false);
  const [activeQuestionCursor, setActiveQuestionCursor] = useState<number>(-1);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messageNodeRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const prevCountRef = useRef<number>(messages.length);
  const prevLoadingRef = useRef<boolean>(loading);

  const universeFacts = useMemo(() => {
    return buildUniverseFacts(state, digest);
  }, [state, digest]);

  const userQuestions = useMemo(
    () => messages.filter((m) => m.role === 'user'),
    [messages]
  );

  const scrollChatToTop = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollChatToBottom = (behavior: ScrollBehavior = 'smooth') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  };

  const scrollToMessage = (id: string) => {
    const container = scrollContainerRef.current;
    const node = messageNodeRefs.current[id];
    if (!container || !node) return;
    const containerRect = container.getBoundingClientRect();
    const nodeRect = node.getBoundingClientRect();
    const offset = nodeRect.top - containerRect.top + container.scrollTop - 12;
    container.scrollTo({ top: Math.max(0, offset), behavior: 'smooth' });
    setHighlightedId(id);
    setTimeout(() => {
      setHighlightedId((cur) => (cur === id ? null : cur));
    }, 1500);
  };

  const stepQuestion = (direction: 'prev' | 'next') => {
    if (userQuestions.length === 0) return;
    let nextIdx: number;
    if (activeQuestionCursor < 0 || activeQuestionCursor >= userQuestions.length) {
      nextIdx = direction === 'prev' ? userQuestions.length - 1 : 0;
    } else {
      nextIdx =
        direction === 'prev'
          ? Math.max(0, activeQuestionCursor - 1)
          : Math.min(userQuestions.length - 1, activeQuestionCursor + 1);
    }
    setActiveQuestionCursor(nextIdx);
    scrollToMessage(userQuestions[nextIdx].id);
  };

  // Only scroll INSIDE the chat container when new messages arrive or loading starts; never hijack outer page on mount!
  useEffect(() => {
    const countIncreased = messages.length > prevCountRef.current;
    const loadingStarted = loading && !prevLoadingRef.current;
    prevCountRef.current = messages.length;
    prevLoadingRef.current = loading;

    if (countIncreased || loadingStarted) {
      scrollChatToBottom('smooth');
    }
  }, [messages.length, loading]);

  // Keep cursor synced to latest question when new user question is sent
  useEffect(() => {
    if (userQuestions.length > 0) {
      setActiveQuestionCursor(userQuestions.length - 1);
    } else {
      setActiveQuestionCursor(-1);
    }
  }, [userQuestions.length]);

  const handleContainerScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowJumpLatest(distanceFromBottom > 120);
  };

  const handleSend = (customPrompt?: string, isRetry = false) => {
    const textToSend = (customPrompt || input).trim();
    if (!textToSend || loading) return;
    if (!customPrompt && !isRetry) setInput('');
    onSendMessage(textToSend, isRetry);
  };

  const toggleCollapseMessage = (id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderFormattedText = (text: string) => {
    const lines = text.split('\n');
    return (
      <div className="space-y-1.5 leading-relaxed">
        {lines.map((line, idx) => {
          if (!line.trim()) return <div key={idx} className="h-1" />;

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
    <div
      className={`flex flex-col rounded-lg border border-amber-400/25 bg-[#121824] overflow-hidden ${
        compact ? 'h-[600px]' : 'h-[620px]'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="rounded-md border border-amber-400/30 bg-amber-400/10 p-2 text-amber-400 shrink-0">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-sm font-bold text-slate-100 truncate">
              AI Football Historian &amp; Universe Oracle
            </h3>
            <p className="text-xs text-slate-400 truncate tabular-nums">
              {state.history?.length || 0} seasons ·{' '}
              {(universeFacts.totalActivePlayers + universeFacts.totalRetiredPlayers).toLocaleString()} players ·{' '}
              {messages.length} saved messages
            </p>
          </div>
        </div>

        {/* Navigation & Comfort Controls */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {userQuestions.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setShowQuestionIndex((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  showQuestionIndex
                    ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                    : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:text-white'
                }`}
                title="Browse all your questions in this conversation and jump straight to any reply"
              >
                <List className="h-3 w-3" />
                <span>Questions ({userQuestions.length})</span>
              </button>

              <div className="flex items-center rounded border border-white/10 bg-[#0B0F17] overflow-hidden">
                <button
                  type="button"
                  onClick={() => stepQuestion('prev')}
                  className="px-1.5 py-1 text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
                  title="Previous question"
                  aria-label="Jump to previous question"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => stepQuestion('next')}
                  className="border-l border-white/10 px-1.5 py-1 text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
                  title="Next question"
                  aria-label="Jump to next question"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </>
          )}

          <button
            type="button"
            onClick={scrollChatToTop}
            className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#0B0F17] px-2 py-1 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
            title="Scroll chat to top"
          >
            <ArrowUp className="h-3 w-3" />
            <span>Top</span>
          </button>

          <button
            type="button"
            onClick={() => scrollChatToBottom('smooth')}
            className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#0B0F17] px-2 py-1 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
            title="Scroll chat to latest message"
          >
            <ArrowDown className="h-3 w-3" />
            <span>Latest</span>
          </button>

          <button
            type="button"
            onClick={onClearChat}
            className="rounded border border-white/10 bg-[#0B0F17] p-1.5 text-slate-400 hover:bg-red-500/15 hover:text-red-300 transition-colors"
            title="Clear chat history"
            aria-label="Clear chat history"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Collapsible Question Jump Index */}
      {showQuestionIndex && userQuestions.length > 0 && (
        <div className="border-b border-white/10 bg-[#0B0F17] px-5 py-3 shrink-0">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold text-amber-400">
              Jump to Any Question ({userQuestions.length})
            </span>
            <button
              type="button"
              onClick={() => setShowQuestionIndex(false)}
              className="text-[11px] text-slate-400 hover:text-white"
            >
              Hide
            </button>
          </div>
          <div className="scroll-surface max-h-36 overflow-y-auto space-y-1 pr-1">
            {userQuestions.map((q, idx) => (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setActiveQuestionCursor(idx);
                  scrollToMessage(q.id);
                }}
                className="flex w-full items-center justify-between gap-3 rounded border border-white/5 bg-[#121824] px-3 py-1.5 text-left text-xs text-slate-200 hover:border-amber-400/40 hover:text-amber-300 transition-colors"
              >
                <span className="truncate">
                  <span className="mr-2 font-mono text-[11px] font-semibold text-amber-400 tabular-nums">
                    #{idx + 1}
                  </span>
                  {q.text}
                </span>
                <span className="font-mono text-[10px] text-slate-500 shrink-0 tabular-nums">
                  {q.timestamp}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Suggested Quick Prompts */}
      <div className="border-b border-white/5 bg-[#0B0F17]/50 px-5 py-2 overflow-x-auto shrink-0">
        <div className="flex items-center gap-2 text-xs whitespace-nowrap">
          <span className="text-[11px] font-mono text-slate-500 shrink-0">
            Quick Ask:
          </span>
          {PRESET_PROMPTS.map((prompt, idx) => (
            <button
              key={idx}
              type="button"
              disabled={loading}
              onClick={() => handleSend(prompt)}
              className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#121824] px-3 py-1 text-[11px] text-slate-300 hover:border-amber-400 hover:text-amber-300 transition-colors shrink-0 disabled:opacity-50"
            >
              <span>{prompt}</span>
              <ArrowRight className="h-3 w-3 opacity-60" />
            </button>
          ))}
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="relative flex-1 min-h-0">
        <div
          ref={scrollContainerRef}
          onScroll={handleContainerScroll}
          className="scroll-surface h-full overflow-y-auto p-5 space-y-4"
        >
          {messages.map((m) => {
            const isUser = m.role === 'user';
            const isLongBotReply =
              !isUser && !m.isError && (m.text.length > 650 || m.text.split('\n').length > 12);
            const isCollapsed = Boolean(collapsedIds[m.id]);
            const isHighlighted = highlightedId === m.id;

            return (
              <div
                key={m.id}
                ref={(el) => {
                  messageNodeRefs.current[m.id] = el;
                }}
                className={`flex items-start gap-3 transition-colors duration-300 rounded-lg ${
                  isUser ? 'flex-row-reverse' : 'flex-row'
                } ${isHighlighted ? 'ring-2 ring-amber-400/60 bg-amber-400/[0.04] p-1' : ''}`}
              >
                <div
                  className={`shrink-0 rounded-full p-2 text-xs ${
                    isUser
                      ? 'bg-amber-400 text-[#0B0F17]'
                      : m.isError
                      ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                      : 'bg-white/10 text-amber-400 border border-white/10'
                  }`}
                >
                  {isUser ? (
                    <User className="h-3.5 w-3.5" />
                  ) : m.isError ? (
                    <AlertTriangle className="h-3.5 w-3.5" />
                  ) : (
                    <Bot className="h-3.5 w-3.5" />
                  )}
                </div>

                <div
                  className={`max-w-[85%] rounded-lg p-4 text-xs ${
                    isUser
                      ? 'bg-amber-400/15 border border-amber-400/30 text-slate-100'
                      : m.isError
                      ? 'bg-red-950/40 border border-red-500/40 text-red-200 shadow-lg'
                      : 'bg-[#0B0F17] border border-white/10 text-slate-200 shadow-lg'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4 mb-1.5 text-[10px] text-slate-400 font-mono">
                    <span className={`font-semibold ${m.isError ? 'text-red-300' : 'text-slate-300'}`}>
                      {isUser ? 'You' : m.isError ? 'AI Desk Error' : 'Universe Oracle'}
                    </span>
                    <div className="flex items-center gap-2.5">
                      {isLongBotReply && (
                        <button
                          type="button"
                          onClick={() => toggleCollapseMessage(m.id)}
                          className="inline-flex items-center gap-1 text-[10px] font-sans font-medium text-amber-400 hover:text-amber-300"
                        >
                          {isCollapsed ? (
                            <>
                              <Maximize2 className="h-3 w-3" />
                              <span>Expand</span>
                            </>
                          ) : (
                            <>
                              <Minimize2 className="h-3 w-3" />
                              <span>Collapse</span>
                            </>
                          )}
                        </button>
                      )}
                      <span className="tabular-nums">{m.timestamp}</span>
                    </div>
                  </div>

                  {isCollapsed ? (
                    <p className="text-slate-400 italic leading-relaxed">
                      {m.text.slice(0, 140).replace(/\n+/g, ' ')}...
                    </p>
                  ) : (
                    renderFormattedText(m.text)
                  )}

                  {m.isError && m.retryPrompt && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleSend(m.retryPrompt, true)}
                      className="mt-3 inline-flex items-center gap-1.5 rounded border border-red-400/40 bg-red-500/15 px-2.5 py-1 text-[11px] font-medium text-red-200 hover:bg-red-500/25 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Retry
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {loading && (
            <div className="flex items-start gap-3">
              <div className="shrink-0 rounded-full p-2 bg-white/10 text-amber-400 border border-white/10">
                <Bot className="h-3.5 w-3.5" />
              </div>
              <div className="rounded-lg bg-[#0B0F17] border border-white/10 p-4 text-xs text-slate-300 flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400 shrink-0" />
                <span>{loadingStatus || 'Consulting universe archive...'}</span>
              </div>
            </div>
          )}
        </div>

        {showJumpLatest && (
          <button
            type="button"
            onClick={() => scrollChatToBottom('smooth')}
            className="absolute bottom-3 right-4 z-10 inline-flex items-center gap-1.5 rounded-md border border-amber-400/40 bg-[#121824]/95 px-3 py-1.5 text-[11px] font-semibold text-amber-300 shadow-lg hover:bg-amber-400 hover:text-[#0B0F17] transition-colors"
          >
            <ArrowDown className="h-3 w-3" />
            <span>Jump to Latest</span>
          </button>
        )}
      </div>

      {/* Input Bar */}
      <div className="border-t border-white/10 bg-[#0B0F17] p-4 shrink-0">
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
