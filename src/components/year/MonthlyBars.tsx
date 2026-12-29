import { For } from "solid-js";
import { YEAR_REVIEW_MONTHS_SHORT } from "~/lib/yearReview";
import { formatNumber } from "~/lib/format";

export interface MonthBarItem {
  month: number;
  value: number;
}

export function MonthlyBars(props: {
  months: MonthBarItem[];
  bestMonth: number | null;
  partialMonth?: number | null;
  formatValue?: (value: number) => string;
  ariaLabel: string;
}) {
  const max = () => {
    let result = 0;
    for (const item of props.months) {
      if (item.value > result) result = item.value;
    }
    return result;
  };
  const format = (value: number) =>
    props.formatValue ? props.formatValue(value) : formatNumber(value);
  const heightFor = (value: number) => {
    if (value <= 0 || max() <= 0) return 2;
    return Math.max(3, Math.round((value / max()) * 100));
  };

  return (
    <div
      class="year-months"
      role="img"
      aria-label={props.ariaLabel}
    >
      <For each={props.months}>
        {(item) => (
          <div
            class="year-month"
            classList={{
              "year-month-best":
                props.bestMonth === item.month && item.value > 0,
              "year-month-partial": props.partialMonth === item.month,
            }}
            title={`${YEAR_REVIEW_MONTHS_SHORT[item.month]}: ${format(
              item.value,
            )}`}
          >
            <span class="year-month-value">
              {item.value > 0 ? format(item.value) : ""}
            </span>
            <i
              class="year-month-bar"
              style={`height: ${heightFor(item.value)}%`}
            />
            <span class="year-month-label">
              {YEAR_REVIEW_MONTHS_SHORT[item.month]}
            </span>
          </div>
        )}
      </For>
    </div>
  );
}
