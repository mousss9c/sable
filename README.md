# Sable

Sable is a desktop app for working with coding agents. It runs installed agents including Claude Code, Codex, OpenCode, Grok Build, Antigravity and Mistral Vibe, and gives them one calm place to work: a conversation that shows what the agent is doing without drowning you in tool calls, answers that can hold charts and small interactive views, a side panel with your changes, files, a browser, a terminal and the agent's sub-agents, and a phone app to follow and steer your chats from anywhere. Sable has no model or account of its own. Your agents do the work; Sable shows it.

![A finished turn with a chart in the answer](docs/session.png)

## What is different

**A conversation you can follow.** While a turn runs you see one live line (what the agent is doing now, the time, how many steps) and the agent's own short reports as they come in. The steps fold behind that line and open with one click, in their places. A message you send while the agent works is answered right below it, and the work goes on. When the turn ends, the line becomes a summary with the time it took and the files it changed, above the answer.

![A live turn and the Changes panel](docs/live.png)

**Two agents that work together.** Each agent can hand a task to the other as a sub-agent: a Claude Code session can ask Codex, and the other way round, and the sub-agent's steps show under the step that started it. Under a finished turn that changed files, "Check with Codex" (or Claude Code) lets the other agent review the changes read-only and puts its findings in your composer. Switch a chat from one agent to the other in place: each keeps its own conversation, and the one coming in gets a short handover. And `/race <task>` gives the same task to both at once, each in its own copy of the repository, side by side; keep the better result with one click.

![A race: two models on one task, side by side, each ready to keep](docs/race.png)

**The agent can answer with an interface.** Both agents get a `show_widget` tool. When a chart, a diagram, a small form or a simulation explains something better than prose, the agent draws it and it appears inline in the answer. Widgets run in a sandboxed frame with no network access and no access to Sable or your files. Answers also draw `mermaid` diagrams, preview `html` and `svg` code blocks, and lay out wide tables properly. Files the agent hands you show up as cards you can open.

![An answer with two files handed over as cards](docs/files.png)

**Your phone as a remote.** The Android app pairs with Sable by QR code and shows your chats, their live progress and everything that waits on you. Answer permissions and questions, send or steer messages, start new chats, and get a notification when a turn finishes or needs you. It talks to your computer directly over your home network (or [Tailscale](https://tailscale.com) when you are away); nothing goes through a server of ours.

**Several accounts per agent, and their limits in view.** Add as many Claude Code or Codex accounts as you use and switch between them from the sidebar, which shows how much of each plan window is used. Accounts are listed in the order to use them: the one whose unused week ends soonest first, so the least quota expires unused (or your own order, if you prefer). Set a cap per account ("use this one up to 90%"), and when a turn hits a cap or a plan limit, Sable continues the same conversation on the next account. A big conversation is compacted on the account it leaves first, where that is cheaper, and the switch line says what the move did to its context. Spare quota that would expire unused can run queued work (`/spare`), and a chat stopped at a limit can continue by itself when the window resets. When Claude Code has a limit reset for you, Sable opens Claude Code's own reset dialog in a window of its own (on macOS and Linux, it gives you the command), you confirm there, and Sable reads the limits again; it never touches your sign-in.

![The account switcher with one account's limits](docs/accounts.png)

**Usage you can read.** Settings › Usage shows each account's plan windows with when they reset and whether you are on pace, plus the tokens your agents used by day, model, project and session, read from the transcripts the agents already keep on disk.

![Settings, Usage](docs/usage.png)

## Everything else

Review comments on diffs: comment on lines in the Changes tab or an edit step, then send all of them to the agent as one review.

![Two review comments on a diff, and the review bar above the composer](docs/review.png)

- Claude Code (through the Claude Agent SDK), Codex (through `codex app-server`) and, where it is installed, OpenCode (through `opencode acp`, on its free models or the providers you signed it in to) in one timeline: messages, thinking, commands, file edits with diffs, searches, sub-agents and workflows, MCP tools, plans and todos.
- A navigator for long conversations along the right edge: your messages gathered into runs, and an index of every one of them (rest on the rail or Ctrl+G, type to filter). Alt+Up/Down steps through them.
- A message sent while the agent works is answered first, in a sentence or two, before it goes on (Claude Code and Codex).
- Sub-agents that keep working after a turn ends show in the sidebar and under the conversation, and the computer stays awake and updates wait until they finish.
- Customize Sable: ask an agent (`/customize`, or Settings › Customize) to change how Sable looks. It writes your own stylesheet, applied live and kept across updates; a stylesheet that would load anything from the internet is not applied. Start with `--original` (or hold Shift) for Sable's own look.
- Project scripts in the Terminal tab ("Run dev"), and a local address a dev server prints opens in the Browser tab with one click.
- A triage deck (Ctrl+I) with every permission and question waiting across all chats, answered by keyboard.
- `/until <check>`: the agent keeps going until your check passes (tests, a build, a linter), within a number of rounds and a usage budget.
- Before and after: a local page in the Browser tab is captured before and after a turn that edits files, with the changed regions marked and a compare slider.
- Lanes (optional): a chat that starts in a git folder where another chat is working gets its own worktree and branch, and the Changes tab says whether it lands cleanly before you land it.
- Projects that group folders, chats without a folder, and a sidebar you arrange by drag.
- Permission cards with diff previews, question cards, queueing and steering, slash commands and skills (`/`), file mentions (`@`), shell commands (`!`), attachments and images.
- Model, permission mode, thinking level and speed per session, including Ultracode for Claude and the ultra level for Codex.
- Side panel: git changes, file tree, a browser with tabs next to the conversation, a terminal, tasks, context usage, the agents of the chat, and an Android device or emulator for app work.
- Pull requests from the Changes tab: once the working tree is clean, "Create pull request" shows the branch, every address it is pushed to, the commits that go and the repository it opens in, then pushes exactly that and opens it with the GitHub CLI (`gh`). Once the branch has a pull request the tab shows it: its state, the review and its checks in one row that opens it on GitHub; when checks fail they are named, and "Send failures to chat" puts the end of the failed logs into your draft for you to read and send. Git, `gh` and the terminal's shell are never run from inside the project folder. A commit message can be drafted from the changes by the chat's own agent and account (one small request, on your click).
- A toast when an agent's plan window nears or reaches its limit, once no other account of that agent has room. Pictures in answers and messages open larger on click. On home, the branch chip switches between a repository's worktrees.
- History: browse and resume the conversations your agents keep on disk. Rewind to an earlier message, optionally restoring files.
- A profile of you (`~/.sable/profile.md`) that both agents read and can add short facts to.
- Long chats stay fast: chats of hundreds of megabytes open in seconds and stream without slowing the app.
- The computer does not go to sleep while an agent works, or while a paired phone may need it and it is plugged in.
- Background tasks, agents and slash commands Claude Code writes into a chat show as quiet lines with their result, not as raw text.
- Calm frosted glass on what floats (the composer, menus, dialogs) and flat controls, over a dithered backdrop that reacts when you send, when a turn ends and when something fails, and goes still when you stop. Presets, your own image and a live editor in Settings › Appearance.

![Settings, Appearance](docs/appearance.png)

The screenshots use Sable's built-in Demo agent with its made-up project and accounts.

## Install

### Windows

Download `Sable-Setup-<version>.exe` from the [Releases page](https://github.com/Leonxlnx/sable/releases) and run it. It installs for your user only, with no admin prompt, and opens Sable when it finishes.

The installer is not code-signed, so Windows SmartScreen warns on first run: choose "More info", then "Run anyway". From 0.2.5 on, Sable updates itself: it checks the Releases page now and then, downloads a new version in the background, and shows "Restart to update" in the sidebar (also in Settings › About). Installing 0.2.5 itself is a manual download.

### macOS (experimental)

Download `Sable-<version>-mac-arm64.dmg` (Apple silicon) or `Sable-<version>-mac-x64.dmg` (Intel) from the same release and drag Sable onto Applications. The app is signed ad hoc and not notarized by Apple, so macOS blocks the first start:

1. Open Sable from Applications once. macOS says it cannot verify the app. Choose "Done".
2. Open System Settings › Privacy & Security, find the message about Sable, choose "Open Anyway" and confirm. This is needed once per installed version.

Or, in a terminal, once: `xattr -dr com.apple.quarantine /Applications/Sable.app`.

On a Mac, closing the window keeps Sable in the Dock with your agents still working, and Cmd replaces Ctrl in every shortcut. Sable finds Claude Code, Codex and your tools through your login shell, and updates itself from the release's zip. The Mac build was written and checked without a Mac and has not been tried on many yet: please open an issue with your macOS version and chip if something is off.

Sable keeps its data in `~/.sable`. The uninstaller leaves that folder alone.

### Linux (experimental, Ubuntu x64)

Use the **.deb** on Ubuntu Desktop. Build it below or use the artifacts of a manual **Ubuntu build** workflow run in this fork. Extract the workflow archive first. From the directory containing both packages and `SHA256SUMS`, check the files and install the package. These examples use 0.3.28. Substitute the version you built.

```sh
sha256sum -c SHA256SUMS
sudo apt install ./Sable-0.3.28-linux-amd64.deb
```

Open Sable from Applications or run `sable` as your normal user. The package installs under `/opt/Sable` and includes an AppArmor profile for Electron's sandbox on recent Ubuntu releases. Sable stores chats and settings in `~/.sable`. To update Sable, install the newer package manually. Updating the private copies of the agent tools is a separate setting.

The **AppImage** is an alternative on desktops that support FUSE and allow sandboxed user namespaces. It does not install an AppArmor profile. If Ubuntu blocks it, use the .deb and keep the sandbox enabled.

```sh
chmod +x Sable-0.3.28-linux-x86_64.AppImage
./Sable-0.3.28-linux-x86_64.AppImage
```

Sign in to your agents in a terminal first. The desktop imports your login shell's PATH at startup. Restart Sable after changing it. For Claude Code limit resets, run the command shown for that account in a terminal. For Android devices, use Android Studio's SDK, set `ANDROID_HOME`, or put `adb` and the optional emulator on PATH. The existing Android companion pairs over your LAN or Tailscale.

### Additional coding agents (experimental)

Sable uses local [Agent Client Protocol](https://agentclientprotocol.com/) agents over standard input and output. Install only the tools you want. Sign in **in the tool itself**, restart Sable, then choose the agent in a new chat. Settings › Accounts shows detection, setup commands and a check button. Detection means an executable was found. Only the CLI can confirm access. Never put a key into a chat, a project file or a command line.

These commands are for Ubuntu. Check the linked installation instructions and inspect any installer script before running it. The CLI licenses below cover their respective sources. Hosted services, model access and prebuilt distributions have their own terms.

| Agent | Install | Sign in locally | Access and possible cost |
| --- | --- | --- | --- |
| [Grok Build](https://github.com/xai-org/grok-build) (first-party source Apache-2.0) | `curl -fsSL https://x.ai/cli/install.sh \| bash` | [`grok login`](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/02-authentication.md) | [Limited free requests or a plan](https://x.ai/pricing). [API usage](https://docs.x.ai/developers/models) and third-party models may cost extra. |
| [Antigravity CLI](https://antigravity.google/docs/cli/getting-started/) ([Google terms](https://antigravity.google/terms)) | `curl -fsSL https://antigravity.google/cli/install.sh \| bash` | `agy acp --login` | [Personal free tier or Google AI plans](https://antigravity.google/pricing). Sable never switches between Google clients automatically. |
| [Mistral Vibe](https://github.com/mistralai/mistral-vibe) (Apache-2.0) | `uv tool install --python 3.14 mistral-vibe` | `vibe` | Mistral account or API key. [Free Vibe allowance, paid plans or metered usage](https://docs.mistral.ai/admin/billing-usage). |
| [OpenCode v2](https://github.com/anomalyco/opencode) (MIT) | `curl -fsSL https://opencode.ai/v2/install \| bash` | `opencode auth login` | Limited free models, [Go plans](https://opencode.ai/go) or the provider's own rates. |
| [OpenRouter](https://openrouter.ai/docs/use-cases/oauth-pkce) (hosted service) | Uses your installed [Codex CLI](https://github.com/openai/codex) as its engine | Connect in Settings › Accounts with OpenRouter OAuth (PKCE); OpenCode is not needed | [Free models have quotas](https://openrouter.ai/pricing). Paid routes consume credits at model rates, with a fee on credit purchases. |

**OpenRouter** is a provider of its own in Settings › Accounts and the model picker, with the lime mark. **Sign in** starts OpenRouter's official OAuth PKCE flow in your browser: Sable exchanges the one-time code for your own OpenRouter key, checks it with OpenRouter, and saves it encrypted by the system keychain (Electron safeStorage, never Linux's plain-text fallback). The key is never written in clear, logged, or committed; it reaches only the Codex child process through its environment. OpenRouter uses your installed [Codex CLI](https://github.com/openai/codex) as its engine, configured in an isolated folder managed by Sable, so your Codex account and global config are untouched. Models come from OpenRouter's models API. Settings › Usage and the account row show key usage and account credits/usage when OpenRouter returns them. **Sign out** removes the encrypted key and stops the engine. OpenCode is not required.

**Marks and colours**

- Antigravity uses the requested mauve `#6F3B63`; on the ink ground an ivory contour keeps the mark legible without changing its hue.
- Grok Build uses a neutral gray `#7C7C82`, readable on both ink and light grounds (at least 3.2:1 against the app's dark surfaces and the light tones checked).
- Mistral Vibe uses the requested orange `#FB510E`.
- OpenRouter uses the requested lime `#C9FF01`; on a light ground a dark contour keeps the mark legible without changing its hue.
- Model lists (desktop panel, Settings › Models, phone sheet and the chosen-model button) show the model name first, without provider prefixes such as `OpenCode API /` or `OpenRouter ·`. The mark and group heading identify the provider; long names get a wider desktop list, a two-line row on the phone and the full name in a tooltip/title.
- OpenCode keeps its existing mark and plain name colour (its name is no longer sand); its animated field is the warm sand `#D9C3A0`.
- The animated field follows the chosen provider: OpenCode `#D9C3A0`, Antigravity `#6F3B63`, Grok `#7C7C82`, Mistral `#FB510E`, and OpenRouter (including OpenCode's OpenRouter models) `#C9FF01`. Claude Code and Codex keep their fields unchanged.
- Settings › Usage and the bottom-left account menu list Antigravity, Grok, Mistral Vibe, OpenCode and OpenRouter. They show only data the tool or service really reports (OpenCode Go's limits, OpenRouter key usage and account credits from its API, tokens Sable received from the agent's turns); anything unavailable reads "Non communiqué".

**What to expect**

- Sable starts [`grok agent stdio`](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/15-agent-mode.md), [`agy acp`](https://antigravity.google/docs/cli/acp/), [`vibe-acp`](https://docs.mistral.ai/vibe/code/use-vibe-in-other-ides) or [`opencode acp`](https://opencode.ai/docs/acp/). All use the same timeline for streamed text, tool activity, plans and permission requests. The CLI controls what it can do without asking. Review its settings before opening an unfamiliar folder.
- The new CLI entries use their own permission settings. Sable forwards requests and never enables automatic approval for them. OpenCode keeps its existing Build, Plan and Allow all modes. The CLI must confirm Plan before Sable sends in that mode.
- Model choices, effort, commands, context, token counts, USD cost and history depend on what the agent reports. If no model selector is advertised, set the default in the CLI. A rejected selection stops the send. Unsupported resume leaves the saved chat intact. Start a new chat if needed.
- Sable shows OpenCode Go limits when available. Other ACP accounts have no Sable-managed plan windows, automatic account rotation or quota resets. Check the provider's dashboard. Historical transcript usage and cross-agent delegation remain specific to Claude Code and Codex.
- If PATH detection fails, set the relevant variable to the absolute executable path before starting Sable. The overrides are `SABLE_GROK_BIN`, `SABLE_ANTIGRAVITY_BIN`, `SABLE_MISTRAL_BIN` (the `vibe-acp` entry point) and `SABLE_OPENCODE_BIN`. Use an executable path without arguments.

### The phone app

1. Download `Sable-Android-<version>.apk` from the same release onto your Android phone and open it. Android asks once to allow installs from that source (the app is not on the Play Store).
2. In Sable on your computer, open Settings › Phone, turn phone access on and choose "Pair a phone". Scan the code with the app and allow the phone on the computer.
3. The phone reaches the computer on the same Wi-Fi. To use it away from home, install [Tailscale](https://tailscale.com) on both, signed in to the same account, and open the app once at home afterwards: it learns the computer's Tailscale address by itself. Keep the computer on and plugged in (closing a laptop's lid usually puts it to sleep).

A newer APK installs over the old one and keeps the pairing.

## Requirements

- Windows 10 or 11, a recent macOS (experimental), or Ubuntu Desktop x64 (experimental).
- At least one supported coding agent, installed and configured. Each tool manages its own sign-in and billing.
- For the phone app: Android 7 or newer.

## Development

You need Node 22 or newer and pnpm.

```sh
pnpm install
pnpm dev                  # http://localhost:5173, with the bridge attached
pnpm test                 # vitest
pnpm typecheck            # everything, the tests too
pnpm desktop:dist         # Windows installer in release/
pnpm desktop:dist:mac     # on a Mac: disk image and zip for this Mac's chip
```

For **Ubuntu x64**, build on an x64 Ubuntu machine. The checks use Python 3, `file`, `dpkg-deb`, `desktop-file-utils` and `squashfs-tools`. They inspect both packages without starting Sable. The Linux tests use simulated launchers and devices. They do not replace a desktop or phone pairing test.

```sh
pnpm install --frozen-lockfile
npm ci --prefix mobile --ignore-scripts --no-audit --no-fund
pnpm typecheck
pnpm test:linux
pnpm desktop:dist:linux
bash scripts/check-linux.sh
```

The packages and their checksums are in `release-linux/`. The manual [Ubuntu build workflow](.github/workflows/linux.yml) runs these checks and keeps the files as workflow artifacts. It does not publish releases.

The Mac app can only be built on a Mac. The "macOS build" workflow (`.github/workflows/mac.yml`) builds both chips on GitHub's Macs, checks the signature and the bundled agent, starts the app once, and can attach the files to a release.

The tests also cover the phone app's code, so `pnpm test` and `pnpm typecheck` need its packages once: `npm install --prefix mobile`. Building the desktop app does not.

`pnpm dev` runs on your real profile (`~/.sable`). For experiments, `node scripts/dev-test.mjs` starts the same server on a throwaway folder. `pnpm desktop:pack` builds `release/win-unpacked/Sable.exe` without an installer.

In a dev build the scripted Demo agent is available, so you can work on the interface without spending quota. In the browser console, `sable.demo('refactor the session module')` opens a Demo session and sends a prompt; keywords in the prompt pick what the Demo does, for example `chart`, `form`, `dashboard`, `agent`, `progress`, `fleet` or `marathon`.

The phone app lives in `mobile/` (Capacitor and React). `npm install` and `npm run apk` there build a debug APK (needs the Android SDK and a JDK 21); `npm run dev` serves it in a browser for quick work.

Architecture, conventions and design rules are in [CLAUDE.md](CLAUDE.md).

## How it is built

Sable is one process. Vite serves the interface, and a **bridge** (the `server/` folder) is attached to the same process. The bridge owns all state. The interface is a view: it calls RPC methods and applies the events the bridge sends back over a WebSocket at `/__sable`.

```
Electron shell (electron/)        window, menus, updates, keep-awake
        |
Bridge (server/)                  sessions, accounts, limits, providers, services
   |  providers/   claude.ts (Claude Agent SDK), codex.ts (codex app-server),
   |               opencode.ts (shared ACP adapter), demo.ts (scripted)
   |  core/        runtime (timeline, prompts, queue, background work), limit policy,
   |               account moves, reset dialog, lanes, race, check, commit draft
   |  services/    files, git, pull requests, terminal, usage, limits, phone, devices,
   |               updates, customize
        |  WebSocket /__sable, RPC methods defined in shared/protocol.ts
Interface (src/)                  React 19 + TypeScript + zustand
   |  state/       store, actions (everything the UI may ask the bridge), hooks
   |  features/    one folder per area (timeline, composer, rail, sidebar, settings...)
   |  ui/, icons/, art/, styles/   primitives, icons, backdrop and motion, tokens
Phone app (mobile/)               Capacitor + React, talks to the bridge's phone service
```

Every agent is normalised into one timeline model (`TimelineItem`: user, text, thinking, tool, notice, turn). The interface never branches on the provider except for marks and colour.

| Concern | Where |
| --- | --- |
| Shared contract (RPC methods, types) | `shared/protocol.ts` |
| Bridge, RPC handlers, sessions | `server/app.ts` |
| Session timeline and queue | `server/core/runtime.ts` |
| Limits and account switching | `server/core/limit-policy.ts`, `server/accounts/folders.ts` |
| Account order (use first) | `shared/use-first.ts`, `src/features/accounts/order.ts` |
| Moving a chat to another account | `server/core/move-context.ts`, `server/accounts/handover.ts` |
| Limit reset in Claude Code's dialog | `server/core/reset-console.ts`, `server/util/console.ts` |
| Claude Code, Codex, ACP agents, Demo | `server/providers/claude.ts`, `codex.ts`, `opencode.ts`, `demo.ts` |
| Pull requests, commit draft | `server/services/pulls.ts`, `server/core/commit-draft.ts` |
| Customize Sable | `server/services/custom.ts`, `src/features/customize/` |
| Conversation view (turns, steps, live line, navigator) | `src/features/timeline/` |
| Store and actions | `src/state/store.ts`, `src/state/actions.ts` |
| Design tokens and primitives | `src/styles/tokens.css`, `src/styles/ui.css`, `src/ui/` |
| Phone app | `mobile/src/` |

## Notes for agents working on this repo

Read [CLAUDE.md](CLAUDE.md) first: the architecture notes, the working rules and the design language (monochrome surfaces, no new colours, no emoji, sentence case, no decoration on controls). The rules that matter most:

- **One dev server.** One is usually already running on `http://localhost:5173` (or 5174): reuse it. `pnpm dev` uses the real profile in `~/.sable`; for tests and screenshots use `node scripts/dev-test.mjs`, which uses a throwaway folder.
- **The Demo agent, not real turns.** Real agent turns spend the owner's quota, and so do the smoke scripts in `scripts/`: run them only with an explicit go-ahead.
- **Shared files need a reason.** `shared/`, `src/state`, `src/styles`, `src/ui`, `src/icons`, `src/art` and `src/app` are shared; change them only when the task calls for it.
- **The store, narrowly.** Subscribe to what you show (`useStore(s => s.data[id]?.items[itemId])`). Items are immutable: change one by replacing it. Use `rev` or `changedSince`, never item identity, to see changes.
- **Platform guards.** Windows-only and macOS-only calls sit behind a `process.platform` check. Never touch signing identities.
- **Check before you finish:** `pnpm typecheck` and `pnpm test`. For interface work, look at the result: `node scripts/shot.mjs` takes headless screenshots, and `http://localhost:5173/?gallery` shows every control in every state.

## Trademarks

Sable is an independent project and is not affiliated with or endorsed by Anthropic or OpenAI. Claude and Claude Code are trademarks of Anthropic; OpenAI and Codex are trademarks of OpenAI. The Claude and Codex marks shown next to each agent come from [`@lobehub/icons-static-svg`](https://github.com/lobehub/lobe-icons) (MIT) and are used only to identify those products. OpenCode is an independent open-source project; its mark in Sable is plain geometry, used only to identify it.

## License

[MIT](LICENSE)
