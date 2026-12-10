import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { buildDemo } from "./data/samples";
import type { Choice, CoverKey, Expense, ItineraryItem, PackItem, Place, Post, Stage, Trip, User, Votes } from "./types";

const KEY = "twg-demo-v1";

const SAMPLE_IDS = ["kyoto", "rome", "cappa", "lisbon"];

type Persisted = {
  user: User | null;
  users: User[];
  trips: Trip[];
  items: ItineraryItem[];
  expenses: Expense[];
  posts: Post[];
  places: Place[];
  packing: PackItem[];
  votes: Votes;
  caps: Record<string, number>;
  easyMode: boolean;
  selectedTripId: string | null;
};

type Store = Persisted & {
  ready: boolean;
  hydrate: () => Promise<void>;
  signUp: (name: string, email: string, password: string) => string | null;
  signIn: (email: string, password: string) => string | null;
  signOut: () => void;
  loadSamples: () => void;
  addTrip: (input: { name: string; place: string; start: string; end: string }) => string;
  joinByCode: (code: string) => { tripId?: string; error?: string };
  setStage: (tripId: string, stage: Stage) => void;
  patchTrip: (tripId: string, patch: Partial<Trip>) => void;
  addItem: (item: ItineraryItem) => void;
  addExpense: (expense: Expense) => void;
  addPost: (post: Post) => void;
  vote: (placeId: string, choice: Choice) => void;
  togglePack: (id: string) => void;
  setCap: (tripId: string, cents: number) => void;
  setEasyMode: (value: boolean) => void;
  selectTrip: (tripId: string) => void;
};

function snapshot(state: Store): Persisted {
  return {
    user: state.user,
    users: state.users,
    trips: state.trips,
    items: state.items,
    expenses: state.expenses,
    posts: state.posts,
    places: state.places,
    packing: state.packing,
    votes: state.votes,
    caps: state.caps,
    easyMode: state.easyMode,
    selectedTripId: state.selectedTripId,
  };
}

function commit(set: (partial: Partial<Store>) => void, get: () => Store, patch: Partial<Persisted>) {
  set(patch);
  void AsyncStorage.setItem(KEY, JSON.stringify(snapshot(get())));
}

function codeFor(name: string): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const base = name.replace(/[^a-z]/gi, "").toUpperCase().slice(0, 3).padEnd(3, "X");
  let tail = "";
  for (let i = 0; i < 3; i += 1) tail += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `${base}${tail}`;
}

const empty: Persisted = {
  user: null,
  users: [],
  trips: [],
  items: [],
  expenses: [],
  posts: [],
  places: [],
  packing: [],
  votes: {},
  caps: {},
  easyMode: false,
  selectedTripId: null,
};

export const useApp = create<Store>((set, get) => ({
  ...empty,
  ready: false,
  hydrate: async () => {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) {
        const data = JSON.parse(raw) as Partial<Persisted>;
        set({
          user: data.user ?? null,
          users: data.users ?? [],
          trips: (data.trips ?? []).filter((trip) => Array.isArray(trip.members)),
          items: data.items ?? [],
          expenses: data.expenses ?? [],
          posts: data.posts ?? [],
          places: data.places ?? [],
          packing: data.packing ?? [],
          votes: data.votes ?? {},
          caps: data.caps ?? {},
          easyMode: Boolean(data.easyMode),
          selectedTripId: data.selectedTripId ?? null,
        });
      }
    } catch {
      set(empty);
    } finally {
      set({ ready: true });
    }
  },
  signUp: (name, email, password) => {
    const cleanEmail = email.trim().toLowerCase();
    if (get().users.some((user) => user.email === cleanEmail)) return "That email is already on this phone.";
    const user: User = { id: `u_${Date.now()}`, name: name.trim(), email: cleanEmail, password };
    commit(set, get, { users: [...get().users, user], user });
    return null;
  },
  signIn: (email, password) => {
    const found = get().users.find((user) => user.email === email.trim().toLowerCase() && user.password === password);
    if (!found) return "Email or password does not match.";
    commit(set, get, { user: found });
    return null;
  },
  signOut: () => commit(set, get, { user: null }),
  loadSamples: () => {
    const user = get().user;
    if (!user) return;
    const demo = buildDemo(user);
    const keep = <T extends { id: string; tripId?: string }>(rows: T[]) => rows.filter((row) => !SAMPLE_IDS.includes(row.tripId ?? row.id));
    commit(set, get, {
      trips: [...keep(get().trips), ...demo.trips],
      items: [...keep(get().items), ...demo.items],
      expenses: [...keep(get().expenses), ...demo.expenses],
      posts: [...keep(get().posts), ...demo.posts],
      places: [...keep(get().places), ...demo.places],
      packing: [...keep(get().packing), ...demo.packing],
      votes: { ...get().votes, ...demo.votes },
      selectedTripId: "kyoto",
    });
  },
  addTrip: ({ name, place, start, end }) => {
    const user = get().user;
    if (!user) return "";
    const covers: CoverKey[] = ["kyoto", "rome", "balloons", "lisbon"];
    const id = `t_${Date.now()}`;
    const trip: Trip = {
      id,
      name: name.trim(),
      place: place.trim(),
      start,
      end,
      stage: "Dream",
      code: codeFor(place),
      cover: covers[get().trips.length % covers.length],
      members: [{ id: user.id, name: user.name, color: "#D6F25A" }],
      flight: { from: "AUS", to: place.slice(0, 3).toUpperCase(), when: start, airline: "Paper Crane Air" },
      stay: { name: "Not picked yet", status: "Idea" },
    };
    const places: Place[] = [
      { id: `${id}_a`, tripId: id, title: `${place.trim()} old town`, blurb: "A first yes/no for the crew", cover: trip.cover },
      { id: `${id}_b`, tripId: id, title: "One long dinner", blurb: "Somewhere you can actually talk", cover: "rome" },
    ];
    commit(set, get, {
      trips: [trip, ...get().trips],
      places: [...get().places, ...places],
      selectedTripId: id,
    });
    return id;
  },
  joinByCode: (code) => {
    const user = get().user;
    if (!user) return { error: "Sign in first." };
    const trip = get().trips.find((item) => item.code.toLowerCase() === code.trim().toLowerCase());
    if (!trip) return { error: "No trip uses that code." };
    if (!trip.members.some((member) => member.id === user.id)) {
      const next = get().trips.map((item) =>
        item.id === trip.id ? { ...item, members: [...item.members, { id: user.id, name: user.name, color: "#D6F25A" }] } : item,
      );
      commit(set, get, { trips: next, selectedTripId: trip.id });
    } else {
      commit(set, get, { selectedTripId: trip.id });
    }
    return { tripId: trip.id };
  },
  setStage: (tripId, stage) => {
    commit(set, get, { trips: get().trips.map((trip) => (trip.id === tripId ? { ...trip, stage } : trip)) });
  },
  patchTrip: (tripId, patch) => {
    commit(set, get, { trips: get().trips.map((trip) => (trip.id === tripId ? { ...trip, ...patch } : trip)) });
  },
  addItem: (item) => commit(set, get, { items: [...get().items, item] }),
  addExpense: (expense) => commit(set, get, { expenses: [expense, ...get().expenses] }),
  addPost: (post) => commit(set, get, { posts: [...get().posts, post] }),
  vote: (placeId, choice) => {
    const user = get().user;
    if (!user) return;
    const current = get().votes[placeId] ?? {};
    commit(set, get, { votes: { ...get().votes, [placeId]: { ...current, [user.id]: choice } } });
  },
  togglePack: (id) => {
    commit(set, get, { packing: get().packing.map((item) => (item.id === id ? { ...item, done: !item.done } : item)) });
  },
  setCap: (tripId, cents) => commit(set, get, { caps: { ...get().caps, [tripId]: cents } }),
  setEasyMode: (value) => commit(set, get, { easyMode: value }),
  selectTrip: (tripId) => commit(set, get, { selectedTripId: tripId }),
}));

export function useMyTrips(): Trip[] {
  const trips = useApp((state) => state.trips);
  const user = useApp((state) => state.user);
  if (!user) return [];
  return trips.filter((trip) => trip.members.some((member) => member.id === user.id));
}
