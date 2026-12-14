import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import type { TUI } from '@earendil-works/pi-tui';

// Accept one 7-bit Sixel DCS only. Check actual runs as well as declared size.
export function parseSixel(bytes: Buffer, maxWidth: number, maxHeight: number) {
  if (bytes.length > 1024 * 1024) throw new Error('Sixel exceeds 1 MiB');
  const match = /^\x1bP(?:0?;?[012]?;?0?)q([\x20-\x7e\r\n]+)\x1b\\[\r\n]*$/.exec(bytes.toString('latin1'));
  if (!match) throw new Error('Expected one Sixel image');
  const body = match[1].replace(/[\r\n]/g, '');
  const raster = /^"1;1;(\d{1,4});(\d{1,4})/.exec(body);
  if (raster && (+raster[1] > maxWidth || +raster[2] > maxHeight)) throw new Error('Raster too large');
  const token = /#\d{1,3}(?:;[12];\d{1,3};\d{1,3};\d{1,3})?|[$-]|(?:!(\d{1,4}))?([?-~])/y;
  let x = 0, y = 0, drawn = false;
  token.lastIndex = raster?.[0].length ?? 0;
  while (token.lastIndex < body.length) {
    const part = token.exec(body);
    if (!part) throw new Error('Invalid Sixel data');
    if (part[0] === '-') y += 6;
    if (part[0] === '-' || part[0] === '$') x = 0;
    if (!part[2]) continue;
    const bits = part[2].charCodeAt(0) - 63;
    x += Number(part[1] ?? 1);
    if (x > maxWidth || y + Math.max(1, 32 - Math.clz32(bits)) > maxHeight || Number(part[1]) === 0)
      throw new Error('Sixel outside widget');
    if (bits) drawn = true;
  }
  if (!drawn) throw new Error('Empty Sixel image');
  return '\x1bP0;1;0q' + body.replace(/-+$/, '') + '\x1b\\';
}

import type { Mood } from './state.ts';

const moods: Mood[] = ['idle', 'thinking', 'tool', 'waiting', 'done', 'error'];

export async function loadImages(w: number, h: number, signal: AbortSignal) {
  const images = new Map<Mood, string>();
  await Promise.all(moods.map(async mood => {
    const path = new URL(`./images/${mood}.sixel`, import.meta.url);
    try {
      const bytes = await readFile(path, { signal });
      images.set(mood, parseSixel(bytes, w * 10, h * 5));
    } catch {
      // Skip missing or invalid images without affecting the other states.
    }
  }));
  return images;
}

export function imageWidget(tui: TUI) {
  if (!/^foot(-direct)?$/.test(process.env.TERM ?? '') || process.env.TMUX) return;
  let images: Map<Mood, string> | undefined;
  const terminal = tui.terminal;
  const id = randomUUID();
  const prefix = `\x1b]777;${id};`;
  const marker = new RegExp(`${prefix}([0-4]);[0-9]+\x07`, 'g');
  let image: string | undefined;
  let size = '';
  let job: AbortController | undefined;
  let version = 0;
  // Pi counts DCS payload as visible text. Expand only our own zero-width tokens
  // Paint only at the last dirty row, after Pi has cleared earlier rows.
  const original = terminal.write;
  function write(data: string) {
    const last = data.lastIndexOf(prefix);
    if (last >= 0) data = data.replace(marker, (_, y, offset) => {
      if (!image || offset !== last) return '';
      const up = y === '0' ? '' : `\x1b[${y}A`;
      return `\x1b7${up}\x1b[11D${image}\x1b8`;
    });
    original.call(terminal, data);
  }
  const off = tui.addInputListener(data => {
    const match = /^\x1b\[6;(\d+);(\d+)t$/.exec(data);
    if (!match || size === data) return;
    const h = Number(match[1]), w = Number(match[2]);
    if (!h || !w || h > 128 || w > 64) return;
    size = data;
    job?.abort();
    images = undefined;
    image = undefined;
    job = new AbortController();
    const { signal } = job;
    loadImages(w, h, signal).then(result => {
      if (signal.aborted) return;
      images = result;
      if (terminal.write === original) terminal.write = write;
      tui.requestRender();
    });
  });
  const query = () => terminal.write('\x1b[16t');
  const initial = setTimeout(query, 100);
  process.stdout.on('resize', query);
  return {
    render(mood: Mood) {
      const next = images?.get(mood);
      if (next !== image) version++;
      image = next;
      if (!image || tui.hasOverlay()) return;
      return Array.from({ length: 5 }, (_, y) => ' '.repeat(12) + `${prefix}${y};${version}\x07`);
    },
    dispose() {
      clearTimeout(initial);
      process.stdout.off('resize', query);
      off();
      job?.abort();
      image = undefined;
      if (terminal.write === write) terminal.write = original;
    },
  };
}
