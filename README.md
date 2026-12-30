# Better BDSMLR

A browser client for [BDSMLR](https://bdsmlr.com/). Log in, follow your feed, search posts, browse blogs, like, reblog, or comment on posts, discover new blogs and posts, and send messages.

Better BDSMLR is an open source community project. The code is public at [github.com/Zastraeaxyz/bdsmlr](https://github.com/Zastraeaxyz/bdsmlr), where bug reports, feature ideas, and pull requests are welcome.

## Features

- **Landing page** — The public home page at `/` explains the app, lists its features, and shows the social preview cards. Signed-in visitors see the following feed there and the URL updates to `/home`. Login is at `/login`, and the following feed is also at `/home`.
- **2026 in review** — `/2026` shows the year in numbers from the site analytics: visits, countries, devices, systems, referrers, the busiest hour, the actions visitors took most, and the pages and blogs opened most. Signed-in visitors can open `/2026/you` for a private recap of their own blog's posts, tags, reblogs, best posts and posting rhythm.
- **Login** — Authenticate with email/username and password. Includes a legal disclaimer and acknowledgement checkbox.
- **Following feed** — See recent posts from blogs you follow, with sort and pagination
- **RSS feeds**: Every profile has a feed at `/:username/rss`. Open it in a browser to turn reblogs, repeating-image removal, images-only, and app links on or off, then copy the finished URL into any feed reader. Feed readers still get plain XML, and private blog feeds warn you never to share their session token.
- **Blog pages** — View any blog's posts, header, avatar, description, top tags (expandable in a modal), and following count
- **Following page** — Visit `/:username/following` to browse every blog a user follows, with avatar, description, and creation date
- **Advanced Search** — Rich query syntax with operators, field filters (`tag:`, `blog:`, `post:`, `media:`, `when:`), and boolean logic
- **Liked posts** — Browse your liked posts with sorting
- **Post detail** — View full post content with media, tags, counts, and reblog attribution
- **Media lightbox** — Click images/videos for a full-screen overlay
- **Individual post downloads** — Download single or multiple images from a post, with ordering and video support
- **Bulk downloads** — Download every post from a blog or all your liked posts as a ZIP archive. Downloads resume if interrupted and persist across sessions via SQLite.
- **User dropdown** — The navbar shows your avatar and username with quick access to Following, Messages, the active blog switcher, and Sign out
- **Open on BDSMLR** — Every post and profile has a button to open the original on BDSMLR in a new tab
- **Reblog tracking** — See who originally posted content and jump to the original post
- **Deleted post flair** — Posts from deleted authors show a "DELETED" badge; permalinks are hidden
- **Like and reblog** — Like or unlike posts with one click and reblog them to your primary blog. Buttons reflect the current state and update the counts immediately.
- **Comments**: Read comments on any post, load older comments, and post your own from a feed card or the post detail page.
- **Account and blog settings**: `/settings` can change your email, password, and blog name. `/customize` edits blog title, description, theme, colors, images, display options, and interests. `/drafts` lists drafts and can edit, publish, queue, or delete them.
- **Archive and top tags**: Profiles have an Archive tab with month and post-type filters, plus a Top tags row.
- **Unread activity badge**: The Activity menu item shows a count when new posts, reblogs, likes, or comments appear since you last opened your activity feed.
- **Settings and blocked blogs**: `/settings` shows account and blog shortcuts, and `/blocked` lists blocked blogs with an Unblock button.
- **Compose posts**: The `/compose` page publishes text, quote, link, chat, image, video, and audio posts. Every type can also be saved as a draft or added to the queue.
- **Queue**: `/queue` shows scheduled posts and lets you publish now, edit, delete, or reschedule them. Queue settings control pause, posting hours, interval, random order, and timezone.
- **Post editing**: Your own posts get an Edit action that opens the composer with the existing title, body, tags, and link fields.
- **Social previews**: Links shared in Discord and other social apps show a branded site card, profile cards with the blog avatar and description, post cards with the first image, playable video previews for video and GIF posts, and galleries of up to 10 media items for multi-media posts.
- **Discord community**: The landing page and avatar menu link to the official Discord invite.
- **About the backend**: `/about` explains in plain language why the app needs a server, what happens to your login and cookies, and what the server does not store.
- **Messages**: Open your BDSMLR inbox at `/messages` to read conversations, search threads, and send messages or images. Start a new conversation with recipient autocomplete, archive or clear conversations, block a sender, and see unread counts in the header.
- **For You and recommendations (disabled for now)**: A `/for-you` feed shows recommended posts, with a row of recommended blogs when available.
- **Related posts**: Post detail pages show a "More like this" feed below the post card, with automatic loading as you scroll.
- **Engagement list**: A chart icon on a post opens one combined list of likes and reblogs.
- **Search and tags**: The home page searches posts and tags, and tag pills run the same search there. Blog search lives at `/blog-search` and is available from the avatar menu. Blog search also shows tag affinity from posts you liked.
- **Activity feed**: Every profile has an Activity tab with Posts, Reblogs, Likes, and Comments filters. `/activity` opens your own activity.
- **Followers' feed**: A profile tab shows recent posts from blogs that follow that blog.
- **Blog social actions**: Follow and unfollow blogs, see followers and other blogs owned by the same user, block or unblock a blog, report a blog, and start a message from a profile.
- **Post controls**: Edit and delete posts from the active blog, report posts, and use the reblog composer to add a note, add tags, or send the reblog to your queue.
- **Multiple blogs**: Switch the active blog from the profile menu. Likes, reblogs, comments, follows, blocks, and reports use the active blog.

## Project links

- Repository: <https://github.com/Zastraeaxyz/bdsmlr>
- Issues and feature requests: <https://github.com/Zastraeaxyz/bdsmlr/issues>
- Discord: <https://discord.gg/w3BkPTwf2d>

## Running locally

Node 22 or newer and pnpm are required.

```sh
pnpm install
pnpm dev
```

`pnpm dev` applies the SQLite migrations and then starts the Vite dev server on the port it prints. `pnpm test` runs the unit tests and `pnpm build` makes a production build.

Optional settings: `DATABASE_PATH` moves the SQLite file, `RESOLVE_CACHE_TTL`, `BLOG_CACHE_TTL`, and `PAGE_TOKEN_TTL` tune the RSS and preview caches, and feature flags such as `VITE_FEATURE_LEGACY_ACCOUNT_SETTINGS` and `VITE_BDSMLR_OUTAGE_BANNER` are read at build time. `UMAMI_API_KEY` lets `/2026` load site stats from the analytics service; `UMAMI_API_URL` and `UMAMI_WEBSITE_ID` override the default analytics server and website.

## Contributing

Open an issue before starting a large change so the approach can be agreed on first. This is a SolidJS app, so use `<For>` and `<Show>` instead of array maps and inline conditionals in JSX. Every user-facing change needs an entry in `src/lib/changelog.ts` under `Unreleased`, because that file powers the in-app changelog at `/changelog`. More detail lives in `AGENTS.md`.
