// Lightweight local Web Audio synthesizer for tactile switch feedback (zero external assets)
let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {
      // Ignore autoplay resume errors
    });
  }
  return sharedAudioCtx;
}

/**
 * Plays a short, crisp mechanical switch click.
 * turningOn = true produces a slightly tighter upward detent click;
 * turningOn = false produces a slightly deeper release click.
 */
export function playTactileToggleSound(turningOn: boolean): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    // 1. Short tonal mechanical body pulse
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    const startFreq = turningOn ? 520 : 340;
    const endFreq = turningOn ? 180 : 120;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.032);

    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.linearRampToValueAtTime(0.09, now + 0.004);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);

    // 2. Crisp transient click snap (filtered micro-noise burst)
    const sampleCount = Math.floor(ctx.sampleRate * 0.014);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const decay = 1 - i / sampleCount;
      channel[i] = (Math.random() * 2 - 1) * decay * decay;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(turningOn ? 2400 : 1550, now);
    filter.Q.setValueAtTime(1.8, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(turningOn ? 0.12 : 0.09, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.014);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.015);
  } catch {
    // Fail silently if audio output is restricted
  }
}
