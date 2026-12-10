import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Pressable, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { colors, font } from "../theme";
import { useApp } from "../store";

type Weight = keyof typeof font;

export function Txt({
  children,
  size = 16,
  weight = "regular",
  color = colors.text,
  style,
}: {
  children: string | number | (string | number)[];
  size?: number;
  weight?: Weight;
  color?: string;
  style?: StyleProp<TextStyle>;
}) {
  const easy = useApp((state) => state.easyMode);
  const family = font[weight];
  return (
    <Text
      style={[
        { color, fontSize: easy ? Math.round(size * 1.18) : size, lineHeight: Math.round((easy ? size * 1.18 : size) * 1.3) },
        family ? { fontFamily: family } : null,
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function Button({
  label,
  onPress,
  tone = "lime",
  style,
}: {
  label: string;
  onPress: () => void;
  tone?: "lime" | "dark";
  style?: StyleProp<ViewStyle>;
}) {
  const easy = useApp((state) => state.easyMode);
  const lime = tone === "lime";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: easy ? 56 : 52,
          borderRadius: 999,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 18,
          backgroundColor: lime ? colors.lime : colors.card,
          opacity: pressed ? 0.86 : 1,
        },
        style,
      ]}
    >
      <Txt weight="bold" size={16} color={lime ? colors.limeInk : colors.text}>
        {label}
      </Txt>
    </Pressable>
  );
}

export function IconButton({
  name,
  onPress,
  label,
  tone = "dark",
}: {
  name: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  label: string;
  tone?: "dark" | "lime";
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 46,
        height: 46,
        borderRadius: 23,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: tone === "lime" ? colors.lime : "rgba(12,17,14,0.72)",
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Ionicons name={name} size={22} color={tone === "lime" ? colors.limeInk : colors.text} />
    </Pressable>
  );
}

export function Avatar({ name, color, size = 28 }: { name: string; color: string; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 2,
        borderColor: "#121814",
      }}
    >
      <Text style={{ color: "#14200A", fontWeight: "700", fontSize: size * 0.38 }}>{name.slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

export function Countdown({ at }: { at: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, at - now);
  const label = left === 0 ? "Closed" : `${Math.ceil(left / 1000)}s left`;
  return (
    <Txt size={13} weight="semibold" color={colors.lime}>
      {label}
    </Txt>
  );
}
