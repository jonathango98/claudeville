// Your own setup. `npm install` copies this file to ui/mine.js, which git ignores. Edit that copy.

// Folders inside your projects folder that hold projects of their own, each with its own room: ['clients']
export const FOLDERS = [];

// Projects that moved, so their older sessions join the new room: { 'old-name': 'clients/new-name' }
export const MOVED = {};

// A second Claude account for one of your project folders: { folder: 'work', config: '.claude-work' }
// `config` is that account's CLAUDE_CONFIG_DIR, inside your home folder.
export const WORK = undefined;

// Rooms you designed, by project folder. The '.' room in ui/rooms.js shows how one is built.
export const ROOMS = {};
