import { STATE_LABEL } from "@/components/day/day-band";
import { List, Row } from "@/components/ui/kit";
import { formatDayShort } from "@/lib/domain/calendar";

import type { LogEntry } from "./log";
import { Mark } from "./marks";

/** Sessions of the log: what it was, what was done, when. */
export function SessionRows({ entries }: { entries: LogEntry[] }) {
  return (
    <List>
      {entries.map((e) => {
        const state = e.status === "done" ? null : STATE_LABEL[e.status];
        return (
          <Row
            key={e.id}
            lead={
              <Mark
                group={e.group}
                state={
                  e.status === "skipped"
                    ? "missed"
                    : e.status === "in_progress"
                      ? "partial"
                      : e.status
                }
                className="h-6 w-3 flex-none"
              />
            }
            title={e.title}
            sub={
              <>
                {state ? (
                  <span className="block font-bold">
                    {state[0].toUpperCase() + state.slice(1)}
                  </span>
                ) : null}
                {e.detail}
              </>
            }
            value={formatDayShort(e.date)}
            href={e.href ?? undefined}
          />
        );
      })}
    </List>
  );
}
