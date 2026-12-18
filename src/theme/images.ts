import type { CoverKey, DestinationKey } from '@/models';
import { isPlacePhoto } from '@/logic/places';

/**
 * Original AI-generated travel photography bundled with the app (see docs/licenses.md).
 * No third-party photos are used, so there is nothing to attribute beyond our own credit.
 */
export const images = {
  homeHero: require('../../assets/images/home-hero.jpg'),
  plan: require('../../assets/images/onboarding-plan.jpg'),
  swipe: require('../../assets/images/onboarding-swipe.jpg'),
  budget: require('../../assets/images/onboarding-budget.jpg'),
  story: require('../../assets/images/onboarding-story.jpg'),
} as const;

/** The bundled photos, each used only as the cover of the destination it shows. */
export const covers: Record<CoverKey, number> = {
  kyoto: images.homeHero,
  amalfi: images.plan,
  cappadocia: images.swipe,
  rome: images.budget,
  maldives: images.story,
};

/**
 * A trip's cover, always a photo of its own destination: the saved place photo when it is a real
 * one, else the bundled photo when the trip is to that bundled destination. Otherwise null, and the
 * screen looks one up (`useTripPhoto`) or shows no photo. It never borrows another city's photo,
 * so the saved `coverKey` is ignored for every other destination.
 */
export function tripCover(trip: { coverKey: CoverKey; coverUrl?: string | null; destinationKey: DestinationKey }): number | { uri: string } | null {
  if (trip.coverUrl && isPlacePhoto(trip.coverUrl)) return { uri: trip.coverUrl };
  return trip.destinationKey !== 'other' && trip.destinationKey in covers ? covers[trip.destinationKey as CoverKey] : null;
}
