/** Strip the last extension from a native dialog basename, preserving dotfiles. */
export function midiImportBasename(name: string): string {
  const extension = name.lastIndexOf('.');
  return extension > 0 && name !== '..' ? name.slice(0, extension) : name;
}

export function companionConfigName(midiName: string): string {
  return `${midiImportBasename(midiName)}.import.json`;
}
