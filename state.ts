export type Mood = 'idle' | 'thinking' | 'tool' | 'waiting' | 'done' | 'error';

export class PetState {
  running = false;
  waiting = false;
  tools = new Set<string>();
  failed = false;
  flash: 'done' | 'error' | undefined;

  get mood(): Mood {
    if (this.waiting) return 'waiting';
    if (this.flash) return this.flash;
    if (this.tools.size) return 'tool';
    return this.running ? 'thinking' : 'idle';
  }

  start() {
    this.running = true;
    this.failed = false;
    this.flash = undefined;
    this.tools.clear();
  }

  finishTool(id: string, error: boolean) {
    this.tools.delete(id);
    if (error) this.flash = 'error';
  }

  settle(aborted: boolean) {
    this.running = false;
    this.tools.clear();
    this.flash = aborted ? undefined : this.failed || this.flash === 'error' ? 'error' : 'done';
  }
}
