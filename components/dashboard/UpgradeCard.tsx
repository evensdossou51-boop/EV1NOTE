interface UpgradeCardProps {
  onUpgrade: () => void;
}

export function UpgradeCard({ onUpgrade }: UpgradeCardProps) {
  return (
    <div className="rounded-2xl bg-gradient-to-br from-indigo-700 to-violet-600 p-4 text-white shadow-card">
      <p className="text-sm font-semibold">Upgrade to Pro</p>
      <p className="mt-2 text-xs text-indigo-100">
        Unlock advanced AI, voice commands, and multi-step automations.
      </p>
      <button
        onClick={onUpgrade}
        className="mt-4 w-full rounded-xl bg-white px-3 py-2 text-sm font-medium text-indigo-700 transition hover:bg-indigo-50"
      >
        Upgrade Now
      </button>
    </div>
  );
}
