/**
 * Always-on microphone for the hands-free voice conversation.
 *
 * - Keeps the microphone open for the whole conversation and hands over each
 *   thing the user says as a 16 kHz mono WAV (which Gemini accepts and every
 *   browser can make), as soon as they pause.
 * - Keeps the last moment of audio before speech is detected, so the first
 *   word is not cut off.
 * - Exposes live frequency data so the UI can draw a waveform.
 */
import { SpeechDetector, type DetectorMode } from './speechDetector';

export interface VoiceListenerCallbacks {
  /** The user started talking */
  onSpeechStart?: () => void;
  /** The user paused after talking: here is what they said */
  onUtterance?: (wav: Blob) => void;
  /** What sounded like speech was too short (a cough, a click) */
  onDiscard?: () => void;
  /** Nobody has spoken for a while */
  onIdle?: () => void;
}

const TARGET_SAMPLE_RATE = 16000;
// Audio kept from before speech is detected; covers the detector's start delay,
// which is longer when the user interrupts the guide
const PRE_ROLL_MS = 1500;
const BLOCK_SIZE = 1024;

// Runs on the audio thread: posts the microphone's samples (mixed to mono) in blocks
const CAPTURE_WORKLET = `
class PcmCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(${BLOCK_SIZE});
    this.filled = 0;
  }
  process(inputs) {
    const input = inputs[0];
    if (input && input.length > 0) {
      const channels = input.length;
      const frames = input[0].length;
      for (let i = 0; i < frames; i++) {
        let sum = 0;
        for (let c = 0; c < channels; c++) sum += input[c][i];
        this.block[this.filled++] = sum / channels;
        if (this.filled === this.block.length) {
          this.port.postMessage(this.block, [this.block.buffer]);
          this.block = new Float32Array(${BLOCK_SIZE});
          this.filled = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('pcm-capture', PcmCapture);
`;

export class VoiceListener {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private capture: AudioWorkletNode | null = null;
  private frequencyData: Uint8Array<ArrayBuffer> = new Uint8Array(0);
  private timeData: Uint8Array<ArrayBuffer> = new Uint8Array(0);
  private detector = new SpeechDetector();
  private sampleRate = 48000;
  private preRoll: Float32Array[] = [];
  private preRollSamples = 0;
  private utterance: Float32Array[] = [];
  private closed = false;

  constructor(private callbacks: VoiceListenerCallbacks = {}) {}

  static isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      !!navigator.mediaDevices?.getUserMedia &&
      typeof window.AudioContext !== 'undefined' &&
      typeof window.AudioWorkletNode !== 'undefined'
    );
  }

  /** Ask for the microphone and start listening. Throws if permission is refused. */
  async open(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({
      // Echo cancellation also removes the guide's own voice from the speakers
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    if (this.closed) return this.release();

    const context = new AudioContext();
    this.context = context;
    if (context.state === 'suspended') await context.resume();
    this.sampleRate = context.sampleRate;

    const workletUrl = URL.createObjectURL(new Blob([CAPTURE_WORKLET], { type: 'application/javascript' }));
    try {
      await context.audioWorklet.addModule(workletUrl);
    } finally {
      URL.revokeObjectURL(workletUrl);
    }
    if (this.closed) return this.release();

    const source = context.createMediaStreamSource(this.stream);
    this.analyser = context.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.75;
    source.connect(this.analyser);
    this.frequencyData = new Uint8Array(this.analyser.frequencyBinCount);
    this.timeData = new Uint8Array(this.analyser.fftSize);

    this.capture = new AudioWorkletNode(context, 'pcm-capture', { channelCountMode: 'explicit', channelCount: 1 });
    this.capture.port.onmessage = (e: MessageEvent<Float32Array>) => this.handleBlock(e.data);
    source.connect(this.capture);
    // Browsers only run audio nodes that lead to the speakers; a muted gain keeps it silent
    const mute = context.createGain();
    mute.gain.value = 0;
    this.capture.connect(mute).connect(context.destination);
  }

  get mode(): DetectorMode {
    return this.detector.mode;
  }

  /**
   * `listen`: waiting for the user. `bargeIn`: the guide is talking, only clear
   * speech interrupts it. `paused`: ignore the microphone (waiting for an answer).
   */
  setMode(mode: DetectorMode): void {
    this.detector.setMode(mode);
    if (mode === 'paused') this.utterance = [];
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

  /** Stop listening and release the microphone */
  close(): void {
    this.closed = true;
    this.callbacks = {};
    this.release();
  }

  private handleBlock(block: Float32Array) {
    if (this.closed) return;
    let sum = 0;
    for (let i = 0; i < block.length; i++) sum += block[i] * block[i];
    const rms = Math.sqrt(sum / block.length);

    if (this.detector.inSpeech) {
      this.utterance.push(block);
    } else {
      this.preRoll.push(block);
      this.preRollSamples += block.length;
      const keep = (PRE_ROLL_MS / 1000) * this.sampleRate;
      while (this.preRoll.length > 1 && this.preRollSamples - this.preRoll[0].length >= keep) {
        this.preRollSamples -= this.preRoll.shift()!.length;
      }
    }

    switch (this.detector.process(rms, (block.length / this.sampleRate) * 1000)) {
      case 'speech-start':
        // The pre-roll already holds this block and the moments before it
        this.utterance = this.preRoll;
        this.preRoll = [];
        this.preRollSamples = 0;
        this.callbacks.onSpeechStart?.();
        break;
      case 'speech-end': {
        const samples = concat(this.utterance);
        this.utterance = [];
        this.callbacks.onUtterance?.(encodeWav(samples, this.sampleRate));
        break;
      }
      case 'discard':
        this.utterance = [];
        this.callbacks.onDiscard?.();
        break;
      case 'idle':
        this.callbacks.onIdle?.();
        break;
    }
  }

  private release() {
    if (this.capture) {
      this.capture.port.onmessage = null;
      this.capture.disconnect();
      this.capture = null;
    }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.context?.close().catch(() => undefined);
    this.context = null;
    this.analyser = null;
    this.preRoll = [];
    this.preRollSamples = 0;
    this.utterance = [];
  }
}

function concat(blocks: Float32Array[]): Float32Array {
  const out = new Float32Array(blocks.reduce((n, b) => n + b.length, 0));
  let offset = 0;
  for (const b of blocks) {
    out.set(b, offset);
    offset += b.length;
  }
  return out;
}

/** Average groups of samples down to the target rate (plenty for speech) */
function downsample(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate <= toRate) return input;
  const ratio = fromRate / toRate;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    out[i] = sum / Math.max(1, end - start);
  }
  return out;
}

/** Encode mono samples as a 16 kHz, 16-bit PCM WAV */
export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const mono = downsample(samples, sampleRate, TARGET_SAMPLE_RATE);
  const rate = Math.min(sampleRate, TARGET_SAMPLE_RATE);
  const length = mono.length;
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
