import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { listProcesses } from './sessions.js';

const run = promisify(execFile);

// Terminal apps that can say which tab has a tty. Any other app is only brought to the front.
const SCRIPTS = {
  Terminal: `on run argv
  tell application "Terminal"
    repeat with w in windows
      repeat with t in tabs of w
        if tty of t is item 1 of argv then
          set selected of t to true
          set miniaturized of w to false
          set frontmost of w to true
          activate
          return "found"
        end if
      end repeat
    end repeat
  end tell
end run`,
  iTerm: `on run argv
  tell application "iTerm"
    repeat with w in windows
      repeat with t in tabs of w
        repeat with s in sessions of t
          if tty of s is item 1 of argv then
            tell w to select
            tell t to select
            tell s to select
            activate
            return "found"
          end if
        end repeat
      end repeat
    end repeat
  end tell
end run`,
};

// The app a process runs in, such as /Applications/iTerm.app: the outermost one among its parents.
export function appOf(pid, processes) {
  const byPid = new Map(processes.map(p => [p.pid, p]));
  let app;
  for (let p = byPid.get(byPid.get(pid)?.ppid); p; p = byPid.get(p.ppid)) app = p.command.match(/^(\/.*?\.app)\/Contents\//)?.[1] ?? app;
  return app;
}

// Brings the tab a session runs in to the front. Returns what went wrong, if anything did.
export async function showTab(pid) {
  const app = appOf(pid, await listProcesses());
  if (!app) return 'Could not find its tab. Type /bg there to open it here.';
  const name = app.match(/([^/]+)\.app$/)[1];
  if (SCRIPTS[name]) {
    const tty = (await run('/bin/ps', ['-o', 'tty=', '-p', String(pid)])).stdout.trim();
    try {
      const { stdout } = await run('/usr/bin/osascript', ['-e', SCRIPTS[name], `/dev/${tty}`], { timeout: 60_000 }); // the first time, macOS asks you to allow this
      if (stdout.trim() === 'found') return;
    } catch (e) {
      if (/-1743/.test(e.stderr)) return `Allow Claudeville to control ${name} in System Settings, Privacy & Security, Automation`;
      console.error(e);
    }
  }
  await run('/usr/bin/open', [app]);
}
