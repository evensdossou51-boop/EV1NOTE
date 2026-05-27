import {
  Mic,
  Send,
  Sparkles
} from "lucide-react";

interface CommandCenterProps {
  input: string;
  onInputChange: (value: string) => void;
  onSend: () => void;
  onVoice: () => void;
  disabled?: boolean;
  loading?: boolean;
  listening?: boolean;
  status?: string | null;
  error?: string | null;
}

export function CommandCenter({
  input,
  onInputChange,
  onSend,
  onVoice,
  disabled,
  loading,
  listening,
  status,
  error
}: CommandCenterProps) {
  return (
    <section className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-card">
      <h2 className="text-lg font-semibold text-slate-900">What would you like me to do?</h2>
      <div className="mt-3 rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 to-violet-50 p-3">
        <div className="flex gap-2">
          <span className="pt-2 text-indigo-600">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="w-full">
            <textarea
              value={input}
              onChange={(event) => onInputChange(event.target.value)}
              placeholder="Type your request..."
              disabled={disabled}
              className="h-28 w-full resize-none rounded-xl border border-indigo-100 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-indigo-300"
            />
            <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-500">
              <span className="rounded-full bg-white px-2 py-1">Try</span>
              <span className="rounded-full bg-white px-2 py-1">
                "Meeting with John tomorrow at 2pm"
              </span>
              <span className="rounded-full bg-white px-2 py-1">
                "Task: Call operations lead Friday at 10am"
              </span>
            </div>
          </div>
          <button
            onClick={onVoice}
            disabled={disabled}
            className={`h-10 w-10 rounded-full border text-sm ${
              listening
                ? "border-red-200 bg-red-50 text-red-600"
                : "border-indigo-100 bg-white text-indigo-600"
            }`}
            title={listening ? "Listening..." : "Voice input"}
          >
            <Mic className="mx-auto h-4 w-4" />
          </button>
          <button
            onClick={onSend}
            disabled={disabled || loading}
            className="h-10 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-sm font-medium text-white transition hover:opacity-95 disabled:opacity-60"
          >
            {loading ? "Processing..." : <Send className="mx-auto h-4 w-4" />}
          </button>
        </div>
      </div>

      {status ? (
        <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{status}</p>
      ) : null}
      {error ? (
        <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      ) : null}
    </section>
  );
}
