# Progress

What has landed, newest first. One line per change; the PR has the detail.

## 2026-12-07

- **No dead ends (reliability step 1).** Access checks throw `ConvexError`s with a code, `NOT_FOUND` ("Experience not found") or `UNAUTHENTICATED` ("Sign in to carry on."), so their text reaches production too; a signed-out caller now gets `UNAUTHENTICATED` from `requireEventAccess` instead of not-found. The error screen reads the code: lost access says "You no longer have access to this experience" with a link to your experiences, a deleted moment says it's gone, an ended session offers Sign in. "Try again" resets the failed queries first, so it really retries, and leaving the page resets them too. Unexpected errors go to Databuddy with `captureException`; lost access doesn't. When a session ends by itself (expired, or signed out in another tab), the page stays where it was with the sign-in card and a "You were signed out" toast, and signing in comes back to it; only the Sign out button (`useSignOut`) goes to the start page. Plan 015, step 1.

## 2026-12-04

- **Year unwrapped.** `/unwrapped?year=2026` plays a person's year across every experience they're on, one full-screen panel at a time, snapping as they scroll: moments, a day-by-day heatmap, the busiest month, top experiences, kilometres by way of travel, top places, every stop as a constellation, the biggest day, time of day, the people they were with, words and moods, first and last, and a summary card to share. Panels with nothing to say are left out. `unwrapped.year` reads only what the person may see (no archived moments, no hidden photos of others), decrypts places and notes on the server and sends back totals only. Home shows it from 1 December to 31 January, and it is in the sidebar all year. It is drawn with the app's own tokens and Card and Button, in light and dark: panels take the background, a muted step, or primary for the few big numbers.

## 2026-11-13

- **The journal is gone**, and with it the locked PDF, stickers, link previews and the scrapbook fonts. Play and the share link open the story you scroll, as they did before the book; the film is still one tap away, unless the owner switched it off on the link. Nine packages left `package.json`. `journals` and `journalPages` left the schema; rows a deployment still has stay, unvalidated, until deleted in the dashboard, and so do sticker and PDF uploads (`tasks.md` has the clean-up).
- **AI limits on the rate limiter alone.** The ten AI uses a day live only in `convex/lib/rateLimit.ts`, and a request the AI couldn't answer (the box's plan, a transcription) gives its use back with the rate limiter's `credit`. The AI Budget component, its `/aibudget` dashboard, `metered()` and `AI_PER_DAY` are gone, and `@convex-dev/ai-budget` left `package.json`. `convex/model/ai/command.ts` lost its comments and some nesting; it does what it did.
- **No agent component.** The box's plan was the only thing on `@convex-dev/agent`, and it made a thread per request only to delete it: no history, no stored messages, no tools. Haiku is now called straight through the AI SDK (`convex/lib/ai/generate.ts`), with the same instructions and the same JSON fallback. Jev and voice never used it.

## 2026-11-02

- **Agent discovery.** The home page sends `Link` headers, `/.well-known/api-catalog` lists the Worker's routes (RFC 9727), `/openapi.json` describes them, and `/auth.md` says agents can't register and which credentials a person can hand them. No OAuth metadata: the app has no OAuth server for agents.
- **Deploys survive a Node patch release.** `devEngines` asks for `^24.22.1` instead of exactly 24.22.1. Cloudflare's build moved to 24.22.2, and `npx wrangler deploy` refused to run on anything but the pinned version.

## 2026-10-24

- **Toolchain up to date.** Vite+ 1.4.0 (`vp migrate`: tests import from `vite-plus/test`, `vite` and `vite-plus` come from the pnpm catalog), Convex 1.48, its components, convex-test 0.0.64. Node is pinned to 24.22.1 LTS in `devEngines`, Convex Node actions run on 24 (`convex.json`), and `@types/node` is 24. `pnpm typecheck` runs tsrs, the Rust port of the TypeScript 7 compiler, over the app and `convex/` in under a second; `typescript` stays on 6 because typescript-eslint needs it.
- **Four unused indexes dropped**: `events.search_title`, `moments.by_author`, `media.by_moment`, `changes.by_entity`. Nothing queried them.
- **Email caps on the rate limiter.** Invite emails (10 a day), share-link emails (10) and address confirmations (5) are three limits in `convex/lib/rateLimit.ts`, with the same messages, instead of three copies of one function counting rows. The `inviteEmails`, `shareEmails` and `emailChecks` tables are gone from the schema; rows a deployment still has stay, unvalidated, until deleted in the dashboard.
- **Tests that follow convex-test's clock.** A transaction's time no longer runs behind an earlier commit, so the day-later checks jump a minute past the day, On this day sets its date before anything runs, and the activity badge test waits a tick before a guest's note. Tests also blank the Cloudflare email variables, so a shell that exports them can't turn email on.
- **Moments on their own.** The moments list takes the page; the journal page that sat beside it on a wide screen is gone. Picking a moment edits it if you may, else plays the story from it. Journal stays in the sidebar as it was. The moments are a bento grid: a tile's size follows what it holds (words are wide, one photo tall, several photos large), small tiles fill the gaps, photos fill their tile with the day, time and words over a dark fade, and a moment with no words says what it holds ("3 photos · 1 video") instead of "A moment". Play, Add photos and More sit in a right-hand column above an Overview (description, dates, moments, who can see it) whose Settings → opens the details, and a People card (the first five on the trip with their role, and how many more) whose Shared → opens Shared; editing a moment or the details takes that column. On a phone the column comes first.
- **People a page at a time.** `sessions.members` is paginated (owner first on the first page, removed people left out). The People card loads one page and points to Shared for the rest; Shared's list for people who don't own the trip and the moment form's "Who was there" load more on request. The form only drops a tagged person as gone once everyone has loaded.
- **Activity counts that add up.** The filters showed counts of the loaded page only (25), and Story-time's own changes (pages, covers, expired invites) counted under Everyone but neither People nor Agents. Counts now come from the server (`changes.counts`, up to 1,000, then "1,000+"), and a Story-time filter makes People + Agents + Story-time = Everyone.
- **Calendar on Home.** Grid or Calendar: the calendar puts each experience on the days it covers, a month at a time. Experiences with no dates stay in the grid.
- **AI only when asked.** The box (a sentence becomes a plan) and voice stay. Nothing runs on its own any more: no drafted notes or labels on new moments, no transport guesses, no "Try another" journal titles, and no background fetch of link titles. Photos are still grouped and their places named from GPS. The workflow component and its packages are gone.
- **Convex Auth 2.0.0-beta.0.** GitHub and Google are their own components, on the same callback URLs and variables. The sessions schema changed, so everyone signs in once more. Logins carry over: `auth.accounts` keeps its name and shape, and beta finds a returning GitHub or Google login by the same provider and id (checked on dev: both older logins still point at their users and trips). A new provider login whose verified email exactly one person here has confirmed signs in as that person (`users.by_email`).

## 2026-10-19

- **Edit moment reads a photo's details before it uploads.** Adding photos to a stop in Edit moment now reads their time and place first (the upload strips them), then fills an empty When with the earliest time and an empty Where with the place, as Add photos already did. Before, only the place was read, while the upload ran, and never the time. Typed values are never overwritten.

## 2026-10-18

- **A whole trip's photos upload.** A photo can be 20 MB (was 5 MB), and a bigger one is made smaller on the device and uploads instead of being left out. An experience holds 150 photos (was 50), and a batch stops as soon as the experience is full instead of trying every remaining photo.
- **Worker traces.** `wrangler.jsonc` turns on Cloudflare traces next to the logs, for every request, kept in the dashboard. Query strings are redacted so the one-time sign-in `?code=` isn't stored.
- **Logo in the README.** The app's logo (`public/favicon.svg`) sits centered above the title on GitHub. It has fixed colours, so one image works in light and dark mode.
- **README cut to the essentials.** One line on what Story-time is, four bullets, how to run it, and links to the docs. Settings, commands, deploy steps, the Cloudflare Workers Builds settings and what data leaves the app are in `docs/architecture.md`.

## 2026-10-15

- **Collaboration.** On the Shared tab, an owner can change what each person can do (Can watch, Can add moments, Co-owner) without a new invite. A co-owner can do everything the owner can, including inviting, removing people and deleting the experience; an invite link never lowers anyone's role. Everyone on a trip now sees the Shared tab, with the people on it and what each can do (no join dates or last-seen). Editing a moment has "Who was there" to tag people on the trip, shown as "With …" on the moment's row. Tags stay out of the share link and the journal.

## 2026-10-14

- **Dependency vulnerabilities fixed.** `pnpm audit` is clean: `seroval` and `sharp` are pinned to patched versions in `pnpm-workspace.yaml`, and the unused `@tailwindcss/typography` is gone.

## 2026-10-13

- **The experience page is centered on wide screens.** Header and moments sit in one 80rem column, centered.

- **The moments list is paged.** Thirty at a time, oldest first, with a "Show more" button; a deep link loads more until it finds its moment. Searching reads every moment (places and notes are encrypted, so only the browser can match them), and only while something is typed. The story, journal and box still read the whole list.

- **Edit and Delete on each moment row.** A pencil and a trash can sit at the end of every row you may change (your own moments, or any if you own the trip), so you no longer open a moment to find Delete at the bottom of the form. Delete asks first and clears the photos, as the form does.

- Journal titles read as titles: the Dada style is one size of tall capitals (no more THE TIme I weNT), and Ransom letters are always capitals on their scraps (no more UNTitlEd).
- Tighter limits, all in `convex/lib/limits.ts`: 50 photos and 5 videos per experience (journal stickers and a locked PDF don't count), 100 moments, 150 journal pages, 10 experiences and 1 GB of uploads per person, 20 waiting invites, and 10 invite and 10 share-link emails a day. The user guide's table says the same.
- AI Budget (`@convex-dev/ai-budget`) measures every AI call: model, person, feature (note, transport, intent, plan, voice, title), tokens and the gateway's own cost, with no prompts or responses kept. Its dashboard is at `<deployment>.convex.site/aibudget` behind a token, and `model/aiBudget:spend` prints totals. It caps nothing; the 10-a-day allowance stays.
- AI requests go only to zero-data-retention endpoints (`{ zdr: true }`, `@convex-dev/ai-sdk-provider` 0.3.0): Haiku and Jev, checked against dev. Voice can't yet: the gateway's transcription route refuses the setting, and Settings → Data & privacy says so.
- A journal photo on paper (polaroid, print, deckle) shows the whole photo instead of filling its frame and cutting the top and bottom off a tall one; the paper fills the gap. Stamps and cut-out shapes still fill theirs.
- The guestbook moved out of the journal into its own section, Guestbook, in the experience's sidebar between Journal and Shared. The journal is only the book now.
- Databuddy events: a few buttons are counted by a fixed name (`data-track`: sign in, new experience, add photos, play, share, copy link, export, guestbook), every AI request is counted by feature and outcome (`ai_used`: ok, limit or error, plus `ai_plan_applied`), and the Worker reports AI crawler reads (GPTBot, ClaudeBot...) of the home page and `/llms.txt`. No words, titles, ids or links are sent.
- Analytics with Databuddy, on production builds only: page views, Web Vitals and errors, without cookies. Trip ids and invite codes in paths are masked, the share link's `#` key is never read, nobody is identified, and click and outgoing-link tracking are off because they send labels and link text that can name a trip. Settings → Data & privacy says so.
- Limits. Each person gets 10 AI uses a day, shared by everything that calls a model: a note drafted for a moment, a typed or spoken request, a journal title. The day starts at midnight UTC. After that, moments still save without a drafted note, and the box and voice say so. Link previews have their own hourly limit, since they aren't AI. Every change a person makes passes one limit (300 a minute, refilling), which stops a client stuck in a loop. Settings → Account shows AI uses left today, storage against the 2 GB, and experiences against the 20.
- Search and link previews. Every page now has its own title, description and 1200×630 preview card for X, Reddit, Discord, Slack, iMessage and WhatsApp: the site, a shared trip, and an invite. Cards are drawn by `scripts/og-images.mjs`, in the style of a dark card with hairline frame. A shared trip's card never names the trip. Only the home page is indexed: the rest answer `noindex` in a tag and an `X-Robots-Tag` header. There's a sitemap, and `robots.txt` adds content signals (search and AI answers yes, training no).
- For AI agents: `/llms.txt` says what Story-time is, what's private and what agents should leave alone, and the home page answers `Accept: text/markdown` with the same text.
- The home page's first screen comes in the HTML, so it shows before the script loads (server rendering is still off); someone already signed in doesn't see it on the way to /home. Grey text on the landing page is lighter, for contrast. Lighthouse on mobile: accessibility 96 → 100, SEO and best practices 100.

## 2026-10-12

- **Link-preview image.** `public/og.png` gets a "Built on Convex" mark. It is a static PNG, so it shows on shared links only after the next deploy.

- The app reads Convex through TanStack Query (`@convex-dev/react-query`). `src/lib/queries.ts` has one factory per feature (`queries.moments.list({ eventId })`), and the experience, journal, story and share routes prefetch theirs in a `loader`, so hovering a link starts its data and the page and loader share one live cache entry. Prefetching waits until sign-in is known. Errors still reach the error screen. Lint rejects `useQuery` from `convex/react`. Writes still use Convex's `useMutation`, and the two paginated lists keep `usePaginatedQuery`.
- Functions are arrow functions everywhere: `const name = () => {}`, never `function name() {}`. 661 declarations were converted, and lint (`func-style`) now fails on a new one. The 17 route files define `Route` last, after the components it names.
- **convex/ reorganized** (after ianmacartney/code-organization-pattern). Functions are written in `convex/model/` and leave a file only inside its `…Api` object; `convex/api/` holds one-line re-exports, which is the API the app calls (`api.moments.list`, from `@/lib/api`). Helpers stay in `convex/lib/`. `convex/README.md` maps every file for people and agents, and `convex/tests/layout.test.ts` fails if the layout or the map drifts. Internal functions are `internal.model.*`; the seed is `model/seed:japan`.
- Lists and thumbnails fetch a stored 480px JPEG, and only once the picture is near the screen. The open page still fetches the original for the photos you can see. A photo from before this falls back to the original.
- Printing a journal writes one page at a time into the file, on one canvas, at a lower scale and JPEG quality. The button shows how far it has got, and Cancel stops the rest.
- The first paint no longer downloads the scrapbook fonts or MapLibre. Manrope and Newsreader are preloaded. The map, the film, and the move handles load when they are actually on screen.
- A confirmed email is the reply address and the place a memory reminder goes (PR #49). Sign-in copies a verified address. One typed in Settings waits until its link is opened. Share links can be emailed. Once a day, if a past year has this date and the owner asked, the mail says a memory is waiting and links home, with nothing about the memory.
- A share link can leave photos out. Pictures, stickers, a link card's preview image — including an http one — and the locked PDF's id stay off the public payload. The owner still sees them, and switching it off brings them back.
- **Share the journal as a locked PDF.** Export → "Share as a locked PDF…" prints the whole book in the browser, locks it with the PDF standard's AES-256 encryption and a password (generated, or your own), and puts it on the share link, where a PDF button downloads it. Any reader asks for the password; the link never gives it out. The file is stored encrypted like photos; the password is kept under the experience's key so the owner can copy it again, replace the PDF or take it off. Also fixed: exporting a PDF stopped on its first page (the offstage sheet was looked up before it existed).
- **Journal gaps closed.** A title you retyped is yours: "Update this page" keeps it. A trip with no dates keeps its cover's dates in step as moments are added, moved or deleted. A moment page's title can "Try another" (Haiku, from the moment; nothing stored until you use it). Cover dates now print the calendar day people picked, including UTC+13 and just east of UTC+12, or the day a moment happened where it happened.
- **Experiences in the sidebar.** Every experience is listed under a folding Experiences tab.
- **A seeded trip to Japan** for trying the app: on a dev deployment, `pnpm exec convex run seed:japan '{"userId":"..."}'` makes "Spring in Japan", ten days from Tokyo to Osaka with places, routes, notes, moods and labels, and its journal cuts itself. It refuses production and will not pick an account on its own. No photos.
- Activity shows how many new moments, pages, and guestbook notes arrived since it was last opened. Deleting the trip removes those notes and the read mark. A burst of other changes cannot hide a new one.
- A link preview will not open a hostname that resolves to a private address. The connection is pinned to the addresses just checked, so a later DNS answer cannot move it. Trailing dots, short numeric hosts, and local names are refused before any fetch.
- Pressing / focuses the box only when moment search is not on the page. Search keeps /.
- The box can attach photos already in the trip. They are the ones you uploaded that are not on a moment yet, and they become one moment, with your words as the note.
- Moments that never got a page get one when the journal is opened, and once a day if nobody opens it. A page taken out on purpose stays out.
- A thing locked in place on a journal page stays put. A save cannot move it, rewrite it, or take it off; unlocking it is its own save, and catching a page up leaves it where it was.
- The day it is, for the person reading, is marked Today in the moments list and in the journal's contents.
- Play opens the journal (PR #46). The film is still there, behind Play. A moment with no page falls back to the story, and a page that clipped the note offers "Read the moment". Taking a sticker back was already in PR #39; the smaller on-device model is still to try.
- The cover keeps the trip's name and dates until someone retypes that line (PR #45). A rename after that leaves the handmade cover alone.
- Past a few dozen pages, printing the whole journal is named as the long choice (PR #44); this page and this day stay the usual ones.
- A moment's page can catch up (PR #43). Until the owner saves it, opening the book updates the prints and the note. After that, the page says "The moment changed." and waits for "Update this page", which keeps what they added. A deleted moment stays on the page and says so. A tier list that doesn't fit continues on the next page. A missing photo reads "This photo was removed".
- The journal's page strip is a contents, grouped by day (PR #42). The open page and its neighbours are drawn small; the rest stay a label.
- A share link opens the journal as a book (PR #41). Play still starts the film. A sticker's bytes come through the link only when a page shows that sticker.
- A moment's page is cut on the server when the moment is saved, cover included (PR #40). A journal that already has 400 pages says so on that moment's row instead of promising a page.
- Journal review fixes (PR #39): a full book no longer skips moments that never got a page, a locked page stays put, a share link only fetches a sticker that is on a page, and a sticker can leave the shelf once every page lets it go.
- Deleting an experience also removes a connection token that was limited to it (PR #37). Account-wide tokens stay until A2. The 1,500 media ceiling is unchanged.
- **#34 and #35 merged** to master (not deployed yet). The local `story-time` MCP connector is removed. The next features are planned in `tasks.md`.
- **Moments page shows the journal (PR #35).** On a wide screen the space beside the list shows the picked moment's journal page, or the cover, with Play from here, Edit and Open in the journal (which opens on that page). On a phone a row still opens the editor or the story. The header lines up with the content.
- **Journal: zoom, draw, add anything (PR #35).** Zoom in and out (buttons, ⌘+/⌘−/⌘0, ctrl-scroll) and hold Space to pan. Draw with a pen, marker or highlighter in seven inks. Add pictures from the device by picking, dropping or pasting them. Paste or type a link and it becomes a card with its title and picture. 32 new stickers, food cut-outs among them (sushi, ramen, onigiri, dumpling, boba, ice cream, croissant, pretzel, beer, pizza). Page ideas: a type specimen, a Dada letterhead, a magazine spread, a photo wall, bits and pieces, a postcard, "What we did that day" (pick a day, get its moments in order with its photos), and a tier list of every place, every moment, or one moment's stops. Link addresses must be web addresses, checked on save.
- **Journal right-click menu (PR #35).** Right-click a thing for write, its style, tone, cut out a sticker, cut/copy/paste/duplicate, order (front, forward, backward, back), turn (straighten, tip, quarter turn), lock and delete; right-click bare paper to add something right there, paste there, change the paper, add a page, lock the page, save it as a picture or read. ⌘C, ⌘X and ⌘V work too.
- **Journal (PR #35).** The canvas comes back as a journal of A4 pages, made for you: a cover, then a page for each moment as it is added, laid out like a scrapbook (taped prints, typed notes, Dada and ransom titles, postmarks, tickets, a map of the moment's stops that plays). Make mode moves, sizes and turns anything with snapping, retypes titles in seven styles, adds 15 kinds of ephemera, locks a page or the whole journal, cuts stickers out of photos on the device (MediaPipe), and exports an A4 PDF, a page as a picture, or a journal file to add back. Read mode turns it like a book. The experience's sections (Moments, Journal, Shared, Activity) moved from tabs into the sidebar.
- **Simplification, part A (PR #34).** The product is cut back to one way in and one way out: Add photos or a sentence in the box; a story scroll with the film behind Play. Gone: the canvas editor (its paper visuals stay for the story), MCP assistants, quota requests, the itinerary table with its filters, three views and bulk select, the review sheet, the "Add moment" form path and per-row menus. New: a plain timeline by day with search; the form edits and deletes one moment. Backend: five tables stop being written (removed in part A2), `MOMENT_LIMIT = 300` replaces per-experience limits, `http.ts` is empty (auth routes come from `convex.config.ts`).
- PR #33 (canvas enhancements) closed unmerged; its box restyle was redone in part A.
- Decided with Sara: scroll with film as Play; auto scrapbook with no editor; photos + one box; MCP, quota and itinerary filters go, Activity stays.

## 2026-10-11

- #32 Canvas tab, phase 1 (merged, not deployed).
- #31 Hint text under the box removed.
- #30 Voice (Whisper via the gateway) and photos in the box.
- #29 The box: add, change or remove moments from one sentence (Jev routes, Haiku plans).
- #28 BYO backend rule set (`docs/byo-backend.md`, proposal only).
- #27 Settings tabs on narrow screens. #26 Light/Dark/System switch in dark mode. #25 New logo.
- #21-#24 merged and deployed to production, with the description migration.

Nothing from #25 on is on the live site yet.
