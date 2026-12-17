import type { BookingProvider } from './provider';
import { sampleProvider } from './sampleProvider';

/**
 * The provider the app searches with. It is the sample provider until a real travel API sits
 * behind our own server; swapping it is a one-line change here. While it is the sample one,
 * `features.booking` must stay off (enforced by __tests__/appStoreReady.test.ts).
 */
export const bookingProvider: BookingProvider = sampleProvider;
