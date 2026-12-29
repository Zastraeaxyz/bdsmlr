import type { JSX } from "solid-js";
import Header from "~/components/Header";

export type YearSectionTone =
  | "hero"
  | "a"
  | "b"
  | "c"
  | "d"
  | "light"
  | "cta"
  | "footer";

export function YearPage(props: {
  info?: string;
  noHeader?: boolean;
  children: JSX.Element;
}) {
  return (
    <div class="year-page flex min-h-dvh flex-col">
      {props.noHeader ? null : <Header info={props.info} />}
      <main class="flex-1">{props.children}</main>
    </div>
  );
}

export function YearSection(props: {
  tone?: YearSectionTone;
  id?: string;
  class?: string;
  ariaLabelledBy?: string;
  children: JSX.Element;
}) {
  return (
    <section
      id={props.id}
      aria-labelledby={props.ariaLabelledBy}
      class={`year-section year-section-${props.tone ?? "a"} ${
        props.class ?? ""
      }`}
    >
      <div class="year-inner">{props.children}</div>
    </section>
  );
}
