/**
 * Features that are built but not shown yet.
 *
 *   booking  Flights and stays. Off until the search uses real prices (a live travel API);
 *            today its results are generated on the phone, so showing them would present made-up
 *            airlines and hotels as real. A test keeps this off while the provider is the sample one.
 */
export const features = {
  booking: false,
} as const;
