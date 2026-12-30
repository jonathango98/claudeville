// Paints rooms off the main thread: one takes a few tenths of a second.
import { render } from './iso.js';
import { build } from './rooms.js';

self.onmessage = ({ data: { id, name, tags } }) => {
  const art = render(build(id, name, tags));
  self.postMessage({ id, art }, ['lit', 'dim', 'shell', 'depth', 'owner'].map(k => art[k].buffer));
};
