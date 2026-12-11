import { Show } from "solid-js";
import type { SocialPreview } from "~/lib/socialPreview";

export function SocialMeta(props: { meta?: SocialPreview | null }) {
  return (
    <Show when={props.meta}>
      <meta name="description" content={props.meta!.description} />
      <link rel="canonical" href={props.meta!.url} />
      <Show when={props.meta!.componentEmbedHref}>
        <link
          rel="discord:component-embed"
          type="application/json"
          href={props.meta!.componentEmbedHref!}
        />
      </Show>
      <meta property="og:site_name" content="Better BDSMLR" />
      <meta property="og:type" content={props.meta!.type} />
      <Show when={props.meta!.video}>
        <meta property="og:video" content={props.meta!.video!.url} />
        <meta
          property="og:video:secure_url"
          content={props.meta!.video!.url}
        />
        <meta property="og:video:type" content={props.meta!.video!.type} />
        <Show when={props.meta!.video!.width}>
          <meta
            property="og:video:width"
            content={String(props.meta!.video!.width)}
          />
        </Show>
        <Show when={props.meta!.video!.height}>
          <meta
            property="og:video:height"
            content={String(props.meta!.video!.height)}
          />
        </Show>
      </Show>
      <meta property="og:title" content={props.meta!.title} />
      <meta property="og:description" content={props.meta!.description} />
      <meta property="og:url" content={props.meta!.url} />
      <Show when={props.meta!.image}>
        <meta property="og:image" content={props.meta!.image!} />
        <meta property="og:image:alt" content={props.meta!.title} />
      </Show>
      <meta
        name="twitter:card"
        content={props.meta!.video ? "player" : "summary_large_image"}
      />
      <Show when={props.meta!.video}>
        <meta
          name="twitter:player:stream"
          content={props.meta!.video!.url}
        />
        <meta
          name="twitter:player:stream:content_type"
          content={props.meta!.video!.type}
        />
        <Show when={props.meta!.video!.width}>
          <meta
            name="twitter:player:width"
            content={String(props.meta!.video!.width)}
          />
        </Show>
        <Show when={props.meta!.video!.height}>
          <meta
            name="twitter:player:height"
            content={String(props.meta!.video!.height)}
          />
        </Show>
      </Show>
      <meta name="twitter:title" content={props.meta!.title} />
      <meta name="twitter:description" content={props.meta!.description} />
      <Show when={props.meta!.image}>
        <meta name="twitter:image" content={props.meta!.image!} />
      </Show>
    </Show>
  );
}
