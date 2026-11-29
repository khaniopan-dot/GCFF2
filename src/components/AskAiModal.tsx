import { X } from 'lucide-react';
import type { AiChatMessage, InspectorTarget, StateFile, YearbookDigest } from '../types/gcff';
import { AiChatSection } from './AiChatSection';

interface AskAiModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: StateFile;
  digest: YearbookDigest;
  messages: AiChatMessage[];
  loading: boolean;
  loadingStatus?: string | null;
  onSendMessage: (prompt: string, isRetry?: boolean) => void;
  onClearChat: () => void;
  onInspect: (target: InspectorTarget) => void;
}

export function AskAiModal({
  isOpen,
  onClose,
  state,
  digest,
  messages,
  loading,
  loadingStatus,
  onSendMessage,
  onClearChat,
  onInspect,
}: AskAiModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-200"
    >
      <div className="relative flex w-full max-w-4xl flex-col rounded-xl border border-white/15 bg-[#0B0F17] shadow-2xl overflow-hidden max-h-[90vh]">
        {/* Header bar */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4 bg-[#121824]">
          <div>
            <h2 className="font-display text-base font-bold text-slate-100">
              GCFF Universe Oracle &amp; AI Historian Desk
            </h2>
            <p className="text-xs text-slate-400">
              Query all-time records, analyze player careers, or freely ask questions about any season.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-slate-200 transition-colors"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Chat body */}
        <div className="p-4 flex-1 overflow-hidden">
          <AiChatSection
            state={state}
            digest={digest}
            messages={messages}
            loading={loading}
            loadingStatus={loadingStatus}
            onSendMessage={onSendMessage}
            onClearChat={onClearChat}
            onInspect={(t) => {
              onClose();
              onInspect(t);
            }}
            compact={true}
          />
        </div>
      </div>
    </div>
  );
}
