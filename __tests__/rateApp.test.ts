// Storage wiring for the review prompt. The gate itself is covered in
// rateGate.test.ts; this guards what happens when a read fails.
const mockStore = new Map<string, string>();
let mockFailReads = false;
let mockWrites = 0;

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (key: string) => {
      if (mockFailReads) throw new Error('storage unavailable');
      return mockStore.get(key) ?? null;
    },
    setItem: async (key: string, value: string) => {
      mockWrites += 1;
      mockStore.set(key, value);
    },
  },
}));
jest.mock('expo-store-review', () => ({
  isAvailableAsync: async () => false,
  requestReview: async () => {},
}));

import { recordAppOpen, recordSessionCompleted } from '../lib/rateApp';

const KEY = '@simply_ambient_rate_v1';

describe('review prompt storage', () => {
  beforeEach(() => {
    mockStore.clear();
    mockFailReads = false;
    mockWrites = 0;
  });

  it('counts opens and sessions', async () => {
    await recordAppOpen();
    await recordAppOpen();
    await recordSessionCompleted();
    const state = JSON.parse(mockStore.get(KEY)!);
    expect(state.opens).toBe(2);
    expect(state.sessions).toBe(1);
  });

  it('keeps the stored state when a read fails', async () => {
    const prompted = JSON.stringify({ firstOpenAt: 1000, opens: 9, sessions: 4, promptedAt: 5000 });
    mockStore.set(KEY, prompted);
    mockFailReads = true;
    await recordAppOpen();
    await recordSessionCompleted();
    expect(mockWrites).toBe(0);
    // Still marked as prompted, so the review dialog cannot fire again.
    expect(mockStore.get(KEY)).toBe(prompted);
  });
});
