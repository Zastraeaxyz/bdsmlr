import { For } from "solid-js";
import { YEAR_REVIEW_WEEKDAYS_SHORT } from "~/lib/yearReview";

export interface HeatRow {
  weekday: number;
  hours: number[];
}

export function ActivityHeatmap(props: {
  rows: HeatRow[];
  max: number;
  ariaLabel: string;
}) {
  const cellStyle = (count: number) => {
    if (count <= 0 || props.max <= 0) return "--z: 0.3; --o: 0.24;";
    const ratio = count / props.max;
    const size = 0.45 + 0.55 * Math.sqrt(ratio);
    const opacity = 0.35 + 0.65 * ratio;
    return `--z: ${size.toFixed(2)}; --o: ${opacity.toFixed(2)};`;
  };

  return (
    <div class="year-heat-scroll">
      <div class="year-heat-wrap">
        <div
          class="year-heat-grid"
          role="img"
          aria-label={props.ariaLabel}
        >
          <For each={props.rows}>
            {(row) => (
              <>
                <span class="year-heat-day">
                  {YEAR_REVIEW_WEEKDAYS_SHORT[row.weekday] ?? ""}
                </span>
                <For each={row.hours}>
                  {(count, hour) => (
                    <span
                      class="year-heat-slot"
                      title={`${
                        YEAR_REVIEW_WEEKDAYS_SHORT[row.weekday] ?? ""
                      } ${String(hour()).padStart(2, "0")}:00 UTC: ${count}`}
                    >
                      <i
                        class="year-heat-dot"
                        style={cellStyle(count)}
                      />
                    </span>
                  )}
                </For>
              </>
            )}
          </For>
        </div>
        <div class="year-heat-axis" aria-hidden="true">
          <span />
          <span>0:00</span>
          <span>6:00</span>
          <span>12:00</span>
          <span>18:00</span>
        </div>
      </div>
    </div>
  );
}
