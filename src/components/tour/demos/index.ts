import type { ComponentType } from 'react';

import { FeedDemo, ChecklistDemo, BookingDemo, FlightsDemo } from './feedDemos';
import type { DemoId } from './ids';
import { MemoryDemo, RecapShareDemo } from './memoryDemos';
import { BudgetDemo, ExpenseSplitDemo, PrivateCapDemo, ReceiptPhotoDemo, ScanBillDemo, SettleUpDemo } from './moneyDemos';
import { ClashDemo, CopilotDemo, DecisionDemo, GroupDeckDemo, ItineraryDemo, SwipeDemo } from './planDemos';
import { EasyModeDemo, NeedsDemo } from './profileDemos';
import { CrewDemo, DestinationDemo, InviteDemo, JoinCodeDemo, ReplayDemo, RolesDemo, StagesDemo, TabsDemo } from './tripsDemos';
import type { DemoProps } from './types';

export { DEMO_HEIGHT, type DemoProps } from './types';

/** The looping mini-demo for each id. A missing one is a type error. */
export const DEMOS: Record<DemoId, ComponentType<DemoProps>> = {
  crew: CrewDemo,
  destination: DestinationDemo,
  joinCode: JoinCodeDemo,
  stages: StagesDemo,
  tabs: TabsDemo,
  replay: ReplayDemo,
  swipe: SwipeDemo,
  groupDeck: GroupDeckDemo,
  copilot: CopilotDemo,
  itinerary: ItineraryDemo,
  clash: ClashDemo,
  decision: DecisionDemo,
  budget: BudgetDemo,
  privateCap: PrivateCapDemo,
  expenseSplit: ExpenseSplitDemo,
  scanBill: ScanBillDemo,
  receiptPhoto: ReceiptPhotoDemo,
  settleUp: SettleUpDemo,
  feed: FeedDemo,
  checklist: ChecklistDemo,
  booking: BookingDemo,
  flights: FlightsDemo,
  memory: MemoryDemo,
  recapShare: RecapShareDemo,
  roles: RolesDemo,
  invite: InviteDemo,
  easyMode: EasyModeDemo,
  needs: NeedsDemo,
};
