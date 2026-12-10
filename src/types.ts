export const STAGES = ["Dream", "Plan", "Go", "Remember"] as const;
export type Stage = (typeof STAGES)[number];
export type Status = "Upcoming" | "Ongoing" | "Past";
export type Choice = "yes" | "no" | "must";
export type CoverKey = "kyoto" | "rome" | "balloons" | "lisbon";

export type User = {
  id: string;
  name: string;
  email: string;
  password: string;
};

export type Member = {
  id: string;
  name: string;
  color: string;
};

export type Trip = {
  id: string;
  name: string;
  place: string;
  start: string;
  end: string;
  stage: Stage;
  code: string;
  cover: CoverKey;
  members: Member[];
  flight: { from: string; to: string; when: string; airline: string };
  stay: { name: string; status: string };
  deadlineAt?: number;
  deadlineLabel?: string;
};

export type ItineraryItem = {
  id: string;
  tripId: string;
  day: string;
  time: string;
  title: string;
  place: string;
};

export type Expense = {
  id: string;
  tripId: string;
  title: string;
  cents: number;
  payerId: string;
  participantIds: string[];
  day: string;
  emoji: string;
};

export type Post = {
  id: string;
  tripId: string;
  authorId: string;
  text: string;
  at: number;
};

export type Place = {
  id: string;
  tripId: string;
  title: string;
  blurb: string;
  cover: CoverKey;
};

export type PackItem = {
  id: string;
  tripId: string;
  label: string;
  done: boolean;
};

export type Votes = Record<string, Record<string, Choice>>;
