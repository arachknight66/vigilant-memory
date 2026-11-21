export const READING_SOUNDS_AVAILABLE = false;

const STORAGE_KEY = 'dogear-reading-sounds';
let context: AudioContext | undefined;
let playing: AudioBufferSourceNode | undefined;
const buffers: Partial<Record<ReaderSound, AudioBuffer>> = {};

type ReaderSound = 'page' | 'bookmark';

export function readingSoundsEnabled(): boolean {
  if (!READING_SOUNDS_AVAILABLE) return false;
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

export function setReadingSoundsEnabled(enabled: boolean): boolean {
  if (!READING_SOUNDS_AVAILABLE) return false;
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
    if (enabled) playReaderSound('page');
    else playing?.stop();
  } catch {
    // Reading still works when storage is blocked.
  }
  return readingSoundsEnabled();
}

function createSound(audio: AudioContext, sound: ReaderSound): AudioBuffer {
  const duration = sound === 'page' ? 0.14 : 0.075;
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * duration), audio.sampleRate);
  const samples = buffer.getChannelData(0);
  let previousNoise = 0;
  for (let index = 0; index < samples.length; index++) {
    const position = index / samples.length;
    const noise = Math.random() * 2 - 1;
    previousNoise += (noise - previousNoise) * (sound === 'page' ? 0.13 : 0.045);
    const envelope = Math.sin(Math.PI * position) ** 2;
    const flutter = sound === 'page' ? 0.72 + 0.28 * Math.sin(position * 29) : 1 - position;
    samples[index] = previousNoise * envelope * flutter * 0.24;
  }
  return buffer;
}

export function playReaderSound(sound: ReaderSound): void {
  if (!readingSoundsEnabled() || typeof AudioContext === 'undefined') return;
  try {
    const audio = context ??= new AudioContext();
    const play = () => {
      if (!readingSoundsEnabled() || audio.state !== 'running') return;
      playing?.stop();
      const source = audio.createBufferSource();
      source.buffer = buffers[sound] ??= createSound(audio, sound);
      source.connect(audio.destination);
      source.addEventListener('ended', () => {
        source.disconnect();
        if (playing === source) playing = undefined;
      }, { once: true });
      source.start();
      playing = source;
    };
    if (audio.state === 'running') play();
    else void audio.resume().then(play).catch(() => {});
  } catch {
    // Audio is optional on browsers that deny playback.
  }
}
