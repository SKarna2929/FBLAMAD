export const colors = {
  bg: "#0C110E",
  card: "#171E19",
  card2: "#101612",
  lime: "#D6F25A",
  limeInk: "#14200A",
  text: "#F4F6F1",
  muted: "#9AA598",
  line: "rgba(255,255,255,0.08)",
  danger: "#FF7A72",
  ink: "#F4F6F1",
};

export const font = {
  regular: undefined as string | undefined,
  medium: undefined as string | undefined,
  semibold: undefined as string | undefined,
  bold: undefined as string | undefined,
  extra: undefined as string | undefined,
};

export function activateFonts() {
  font.regular = "PlusJakartaSans_400Regular";
  font.medium = "PlusJakartaSans_500Medium";
  font.semibold = "PlusJakartaSans_600SemiBold";
  font.bold = "PlusJakartaSans_700Bold";
  font.extra = "PlusJakartaSans_800ExtraBold";
}
