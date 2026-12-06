/**
 * Microphone recorder for the voice assistant.
 *
 * - Exposes live frequency data so the UI can draw a waveform that follows
 *   the speaker's voice.
 * - Stops by itself after the speaker goes quiet, or after a time limit.
 * - Produces a 16 kHz mono WAV, which every browser can make and Gemini
 *   accepts (MediaRecorder's own webm/mp4 output differs per browser).
 */

export interface VoiceRecorderOptions {
  /** Stop after this much silence once speech has been heard */
  silenceMs?: number;
  /** Give up if nothing is said for this long */
  noSpeechMs?: number;
  /** Hard limit on recording length */
  maxMs?: number;
  /** Called when the recorder decides to stop on its own */
  onAutoStop?: (reason: 'silence' | 'no-speech' | 'max-length') => void;
}

const TARGET_SAMPLE_RATE = 16000;
// RMS level (0..1) above which we treat the input as speech
const SPEECH_LEVEL = 0.035;

export class VoiceRecorder {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private frequencyData: Uint8Array<ArrayBuffer> = new Uint8Array(0);
  private timeData: Uint8Array<ArrayBuffer> = new Uint8Array(0);
  private monitorTimer: number | null = null;
  private startedAt = 0;
  private lastSpeechAt = 0;
  private heardSpeech = false;
  private options: Required<Omit<VoiceRecorderOptions, 'onAutoStop'>> & Pick<VoiceRecorderOptions, 'onAutoStop'>;

  constructor(options: VoiceRecorderOptions = {}) {
    this.options = {
      silenceMs: options.silenceMs ?? 1600,
      noSpeechMs: options.noSpeechMs ?? 8000,
      maxMs: options.maxMs ?? 45000,
      onAutoStop: options.onAutoStop,
    };
  }

  static isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      !!navigator.mediaDevices?.getUserMedia &&
      typeof window.MediaRecorder !== 'undefined' &&
      typeof window.AudioContext !== 'undefined'
    );
  }

  /** Ask for the microphone and start recording. Throws if permission is refused. */
  async start(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });

    this.context = new AudioContext();
    const source = this.context.createMediaStreamSource(this.stream);
    this.analyser = this.context.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.75;
    source.connect(this.analyser);
    this.frequencyData = new Uint8Array(this.analyser.frequencyBinCount);
    this.timeData = new Uint8Array(this.analyser.fftSize);

    this.chunks = [];
    this.recorder = new MediaRecorder(this.stream);
    this.recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
    this.recorder.start(250);

    this.startedAt = performance.now();
    this.lastSpeechAt = this.startedAt;
    this.heardSpeech = false;
    this.monitorTimer = window.setInterval(() => this.monitor(), 100);
  }

  /** Current input level, 0..1 */
  getLevel(): number {
    if (!this.analyser) return 0;
    this.analyser.getByteTimeDomainData(this.timeData);
    let sum = 0;
    for (let i = 0; i < this.timeData.length; i++) {
      const v = (this.timeData[i] - 128) / 128;
      sum += v * v;
    }
    return Math.sqrt(sum / this.timeData.length);
  }

  /**
   * Loudness in `bands` frequency bands covering the speech range, each 0..1.
   * Used to draw the waveform.
   */
  getBands(bands: number): number[] {
    if (!this.analyser) return new Array(bands).fill(0);
    this.analyser.getByteFrequencyData(this.frequencyData);
    // Speech energy sits in roughly the lowest 40% of bins at this FFT size
    const usable = Math.floor(this.frequencyData.length * 0.4);
    const per = Math.max(1, Math.floor(usable / bands));
    const out: number[] = [];
    for (let b = 0; b < bands; b++) {
      let max = 0;
      for (let i = b * per; i < (b + 1) * per; i++) max = Math.max(max, this.frequencyData[i]);
      out.push(max / 255);
    }
    return out;
  }

  get elapsedMs(): number {
    return this.startedAt ? performance.now() - this.startedAt : 0;
  }

  get hasHeardSpeech(): boolean {
    return this.heardSpeech;
  }

  private monitor() {
    const now = performance.now();
    if (this.getLevel() > SPEECH_LEVEL) {
      this.heardSpeech = true;
      this.lastSpeechAt = now;
    }
    const { silenceMs, noSpeechMs, maxMs, onAutoStop } = this.options;
    let reason: 'silence' | 'no-speech' | 'max-length' | null = null;
    if (now - this.startedAt > maxMs) reason = 'max-length';
    else if (this.heardSpeech && now - this.lastSpeechAt > silenceMs) reason = 'silence';
    else if (!this.heardSpeech && now - this.startedAt > noSpeechMs) reason = 'no-speech';
    if (reason) {
      this.clearMonitor();
      onAutoStop?.(reason);
    }
  }

  /** Stop recording and return the audio as a 16 kHz mono WAV */
  async stop(): Promise<Blob> {
    this.clearMonitor();
    const recorder = this.recorder;
    if (!recorder) throw new Error('Recorder was not started');

    const recorded = await new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(this.chunks, { type: recorder.mimeType }));
      if (recorder.state !== 'inactive') recorder.stop();
      else resolve(new Blob(this.chunks, { type: recorder.mimeType }));
    });
    this.release();
    return toWav(recorded);
  }

  /** Stop and throw the recording away */
  cancel(): void {
    this.clearMonitor();
    if (this.recorder && this.recorder.state !== 'inactive') {
      this.recorder.onstop = null;
      this.recorder.stop();
    }
    this.release();
  }

  private clearMonitor() {
    if (this.monitorTimer !== null) {
      window.clearInterval(this.monitorTimer);
      this.monitorTimer = null;
    }
  }

  private release() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.context?.close().catch(() => undefined);
    this.context = null;
    this.analyser = null;
    this.recorder = null;
  }
}

/** Decode whatever MediaRecorder produced and re-encode as 16 kHz mono 16-bit WAV */
async function toWav(recorded: Blob): Promise<Blob> {
  const data = await recorded.arrayBuffer();
  // decodeAudioData resamples to the context's rate
  const decoder = new OfflineAudioContext(1, 1, TARGET_SAMPLE_RATE);
  const buffer = await decoder.decodeAudioData(data);

  const length = buffer.length;
  const mono = new Float32Array(length);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const channel = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) mono[i] += channel[i] / buffer.numberOfChannels;
  }

  const rate = buffer.sampleRate;
  const out = new DataView(new ArrayBuffer(44 + length * 2));
  const writeString = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) out.setUint8(offset + i, text.charCodeAt(i));
  };
  writeString(0, 'RIFF');
  out.setUint32(4, 36 + length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  out.setUint32(16, 16, true); // PCM chunk size
  out.setUint16(20, 1, true); // PCM format
  out.setUint16(22, 1, true); // mono
  out.setUint32(24, rate, true);
  out.setUint32(28, rate * 2, true); // byte rate
  out.setUint16(32, 2, true); // block align
  out.setUint16(34, 16, true); // bits per sample
  writeString(36, 'data');
  out.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) {
    const s = Math.max(-1, Math.min(1, mono[i]));
    out.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([out], { type: 'audio/wav' });
}
