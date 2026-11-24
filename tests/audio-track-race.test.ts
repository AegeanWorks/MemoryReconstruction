import { afterEach, describe, expect, it, vi } from 'vitest';
import { Sound } from '../src/audio/Sound';
import { musicUrls } from '../src/audio/music';

class FakeParam {
  value = 0;
  setValueAtTime(): this {
    return this;
  }
  linearRampToValueAtTime(): this {
    return this;
  }
  cancelScheduledValues(): this {
    return this;
  }
  setTargetAtTime(): this {
    return this;
  }
}

class FakeNode {
  gain = new FakeParam();
  frequency = new FakeParam();
  detune = new FakeParam();
  buffer: unknown = null;
  loop = false;
  connect(target: unknown): unknown {
    return target;
  }
  disconnect(): void {}
  start(): void {}
  stop(): void {}
}

class FakeContext {
  currentTime = 1;
  sampleRate = 48_000;
  state = 'running';
  destination = new FakeNode();
  createGain = (): FakeNode => new FakeNode();
  createBufferSource = (): FakeNode => new FakeNode();
  createBuffer = (_channels: number, length: number): { getChannelData: () => Float32Array } => ({
    getChannelData: () => new Float32Array(length),
  });
  decodeAudioData = (): Promise<AudioBuffer> => Promise.resolve({ duration: 1 } as AudioBuffer);
  resume = (): Promise<void> => Promise.resolve();
  suspend = (): Promise<void> => Promise.resolve();
}

type TrackHandle = { id: string };
const playing = (sound: Sound): string | undefined =>
  (sound as unknown as { track?: TrackHandle }).track?.id;

const flush = async (): Promise<void> => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};

function harness() {
  const gates = new Map<string, (response: Response) => void>();
  vi.stubGlobal('window', { AudioContext: FakeContext });
  vi.stubGlobal(
    'fetch',
    (url: string) =>
      new Promise<Response>((resolve) => {
        gates.set(url, resolve);
      })
  );
  const sound = new Sound();
  sound.unlock();
  const deliver = async (id: string): Promise<void> => {
    const url = musicUrls(id)[0];
    const resolve = gates.get(url);
    expect(resolve, `pending fetch for ${url}`).toBeDefined();
    resolve?.({
      ok: true,
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(16)),
    } as Response);
    await flush();
  };
  return { sound, deliver };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('music track requests are last-writer-wins', () => {
  it('a stale decode resolving last cannot replace the newer track', async () => {
    const { sound, deliver } = harness();
    sound.playMusic('ruins', 'ambient');
    sound.playMusic('forest', 'ambient');
    await deliver('forest-ambient');
    expect(playing(sound)).toBe('forest-ambient');
    await deliver('ruins-ambient');
    expect(playing(sound)).toBe('forest-ambient');
  });

  it('stopMusic cancels an in-flight decode', async () => {
    const { sound, deliver } = harness();
    sound.playMusic('ruins', 'ambient');
    sound.stopMusic();
    await deliver('ruins-ambient');
    expect(playing(sound)).toBeUndefined();
  });
});
