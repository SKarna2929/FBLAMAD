import { useState } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { IconButton, Txt } from "../components/ui";
import type { RootStackParamList } from "../navigation/types";
import { colors } from "../theme";

const SLIDES = [
  {
    kicker: "Trip Copilot plans the day",
    title: "Plan it.",
    accent: "Bring the crew.",
    tail: "Go together.",
    body: "Vote on what to do, split every bill to the cent, and keep one shared story of the trip.",
  },
  {
    kicker: "Quiet votes, visible totals",
    title: "Swipe in private.",
    accent: "See what the group wants.",
    tail: "Nobody gets steamrolled.",
    body: "Yes, no, or must-do. The consensus map shows counts, not who vetoed the pool day.",
  },
  {
    kicker: "Works with no account in the cloud",
    title: "Demo mode.",
    accent: "Lives on this phone.",
    tail: "Invite with a code.",
    body: "Sign up, load four sample trips, then sign in as someone else and join with KYOTO1 or ROME26.",
  },
];

type Props = NativeStackScreenProps<RootStackParamList, "Welcome">;

export function WelcomeScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index];

  const next = () => {
    if (index < SLIDES.length - 1) setIndex(index + 1);
    else navigation.navigate("Auth", { mode: "up" });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 12 }}>
      <View style={{ flex: 1 }} pointerEvents="none">
        {Array.from({ length: 9 }, (_, row) => (
          <View key={`h${row}`} style={{ position: "absolute", left: 0, right: 0, top: row * 64, height: 1, backgroundColor: "rgba(214,242,90,0.09)" }} />
        ))}
        {Array.from({ length: 8 }, (_, column) => (
          <View key={`v${column}`} style={{ position: "absolute", top: 0, bottom: 0, left: 16 + column * 52, width: 1, backgroundColor: "rgba(214,242,90,0.09)" }} />
        ))}
        <View style={{ position: "absolute", top: 78, left: 64, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.lime }} />
        <View style={{ position: "absolute", top: 168, left: 150, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.lime }} />
        <View style={{ position: "absolute", top: 250, left: 210, width: 86, height: 86, borderRadius: 43, borderWidth: 4, borderColor: colors.lime, backgroundColor: "#243024" }} />
      </View>
      <View style={{ margin: 16, marginBottom: insets.bottom + 16, backgroundColor: "#141C16", borderRadius: 28, padding: 22, gap: 14 }}>
        <View style={{ alignSelf: "flex-start", backgroundColor: "#243024", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
          <Txt size={13} weight="semibold" color={colors.lime}>
            {slide.kicker}
          </Txt>
        </View>
        <View>
          <Txt size={36} weight="extra">
            {slide.title}
          </Txt>
          <Txt size={36} weight="extra" color={colors.lime}>
            {slide.accent}
          </Txt>
          <Txt size={36} weight="extra">
            {slide.tail}
          </Txt>
        </View>
        <Txt size={16} color={colors.muted}>
          {slide.body}
        </Txt>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8 }}>
          <View style={{ flexDirection: "row", gap: 6 }}>
            {SLIDES.map((_, dot) => (
              <View key={dot} style={{ width: dot === index ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: dot === index ? colors.lime : "#3A463C" }} />
            ))}
          </View>
          <IconButton name="arrow-up" label="Continue" tone="lime" onPress={next} />
        </View>
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate("Auth", { mode: "in" })}>
          <Txt size={15} weight="semibold" color={colors.muted} style={{ textAlign: "center" }}>
            I already have an account
          </Txt>
        </Pressable>
      </View>
    </View>
  );
}
