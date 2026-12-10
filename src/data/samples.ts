import { isoOffset } from "../format";
import type { Expense, ItineraryItem, Member, PackItem, Place, Post, Trip, User, Votes } from "../types";

const CREW: Member[] = [
  { id: "maya", name: "Maya", color: "#F2C14E" },
  { id: "kenji", name: "Kenji", color: "#7EB6FF" },
  { id: "priya", name: "Priya", color: "#F5A3C7" },
  { id: "leo", name: "Leo", color: "#9BE7C4" },
  { id: "noah", name: "Noah", color: "#E7B089" },
];

export type DemoData = {
  trips: Trip[];
  items: ItineraryItem[];
  expenses: Expense[];
  posts: Post[];
  places: Place[];
  packing: PackItem[];
  votes: Votes;
};

export function buildDemo(user: User): DemoData {
  const me: Member = { id: user.id, name: user.name, color: "#D6F25A" };
  const crew = [me, ...CREW];
  const everyone = crew.map((member) => member.id);
  const kyotoStart = isoOffset(-1);
  const kyotoEnd = isoOffset(4);
  const romeStart = isoOffset(18);
  const romeEnd = isoOffset(23);
  const balloonStart = isoOffset(40);
  const balloonEnd = isoOffset(44);
  const lisbonStart = isoOffset(-20);
  const lisbonEnd = isoOffset(-15);

  const trips: Trip[] = [
    {
      id: "kyoto",
      name: "Kyoto in bloom",
      place: "Kyoto",
      start: kyotoStart,
      end: kyotoEnd,
      stage: "Go",
      code: "KYOTO1",
      cover: "kyoto",
      members: crew,
      flight: { from: "AUS", to: "KIX", when: kyotoStart, airline: "Paper Crane Air" },
      stay: { name: "Machiya townhouse", status: "Confirmed" },
    },
    {
      id: "rome",
      name: "Rome with the crew",
      place: "Rome",
      start: romeStart,
      end: romeEnd,
      stage: "Plan",
      code: "ROME26",
      cover: "rome",
      members: crew,
      flight: { from: "AUS", to: "FCO", when: romeStart, airline: "Paper Crane Air" },
      stay: { name: "Trastevere apartment", status: "Hold" },
      deadlineAt: Date.now() + 90_000,
      deadlineLabel: "Villa pool day",
    },
    {
      id: "cappa",
      name: "Cappadocia at dawn",
      place: "Göreme",
      start: balloonStart,
      end: balloonEnd,
      stage: "Dream",
      code: "CAPPA1",
      cover: "balloons",
      members: crew,
      flight: { from: "AUS", to: "ASR", when: balloonStart, airline: "Paper Crane Air" },
      stay: { name: "Cave hotel", status: "Idea" },
    },
    {
      id: "lisbon",
      name: "Lisbon, slowly",
      place: "Lisbon",
      start: lisbonStart,
      end: lisbonEnd,
      stage: "Remember",
      code: "LISBO1",
      cover: "lisbon",
      members: crew,
      flight: { from: "AUS", to: "LIS", when: lisbonStart, airline: "Paper Crane Air" },
      stay: { name: "Alfama flat", status: "Done" },
    },
  ];

  const items: ItineraryItem[] = [
    { id: "k1", tripId: "kyoto", day: kyotoStart, time: "11:00", title: "Arrive at KIX", place: "Kansai airport" },
    { id: "k2", tripId: "kyoto", day: isoOffset(0), time: "14:00", title: "Kiyomizu-dera", place: "Higashiyama" },
    { id: "k3", tripId: "kyoto", day: isoOffset(1), time: "09:30", title: "Fushimi Inari", place: "Fushimi" },
    { id: "k4", tripId: "kyoto", day: isoOffset(2), time: "13:00", title: "Arashiyama bamboo", place: "Arashiyama" },
    { id: "r1", tripId: "rome", day: romeStart, time: "16:00", title: "Check in", place: "Trastevere" },
    { id: "r2", tripId: "rome", day: isoOffset(19), time: "10:00", title: "Colosseum", place: "Monti" },
    { id: "c1", tripId: "cappa", day: balloonStart, time: "05:30", title: "Balloon at sunrise", place: "Göreme" },
    { id: "l1", tripId: "lisbon", day: lisbonStart, time: "18:00", title: "Miradouro sunset", place: "Alfama" },
  ];

  const expenses: Expense[] = [
    { id: "e1", tripId: "kyoto", title: "Lunch at Nishiki Market", cents: 10800, payerId: "kenji", participantIds: everyone, day: isoOffset(0), emoji: "🍜" },
    { id: "e2", tripId: "kyoto", title: "Taxi to Fushimi Inari", cents: 2460, payerId: user.id, participantIds: [user.id, "maya", "kenji"], day: isoOffset(0), emoji: "🚕" },
    { id: "e3", tripId: "kyoto", title: "Machiya townhouse", cents: 132000, payerId: "maya", participantIds: everyone, day: kyotoStart, emoji: "🏠" },
    { id: "e4", tripId: "rome", title: "Apartment hold", cents: 48000, payerId: "priya", participantIds: everyone, day: romeStart, emoji: "🛏️" },
    { id: "e5", tripId: "lisbon", title: "Pastéis and coffee", cents: 3600, payerId: user.id, participantIds: everyone, day: lisbonStart, emoji: "🥐" },
  ];

  const posts: Post[] = [
    { id: "p1", tripId: "kyoto", authorId: "maya", text: "Train to Fushimi is on the plan. Leave the house by 9.", at: Date.now() - 3600_000 },
    { id: "p2", tripId: "kyoto", authorId: "kenji", text: "Nishiki lunch is logged. I paid, split six ways.", at: Date.now() - 1800_000 },
    { id: "p3", tripId: "rome", authorId: "priya", text: "Villa pool day needs a yes before the timer runs out or we drop it.", at: Date.now() - 600_000 },
    { id: "p4", tripId: "lisbon", authorId: "leo", text: "Tram 28 photos are on the story board.", at: Date.now() - 86400_000 * 16 },
  ];

  const places: Place[] = [
    { id: "pk1", tripId: "kyoto", title: "Kiyomizu-dera", blurb: "Wooden stage over the hillside", cover: "kyoto" },
    { id: "pk2", tripId: "kyoto", title: "Arashiyama", blurb: "Bamboo grove, early", cover: "lisbon" },
    { id: "pk3", tripId: "kyoto", title: "Nishiki Market", blurb: "Walk-and-eat lunch", cover: "rome" },
    { id: "pr1", tripId: "rome", title: "Villa pool day", blurb: "Quiet afternoon outside the city", cover: "rome" },
    { id: "pr2", tripId: "rome", title: "Trastevere dinner", blurb: "One long table, no splitter drama", cover: "kyoto" },
    { id: "pc1", tripId: "cappa", title: "Sunrise balloons", blurb: "The reason for the trip", cover: "balloons" },
    { id: "pl1", tripId: "lisbon", title: "Alfama walk", blurb: "Already happened", cover: "lisbon" },
  ];

  const packing: PackItem[] = [
    { id: "pack1", tripId: "kyoto", label: "Rail pass", done: true },
    { id: "pack2", tripId: "kyoto", label: "Comfortable shoes", done: false },
    { id: "pack3", tripId: "rome", label: "Plug adapter", done: false },
    { id: "pack4", tripId: "cappa", label: "Warm layer for dawn", done: false },
  ];

  const votes: Votes = {
    pk1: { maya: "yes", kenji: "must", priya: "yes" },
    pk2: { maya: "yes", leo: "no" },
    pr1: { maya: "must", noah: "yes", leo: "no" },
    pc1: { kenji: "must", priya: "yes", leo: "yes" },
  };

  return { trips, items, expenses, posts, places, packing, votes };
}
