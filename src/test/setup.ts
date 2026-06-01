import '@testing-library/jest-dom';
import { vi, beforeEach } from 'vitest';

// Mock fetch globally
global.fetch = vi.fn();

// Mock BroadcastChannel (not available in jsdom)
class MockBroadcastChannel {
  static instances: Map<string, MockBroadcastChannel[]> = new Map();
  onmessage: ((e: MessageEvent) => void) | null = null;

  constructor(public readonly name: string) {
    if (!MockBroadcastChannel.instances.has(name)) {
      MockBroadcastChannel.instances.set(name, []);
    }
    MockBroadcastChannel.instances.get(name)!.push(this);
  }

  postMessage(data: unknown) {
    const peers = MockBroadcastChannel.instances.get(this.name) ?? [];
    peers.forEach((ch) => {
      if (ch !== this && ch.onmessage) {
        ch.onmessage(new MessageEvent('message', { data }));
      }
    });
  }

  close() {
    const peers = MockBroadcastChannel.instances.get(this.name);
    if (peers) {
      const idx = peers.indexOf(this);
      if (idx >= 0) peers.splice(idx, 1);
    }
  }
}

// Reset between tests to prevent state leakage
beforeEach(() => {
  MockBroadcastChannel.instances.clear();
  localStorage.clear();
});

(global as any).BroadcastChannel = MockBroadcastChannel;
