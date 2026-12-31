const { contextBridge, ipcRenderer } = require('electron');

const tell = name => (...args) => ipcRenderer.send(name, ...args);
const hear = name => fn => ipcRenderer.on(name, (_, data) => fn(data));
contextBridge.exposeInMainWorld('village', {
  ready: tell('ready'), open: tell('open'), start: tell('start'), remove: tell('remove'), rename: tell('rename'), close: tell('close'), dismiss: tell('dismiss'),
  input: tell('input'), resize: tell('resize'), link: tell('link'), menu: tell('menu'), roomMenu: tell('roomMenu'), savePostcard: tell('savePostcard'), onPostcard: hear('postcard'),
  saveSettings: tell('settings'), choose: () => ipcRenderer.invoke('choose'), onSettings: hear('settings'),
  onState: hear('state'), onOutput: hear('output'), onClear: hear('clear'),
});
