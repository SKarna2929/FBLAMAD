import { StayPreview } from '@/components/booking/StayPreview';
import { Sheet } from '@/components/Sheet';
import { isSaved } from '@/logic/saved';
import type { Trip } from '@/models';
import type { StayListing, StayQuery } from '@/models/booking';
import { addStayToPlan } from '@/services/booking';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { useSavedStore } from '@/stores/savedStore';
import { toast } from '@/stores/toastStore';
import { announce } from './bookingShared';

/** Shared "save or add to plan" for a stay. Returns the actions so a tab can use them inline too. */
export function useStayActions(trip: Trip | null) {
  const items = useSavedStore((s) => s.items);
  const toggle = useSavedStore((s) => s.toggle);
  return {
    saved: (id: string) => (trip ? isSaved(items, trip.id, 'stay', id) : false),
    toggleSave: (listing: StayListing, query: StayQuery, nights: number) => {
      if (!trip) return;
      const was = isSaved(items, trip.id, 'stay', listing.id);
      toggle({ kind: 'stay', tripId: trip.id, listing, query, nights, savedAt: Date.now() });
      announce(was ? `${listing.name} removed from Saved.` : `${listing.name} saved.`);
    },
    /** Puts the stay on the plan; true when it worked. */
    add: (listing: StayListing, query: StayQuery): boolean => {
      if (!trip) return false;
      try {
        addStayToPlan(trip, listing, query);
        haptic.success();
        toast(`${listing.name} is on the plan as a proposed stay.`, { tone: 'success' });
        return true;
      } catch (e) {
        toast(errorMessage(e), { tone: 'error' });
        return false;
      }
    },
  };
}

/** A stay in a sheet (from Explore or Saved): its summary with Save and Add to plan. */
export function StaySheet({ trip, stay, onClose }: { trip: Trip; stay: { listing: StayListing; query: StayQuery; nights: number } | null; onClose: () => void }) {
  const actions = useStayActions(trip);
  return (
    <Sheet visible={stay !== null} onClose={onClose} title={stay?.listing.name ?? 'Stay'} subtitle={stay ? `${stay.nights} ${stay.nights === 1 ? 'night' : 'nights'} · ${stay.query.guests} ${stay.query.guests === 1 ? 'guest' : 'guests'}` : undefined}>
      {stay ? (
        <StayPreview
          framed={false}
          listing={stay.listing}
          nights={stay.nights}
          saved={actions.saved(stay.listing.id)}
          onToggleSave={() => actions.toggleSave(stay.listing, stay.query, stay.nights)}
          onAdd={() => {
            if (actions.add(stay.listing, stay.query)) onClose();
          }}
        />
      ) : null}
    </Sheet>
  );
}
