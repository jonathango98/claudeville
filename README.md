# Claudeville

**Know which Claude Code session is waiting for you.** Every session is a robot. Every project is a room. Free, open source, for Mac.

![An alert arrives while you are in another app. One shortcut opens the robot that needs you, you answer, and it goes back to work.](docs/loop.gif)

- **It tells you why.** An alert arrives within seconds, with the reason, such as a permission prompt or a question. You also hear about a session that has been quiet for 10 minutes.
- **One key takes you there.** <kbd>⌃</kbd> <kbd>⌥</kbd> <kbd>J</kbd> in any app opens the session that has waited longest. Press it again for the next one.
- **Your terminal stays yours.** Click a robot to jump to its own Terminal or iTerm2 tab. Background sessions open inside the app.
- **Always in sight.** A robot in the menu bar shows how many sessions need you, and so does the Dock icon.
- **Rooms that know your project.** A game gets an arcade cabinet, a Rust project a crab tank, a robot project an assembly arm.

![Five project rooms, each with its own main piece and a robot at work or asleep](docs/screenshot.png)

[Install](#install) · [Usage](#usage) · [What it touches](#what-it-touches) · [Settings](#settings)

## Requirements

- macOS
- [Node.js](https://nodejs.org) 22.12 or newer
- [Claude Code](https://claude.com/claude-code), up to date and signed in

## Install

```bash
git clone https://github.com/jonathango98/claudeville.git
cd claudeville
npm install
npm run app
open dist/Claudeville-darwin-*/Claudeville.app
```

Keep the app in `dist` so it can rebuild itself after an update. For quick access, drag it to the Dock.

## Usage

| To | Do this |
| --- | --- |
| Look around first | With no sessions, a demo house appears. Click the red room. |
| Start a session | Click **New** and pick a folder |
| Open a session | Click its robot |
| Open the session that has needed you longest | Press <kbd>⌃</kbd> <kbd>⌥</kbd> <kbd>J</kbd> in any app. Press again for the next one. |
| Rename a session | Double-click its name in the list beside an open conversation |
| Move a room | Drag it |
| Save a picture of a room | Right-click the room, then choose **Postcard**. Names stay off it unless you choose **Postcard with name**. A room you designed keeps what you wrote in it. |
| End a session | Right-click its robot |

Sessions running in a terminal also appear. Clicking one shows its tab in Terminal or iTerm2, and brings any other app to the front. The first time, macOS asks you to allow it. Sessions inside tmux can't be found this way. To move a session into Claudeville, type `/bg` in its terminal.

## What it touches

| | |
| --- | --- |
| **Reads** | The session list and usage limits from your own `claude` command, the programs running on your Mac (to find a session's tab), and the names of the files at the top of each project. |
| **Sends** | Nothing of its own. Claude Code talks to Anthropic as usual, and Homebrew downloads Claude updates if you turn that on. |
| **Never** | Reads your login, approves anything for you, or collects statistics. |

## Settings

Open **Claudeville → Settings…** or press <kbd>⌘</kbd> <kbd>,</kbd>.

| Setting | What it does |
| --- | --- |
| Projects | The folder that holds your projects. Projects elsewhere still get a room. |
| Groups | Folders that hold several projects, separated by commas. Each project inside gets its own room. |
| Moved | Projects you moved, one `old = new` per line, so older sessions show in the new room. |
| Work folder | The project folder that uses a second Claude account. |
| Work config | That account's `CLAUDE_CONFIG_DIR`, such as `~/.claude-work`. |
| Auto-sleep | Stops sessions after 30 idle minutes to free memory. Opening one wakes it. Off by default. |
| Update Claude | Upgrades the Homebrew `claude-code@latest` cask when the app opens. Off by default. |

## Update

```bash
git pull
npm install
```

Then choose **Claudeville → Refresh**.

## Design your own rooms

Add rooms to `src/ui/mine.js`, which is created by `npm install` and ignored by git. Use the `'.'` room in `src/ui/rooms.js` as an example, and find ready-made furniture in `src/ui/kit.js`.

Preview a room without opening the app:

```bash
npm run preview -- room.png my-project
```

## Development

| Command | What it does |
| --- | --- |
| `npm start` | Runs the app without building it |
| `npm test` | Runs the tests |
| `npm run app` | Builds the app into `dist` |
| `npm run web` | Builds the website into `dist/web`, from `web` and the app's own rooms |

## License

[MIT](LICENSE)

Claudeville is an unofficial project. It is not made or endorsed by Anthropic.
