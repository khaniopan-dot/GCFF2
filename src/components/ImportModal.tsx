import { useState, type DragEvent } from 'react';
import { Upload, X } from 'lucide-react';

interface ImportModalProps {
  open: boolean;
  hasActiveSave: boolean;
  activeSaveName: string;
  isWorking: boolean;
  onClose: () => void;
  onImport: (
    stateFile: File,
    matchesFile: File | null,
    targetMode: 'active' | 'new',
    newSaveName: string
  ) => void;
}

export function ImportModal({
  open,
  hasActiveSave,
  activeSaveName,
  isWorking,
  onClose,
  onImport,
}: ImportModalProps) {
  const [stateFile, setStateFile] = useState<File | null>(null);
  const [matchesFile, setMatchesFile] = useState<File | null>(null);
  const [targetMode, setTargetMode] = useState<'active' | 'new'>(hasActiveSave ? 'active' : 'new');
  const [newSaveName, setNewSaveName] = useState('Imported Colab Save');
  const [dragActive, setDragActive] = useState(false);

  if (!open) return null;

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files).filter((f) => f.name.endsWith('.json'));
    for (const f of files) {
      if (f.name.includes('matches')) setMatchesFile(f);
      else setStateFile(f);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-lg rounded-lg border border-white/15 bg-[#121824] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Import Colab JSON State
          </h2>
          <button
            type="button"
            disabled={isWorking}
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`rounded-lg border border-dashed p-5 text-center transition-colors ${
              dragActive ? 'border-amber-400 bg-amber-400/5' : 'border-white/15 bg-[#0B0F17]/60'
            }`}
          >
            <Upload className="mx-auto h-5 w-5 text-slate-400" />
            <p className="mt-2 text-slate-300">
              Drop <span className="font-mono text-slate-100">state_YYYY.json</span> and optionally{' '}
              <span className="font-mono text-slate-100">db_matches_YYYY.json</span>
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2.5">
              <label className="cursor-pointer rounded-md border border-white/15 bg-white/[0.05] px-3 py-1.5 font-medium text-slate-200 hover:bg-white/[0.1]">
                {stateFile ? `State: ${stateFile.name}` : 'Choose state_YYYY.json'}
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => setStateFile(e.target.files?.[0] || null)}
                />
              </label>
              <label className="cursor-pointer rounded-md border border-white/15 bg-white/[0.05] px-3 py-1.5 font-medium text-slate-300 hover:bg-white/[0.1]">
                {matchesFile ? `Matches: ${matchesFile.name}` : 'Attach db_matches (Optional)'}
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => setMatchesFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>

          {hasActiveSave && (
            <div className="space-y-2">
              <div className="font-medium text-slate-300">Import Destination</div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setTargetMode('active')}
                  className={`flex-1 rounded-md border px-3 py-2 text-left ${
                    targetMode === 'active'
                      ? 'border-amber-400 bg-amber-400/10 text-slate-100'
                      : 'border-white/10 bg-[#0B0F17] text-slate-400'
                  }`}
                >
                  <div className="font-semibold">Add Season to Current Universe</div>
                  <div className="truncate text-[11px] opacity-80">{activeSaveName}</div>
                </button>
                <button
                  type="button"
                  onClick={() => setTargetMode('new')}
                  className={`flex-1 rounded-md border px-3 py-2 text-left ${
                    targetMode === 'new'
                      ? 'border-amber-400 bg-amber-400/10 text-slate-100'
                      : 'border-white/10 bg-[#0B0F17] text-slate-400'
                  }`}
                >
                  <div className="font-semibold">Create New Universe</div>
                  <div className="text-[11px] opacity-80">Separate timeline</div>
                </button>
              </div>
            </div>
          )}

          {targetMode === 'new' && (
            <div>
              <label className="block font-medium text-slate-300" htmlFor="modal-save-name">
                New Universe Label
              </label>
              <input
                id="modal-save-name"
                type="text"
                value={newSaveName}
                onChange={(e) => setNewSaveName(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-white/10 bg-[#0B0F17] px-3 py-2 text-slate-100 focus:border-amber-400 focus:outline-none"
              />
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-white/10 pt-4">
          <button
            type="button"
            disabled={isWorking}
            onClick={onClose}
            className="rounded-md border border-white/10 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!stateFile || isWorking}
            onClick={() => {
              if (stateFile) {
                onImport(stateFile, matchesFile, targetMode, newSaveName.trim() || 'Imported Save');
              }
            }}
            className="rounded-md bg-amber-400 px-4 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-amber-300 disabled:opacity-40"
          >
            {isWorking ? 'Importing...' : 'Import & Load'}
          </button>
        </div>
      </div>
    </div>
  );
}
