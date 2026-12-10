export type RootStackParamList = {
  Welcome: undefined;
  Auth: { mode: "in" | "up" };
  Main: undefined;
  Trip: { tripId: string };
  Budget: { tripId: string };
  Feed: { tripId?: string };
  NewTrip: undefined;
  Deck: { tripId: string };
  Book: { tripId: string; kind: "flight" | "stay" };
};

export type TabParamList = {
  Home: undefined;
  Schedule: undefined;
  Wallet: undefined;
  Chat: undefined;
  You: undefined;
};
