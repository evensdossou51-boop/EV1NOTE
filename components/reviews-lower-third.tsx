"use client";

const REVIEWS = [
  {
    quote: "This replaced 2 hours of manual scheduling every week.",
    author: "Operations Assistant, Miami FL"
  },
  {
    quote: "This saves me at least 5-10 hours every week.",
    author: "Executive Assistant"
  },
  {
    quote: "I stopped jumping between five apps just to plan my day.",
    author: "Project Coordinator, Austin TX"
  },
  {
    quote: "Our team meetings are cleaner because reminders are always on time.",
    author: "Chief of Staff, Boston MA"
  },
  {
    quote: "Voice input alone made this worth it for me.",
    author: "Founder, San Diego CA"
  },
  {
    quote: "This is the first scheduling tool my whole team actually uses daily.",
    author: "Operations Lead, Atlanta GA"
  }
];

export function ReviewsLowerThird() {
  const tickerItems = [...REVIEWS, ...REVIEWS];

  return (
    <div className="pointer-events-none fixed bottom-3 left-0 right-0 z-40 px-3 sm:bottom-4 sm:px-4">
      <div className="pointer-events-auto mx-auto max-w-5xl rounded-2xl border border-border bg-white/95 p-3 shadow-card backdrop-blur-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          What users say
        </p>
        <div className="mt-2 overflow-hidden rounded-xl bg-slate-50">
          <div className="review-ticker-track flex w-max gap-2 p-2">
            {tickerItems.map((review, index) => (
              <article
                key={`${review.quote}-${index}`}
                className="min-w-[280px] rounded-xl border border-border bg-white p-3 sm:min-w-[340px]"
              >
                <p className="text-sm text-slate-700">&quot;{review.quote}&quot;</p>
                <p className="mt-1 text-xs text-slate-500">- {review.author}</p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
