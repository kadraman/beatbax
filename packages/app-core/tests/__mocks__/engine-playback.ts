export class Player {
  muted = new Set<number>();
  solo: number | null = null;
  onComplete: (() => void) | null = null;
  onRepeat: (() => void) | null = null;
  onPositionChange: ((channelId: number, eventIndex: number, totalEvents: number) => void) | null = null;
  onWarn?: (warning: { component: string; message: string }) => void;
  constructor(_ctx?: any) {}
  playbackPass: { startTime: number; stepSeconds: number; lengthSteps: number } | null = null;
  audioCurrentTime = 0;
  async playAST(_song: any, _options?: { lengthSteps?: number }) { return; }
  getPlaybackPass() {
    return this.playbackPass ? { ...this.playbackPass } : null;
  }
  getAudioCurrentTime() { return this.audioCurrentTime; }
  stop() {
    this.playbackPass = null;
    return;
  }
  setMasterVolume(_v: number) { return; }
  setPerChannelAnalyser(_enabled: boolean) { return; }
  getMasterGain() { return { gain: { value: 1 } }; }
  setChannelVolume(_id: number, _volume: number) { return; }
}
export default { Player };
