let context;

const phrases = {
  focus: [587.33, 880],
  locked: [207.65, 155.56],
  open: [587.33, 739.99, 880, 1174.66, 1479.98],
  threshold: [440],
};

export function playChime(name) {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    context ??= new Audio();
    if (context.state === 'suspended') context.resume().catch(() => {});
    const now = context.currentTime;
    phrases[name].forEach((frequency, index) => {
      const start = now + 0.077 * index;
      const duration = name === 'open' ? 0.55 : 0.21;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      oscillator.type = name === 'locked' ? 'triangle' : 'sine';
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.077 / (1 + index * 0.17), start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.01);
    });
  } catch {
    // Sound is optional on devices with limited audio support.
  }
}
