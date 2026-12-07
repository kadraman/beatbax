/**
 * Visual command registry (117 T009). A single place where a Visual surface
 * (context menu, keyboard, drag) registers named commands and dispatches them,
 * so every gesture runs identical code.
 */

export interface VisualCommand {
  id: string;
  label: string;
  /** Human-readable shortcut hint shown next to the command (e.g. "Ctrl+D"). */
  shortcut?: string;
  /** Return false to disable the command. */
  enabled: () => boolean;
  run: () => void;
}

export class VisualCommandRegistry {
  private commands = new Map<string, VisualCommand>();

  /** Register a command; returns an unregister function. */
  register(command: VisualCommand): () => void {
    this.commands.set(command.id, command);
    return () => {
      if (this.commands.get(command.id) === command) this.commands.delete(command.id);
    };
  }

  get(id: string): VisualCommand | undefined {
    return this.commands.get(id);
  }

  list(): VisualCommand[] {
    return [...this.commands.values()];
  }

  /** Run a command by id; returns false when missing or disabled. */
  run(id: string): boolean {
    const command = this.commands.get(id);
    if (!command || !command.enabled()) return false;
    command.run();
    return true;
  }
}
