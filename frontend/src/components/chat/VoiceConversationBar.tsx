/**
 * Bottom bar shown during a hands-free voice conversation. Replaces the text
 * input so the chat stays visible above it; shows what the guide is doing and
 * a live waveform of the microphone.
 */
import React, { useEffect, useRef } from 'react';
import { Loader2, Mic, PhoneOff, SkipForward, Volume2 } from 'lucide-react';
import type { ConversationStage } from '../../hooks/useVoiceConversation';

export interface VoiceBarLabels {
  starting: string;
  waiting: string;
  hearing: string;
  thinking: string;
  speaking: string;
  preparing: string;
  skip: string;
  interruptHint: string;
  endConversation: string;
}

interface BandSource {
  getBands(bands: number): number[];
}

interface VoiceConversationBarProps {
  stage: ConversationStage;
  listener: BandSource | null;
  labels: VoiceBarLabels;
  /** The answer's voice is still being fetched */
  speechLoading: boolean;
  onSkip: () => void;
  onEnd: () => void;
}

const BARS = 32;

const Waveform: React.FC<{ source: BandSource | null; active: boolean }> = ({ source, active }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const levelsRef = useRef<number[]>(new Array(BARS).fill(0));

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let frame = 0;
    let t = 0;
    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Mirror the bands so the wave is symmetric around the centre
      const half = BARS / 2;
      const bands = active && source ? source.getBands(half) : new Array(half).fill(0);
      const targets = [...bands.slice().reverse(), ...bands];
      t += 0.05;
      const levels = levelsRef.current;
      for (let i = 0; i < BARS; i++) {
        // Ease towards the target so the bars move smoothly; keep a small idle ripple
        const idle = active ? 0.06 + 0.04 * Math.sin(t * 2 + i * 0.5) : 0.04;
        const target = Math.max(idle, targets[i]);
        levels[i] += (target - levels[i]) * (target > levels[i] ? 0.5 : 0.15);
      }

      const gap = 3;
      const barWidth = (width - gap * (BARS - 1)) / BARS;
      const gradient = ctx.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, '#f97316');
      gradient.addColorStop(0.5, '#ef4444');
      gradient.addColorStop(1, '#db2777');
      ctx.fillStyle = gradient;
      for (let i = 0; i < BARS; i++) {
        const barHeight = Math.max(3, levels[i] * height);
        const x = i * (barWidth + gap);
        const y = (height - barHeight) / 2;
        const r = Math.min(barWidth / 2, 3);
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, r);
        ctx.fill();
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [source, active]);

  return <canvas ref={canvasRef} className="w-full h-10" aria-hidden="true" />;
};

const STATUS_KEYS: Record<Exclude<ConversationStage, 'off'>, keyof VoiceBarLabels> = {
  starting: 'starting',
  waiting: 'waiting',
  hearing: 'hearing',
  thinking: 'thinking',
  speaking: 'speaking',
};

const VoiceConversationBar: React.FC<VoiceConversationBarProps> = ({
  stage,
  listener,
  labels,
  speechLoading,
  onSkip,
  onEnd,
}) => {
  if (stage === 'off') return null;
  const preparing = stage === 'speaking' && speechLoading;
  const status = preparing ? labels.preparing : labels[STATUS_KEYS[stage]];
  const micLive = stage === 'waiting' || stage === 'hearing' || stage === 'speaking';

  return (
    <div
      className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-r from-orange-50 via-white to-rose-50 px-3 py-2.5 sm:px-4 shadow-sm"
      role="status"
      aria-live="polite"
    >
      <div className="relative flex items-center justify-center w-11 h-11 shrink-0">
        {stage === 'hearing' && <span className="absolute inset-0 rounded-full bg-orange-400/30 animate-ping" />}
        <div className="relative w-11 h-11 rounded-full bg-emerald-800 flex items-center justify-center shadow-md">
          {stage === 'starting' || stage === 'thinking' || preparing ? (
            <Loader2 className="w-5 h-5 text-white animate-spin" />
          ) : stage === 'speaking' ? (
            <Volume2 className="w-5 h-5 text-white" />
          ) : (
            <Mic className="w-5 h-5 text-white" />
          )}
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-semibold text-stone-800 truncate">{status}</p>
          <p className="hidden md:block text-xs text-stone-500 truncate">{labels.interruptHint}</p>
        </div>
        <Waveform source={listener} active={micLive} />
      </div>

      {stage === 'speaking' && (
        <button
          type="button"
          onClick={onSkip}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 bg-white text-stone-700 text-sm hover:bg-stone-100 shrink-0"
          title={labels.skip}
        >
          <SkipForward className="w-4 h-4" />
          <span className="hidden sm:inline">{labels.skip}</span>
        </button>
      )}
      <button
        type="button"
        onClick={onEnd}
        className="flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 shadow-md shrink-0"
        title={labels.endConversation}
        aria-label={labels.endConversation}
      >
        <PhoneOff className="w-4 h-4" />
        <span className="hidden sm:inline">{labels.endConversation}</span>
      </button>
    </div>
  );
};

export default VoiceConversationBar;
