import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { truncateToWidth } from '@earendil-works/pi-tui';
import { PetState } from './state.ts';
import { quote } from './quotes.ts';
import { imageWidget } from './image.ts';

const key = 'yajusen-pi';

export default function extension(pi: ExtensionAPI) {
  let active = false;
  let state = new PetState();
  let refresh = () => {};
  let expiry: ReturnType<typeof setTimeout> | undefined;

  function update() {
    if (!active) return;
    clearTimeout(expiry);
    if (state.flash) {
      expiry = setTimeout(() => {
        state.flash = undefined;
        refresh();
      }, state.running ? 1500 : 4000);
    }
    refresh();
  }

  pi.on('session_start', (_, ctx) => {
    if (ctx.mode !== 'tui') return;
    active = true;
    state = new PetState();
    ctx.ui.setWidget(key, (tui, theme) => {
      const image = imageWidget(tui);
      let mood = state.mood;
      let speech = quote(mood);
      refresh = () => {
        if (mood === state.mood) return;
        mood = state.mood;
        speech = quote(mood);
        tui.requestRender();
      };
      return {
        invalidate() {},
        dispose() {
          image?.dispose();
          refresh = () => {};
        },
        render(width) {
          const compact = width < 30 || tui.terminal.rows < 18;
          if (width < 1) return [];
          const label = theme.fg(mood === 'error' ? 'error' : 'accent', speech.label);
          const lines = compact ? undefined : image?.render(mood);
          if (!lines) return [truncateToWidth(`${label}  ${speech.line}`, width)];
          lines[1] += '  ' + truncateToWidth(label, width - 14);
          lines[3] += '  ' + truncateToWidth(speech.line, width - 14);
          return lines;
        },
      };
    });
  });
  pi.on('session_shutdown', (_, ctx) => {
    active = false;
    clearTimeout(expiry);
    if (ctx.mode === 'tui') ctx.ui.setWidget(key, undefined);
  });
  pi.on('agent_start', () => { state.start(); update(); });
  pi.on('ui_prompt_start', () => { state.waiting = true; refresh(); });
  pi.on('ui_prompt_end', () => { state.waiting = false; refresh(); });
  pi.on('tool_execution_start', e => { state.tools.add(e.toolCallId); refresh(); });
  pi.on('tool_execution_end', e => { state.finishTool(e.toolCallId, e.isError); update(); });
  pi.on('message_end', ({ message }) => {
    if (message.role === 'assistant') state.failed = message.stopReason === 'error';
  });
  pi.on('agent_settled', e => { state.settle(e.aborted); update(); });
}
