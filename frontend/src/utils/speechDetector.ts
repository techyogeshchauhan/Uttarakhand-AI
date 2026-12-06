/**
 * Decides when someone starts and stops talking, from the microphone's
 * loudness (RMS) alone. It has no browser dependencies so it can be tested
 * with synthetic input.
 *
 * - Learns the room's background noise level and only counts sound well above
 *   it as speech, so a fan or traffic does not keep it listening forever.
 * - In `bargeIn` mode (the guide is talking) it needs louder and longer speech,
 *   so the guide's own voice leaking from the speakers does not interrupt it.
 */

export type DetectorMode = 'listen' | 'bargeIn' | 'paused';
export type DetectorEvent = 'speech-start' | 'speech-end' | 'discard' | 'idle';

// Speech must be at least this loud (RMS, 0..1) and this many times the noise floor.
// While the guide talks, the browser's echo cancellation also turns the user's
// voice down (about 3-4x in testing), so the barge-in level cannot be much
// higher than the normal one; the longer hold and the adaptive floor keep the
// guide's own leftover echo from interrupting it.
export const MIN_START_LEVEL = 0.03;
export const START_FLOOR_FACTOR = 3;
export const MIN_BARGE_IN_LEVEL = 0.035;
export const BARGE_IN_FLOOR_FACTOR = 4;
// ...for this long before it counts as the start of speech
export const START_SUSTAIN_MS = 200;
export const BARGE_IN_SUSTAIN_MS = 300;
// Speech has ended after this long below END_LEVEL_RATIO x the start level
export const END_LEVEL_RATIO = 0.6;
export const SILENCE_MS = 1200;
// Shorter bursts (a cough, a click) are thrown away
export const MIN_SPEECH_MS = 400;
// Very long speech is sent anyway
export const MAX_UTTERANCE_MS = 45000;
// Stop the conversation when nobody speaks for this long
export const IDLE_MS = 20000;
// The noise floor falls quickly and rises slowly, and even more slowly during
// speech, so talking barely moves it but a steady new noise is learned
const FLOOR_RISE_MS = 6000;
const FLOOR_RISE_IN_SPEECH_MS = 15000;
const FLOOR_FALL_MS = 60;
const FLOOR_MIN = 0.003;
const FLOOR_MAX = 0.05;
const INITIAL_FLOOR = 0.01;

export class SpeechDetector {
  private floor = INITIAL_FLOOR;
  private currentMode: DetectorMode = 'listen';
  private speaking = false;
  private aboveMs = 0; // recent time above the start level, before speech starts
  private voicedMs = 0; // time above the end level within the current speech
  private quietMs = 0; // time below the end level since the last voiced moment
  private utteranceMs = 0;
  private idleMs = 0;

  get mode(): DetectorMode {
    return this.currentMode;
  }

  /** True between 'speech-start' and 'speech-end' / 'discard' */
  get inSpeech(): boolean {
    return this.speaking;
  }

  get noiseFloor(): number {
    return this.floor;
  }

  /**
   * Switching to `listen` or `bargeIn` keeps speech that is already in
   * progress; `paused` drops it.
   */
  setMode(mode: DetectorMode): void {
    this.currentMode = mode;
    this.aboveMs = 0;
    this.idleMs = 0;
    if (mode === 'paused') this.speaking = false;
  }

  /** The level speech must reach to start, in the current mode */
  startLevel(): number {
    return this.currentMode === 'bargeIn'
      ? Math.max(MIN_BARGE_IN_LEVEL, this.floor * BARGE_IN_FLOOR_FACTOR)
      : Math.max(MIN_START_LEVEL, this.floor * START_FLOOR_FACTOR);
  }

  /** Feed one block of audio's RMS level and its duration; returns what happened, if anything */
  process(rms: number, durationMs: number): DetectorEvent | null {
    this.updateFloor(rms, durationMs);
    if (this.currentMode === 'paused') return null;
    const startLevel = this.startLevel();

    if (!this.speaking) {
      // Leaky count, so a brief dip inside a word does not reset it
      this.aboveMs = rms > startLevel ? this.aboveMs + durationMs : Math.max(0, this.aboveMs - durationMs);
      const sustain = this.currentMode === 'bargeIn' ? BARGE_IN_SUSTAIN_MS : START_SUSTAIN_MS;
      if (this.aboveMs >= sustain) {
        this.speaking = true;
        this.voicedMs = this.aboveMs;
        this.utteranceMs = this.aboveMs;
        this.quietMs = 0;
        this.aboveMs = 0;
        this.idleMs = 0;
        return 'speech-start';
      }
      if (this.currentMode === 'listen') {
        this.idleMs += durationMs;
        if (this.idleMs >= IDLE_MS) {
          this.idleMs = 0;
          return 'idle';
        }
      }
      return null;
    }

    this.utteranceMs += durationMs;
    if (rms > startLevel * END_LEVEL_RATIO) {
      this.voicedMs += durationMs;
      this.quietMs = 0;
    } else {
      this.quietMs += durationMs;
    }
    if (this.quietMs >= SILENCE_MS || this.utteranceMs >= MAX_UTTERANCE_MS) {
      this.speaking = false;
      this.idleMs = 0;
      return this.voicedMs >= MIN_SPEECH_MS ? 'speech-end' : 'discard';
    }
    return null;
  }

  private updateFloor(rms: number, durationMs: number) {
    const tau = rms < this.floor ? FLOOR_FALL_MS : this.speaking ? FLOOR_RISE_IN_SPEECH_MS : FLOOR_RISE_MS;
    const alpha = 1 - Math.exp(-durationMs / tau);
    this.floor = Math.min(FLOOR_MAX, Math.max(FLOOR_MIN, this.floor + (rms - this.floor) * alpha));
  }
}
