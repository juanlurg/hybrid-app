import { List, X } from "lucide-react";

import type { ResolvedExercise } from "@/lib/domain/plan";

import { countDone, type LogMap } from "./steps";

/**
 * The band of a live session: leave, how far along it is, everything it
 * holds. One segment per exercise, as long as its sets, so the bar has the
 * session's shape.
 */
export function RunnerBand({
  exercises,
  logs,
  onLeave,
  onList,
}: {
  exercises: ResolvedExercise[];
  logs: LogMap;
  onLeave: () => void;
  onList: () => void;
}) {
  const total = exercises.reduce((n, e) => n + e.sets, 0);
  const done = exercises.reduce((n, e) => n + countDone(logs, e), 0);
  const button = "flex h-12 w-12 flex-none items-center justify-center";
  return (
    <header className="k-ink flex-none bg-field pt-[env(safe-area-inset-top)] text-on">
      <div className="mx-auto flex h-14 w-full max-w-[600px] items-center gap-1 px-2.5">
        <button
          type="button"
          aria-label="Dejar la sesión"
          onClick={onLeave}
          className={button}
        >
          <X aria-hidden size={26} strokeWidth={2.75} />
        </button>
        <div
          role="img"
          aria-label={`${done} de ${total} series`}
          className="flex min-w-0 flex-1 gap-[3px]"
        >
          {exercises.map((e) => (
            <span
              key={e.id}
              className="relative h-2 before:absolute before:inset-x-0 before:top-[2.5px] before:h-[3px] before:rounded-full before:bg-mut"
              style={{ flex: e.sets }}
            >
              <span
                className="relative block h-full rounded-full bg-strength transition-[width] duration-200"
                style={{ width: `${(countDone(logs, e) / e.sets) * 100}%` }}
              />
            </span>
          ))}
        </div>
        <button
          type="button"
          aria-label="Toda la sesión"
          onClick={onList}
          className={button}
        >
          <List aria-hidden size={26} strokeWidth={2.75} />
        </button>
      </div>
    </header>
  );
}
