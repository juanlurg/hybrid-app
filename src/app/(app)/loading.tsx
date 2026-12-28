import { Screen } from "@/components/ui/kit";

/**
 * Suspense boundary for every app screen. Its existence is what makes
 * navigation feel instant: without a loading file, a dynamic route is
 * never prefetched and the old screen stays frozen until the server
 * finishes rendering the new one.
 */
export default function Loading() {
  return (
    <Screen>
      <div className="k-ink h-15 bg-field" />
      <div className="column animate-pulse pt-7" aria-busy>
        <div className="h-4 w-32 rounded-sm bg-well" />
        <div className="mt-4 h-12 w-56 rounded-md bg-well" />
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="mt-4 h-11 rounded-md bg-well" />
        ))}
      </div>
    </Screen>
  );
}
