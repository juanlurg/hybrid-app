/**
 * Suspense boundary for every app screen. Its existence is what makes
 * navigation feel instant: without a loading file, a dynamic route is
 * never prefetched and the old screen stays frozen until the server
 * finishes rendering the new one.
 */
export default function Loading() {
  return (
    <div className="flex min-h-0 flex-1 animate-pulse flex-col" aria-busy>
      <div className="flex-none px-5 pt-6 pb-4">
        <div className="h-2.5 w-24 rounded-full bg-quiet" />
        <div className="mt-3 h-8 w-44 rounded-sm bg-quiet" />
      </div>
      <div className="mx-5 flex flex-col gap-0.5 rounded-2xl bg-surface p-1.5 shadow-card">
        {Array.from({ length: 7 }, (_, i) => (
          <div
            key={i}
            className="flex items-center gap-3 rounded-lg p-2.5"
          >
            <div className="h-9 w-9 flex-none rounded-md bg-soft" />
            <div className="min-w-0 flex-1">
              <div className="h-3 w-32 rounded-sm bg-soft" />
              <div className="mt-2 h-2.5 w-48 rounded-sm bg-soft" />
            </div>
            <div className="h-3 w-10 flex-none rounded-sm bg-soft" />
          </div>
        ))}
      </div>
    </div>
  );
}
