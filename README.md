# Claudeville

A Mac app that shows your Claude Code sessions as robots in a house. Each project gets a room. Click a robot to open its conversation.

![Claudeville](screenshot.png)

Unofficial. Not made or endorsed by Anthropic.

## Requirements

- A Mac
- [Node](https://nodejs.org) 22.12 or newer
- [Claude Code](https://claude.com/claude-code), up to date and signed in

## Install

```bash
git clone https://github.com/jonathango98/claudeville.git
cd claudeville
npm install
npm run app
open dist/Claudeville-darwin-*/Claudeville.app
```

Keep the app inside `dist` so it can update itself. Drag it to the Dock to keep it handy.

## Use

- **New** starts a session in a folder you pick.
- Double-click a name in the list to rename a session.
- Drag a room to move it.
- Sessions running in a terminal appear too. Type `/bg` there to open them here.

The **Claudeville** menu has the settings:

- **Projects Folder**: where your projects live. It starts as `~/projects`. Projects anywhere else still get a room.
- **Auto-Sleep**: stops sessions that sat idle for 30 minutes, to free memory. Opening one wakes it. Off by default.
- **Update Claude Code**: upgrades the Homebrew `claude-code@latest` cask when the app opens. Off by default.

## Update

```bash
git pull && npm install
```

Then choose **Refresh** in the Claudeville menu.

## Customize

Edit `ui/mine.js` to design rooms, group projects, or add a second Claude account. Git ignores it.

Preview a room with `npm run preview -- room.png my-project`.
