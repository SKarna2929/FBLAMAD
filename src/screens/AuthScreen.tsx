import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Button, IconButton, Txt } from "../components/ui";
import type { RootStackParamList } from "../navigation/types";
import { useApp } from "../store";
import { colors, font } from "../theme";

type Props = NativeStackScreenProps<RootStackParamList, "Auth">;

export function AuthScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const signUp = useApp((state) => state.signUp);
  const signIn = useApp((state) => state.signIn);
  const [mode, setMode] = useState(route.params.mode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const submit = () => {
    if (mode === "up" && name.trim().length < 2) {
      setError("Add the name the crew should see.");
      return;
    }
    if (!email.includes("@") || !email.includes(".")) {
      setError("Use a real-looking email. It stays on this phone.");
      return;
    }
    if (password.length < 4) {
      setError("Password needs at least 4 characters.");
      return;
    }
    const message = mode === "up" ? signUp(name, email, password) : signIn(email, password);
    setError(message ?? "");
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={{ flex: 1, paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: insets.bottom + 20, gap: 16 }}>
        <IconButton name="chevron-back" label="Back" onPress={() => navigation.goBack()} />
        <Txt size={34} weight="extra">
          {mode === "up" ? "Create your traveler" : "Welcome back"}
        </Txt>
        <Txt color={colors.muted}>
          Demo mode keeps accounts on this phone. No Firebase keys, no network.
        </Txt>
        {mode === "up" ? <Field label="Name" value={name} onChangeText={setName} placeholder="Sam" /> : null}
        <Field label="Email" value={email} onChangeText={setEmail} placeholder="sam@trip.test" keyboardType="email-address" />
        <Field label="Password" value={password} onChangeText={setPassword} placeholder="At least 4 characters" secureTextEntry />
        {error ? (
          <Txt color={colors.danger} weight="semibold">
            {error}
          </Txt>
        ) : null}
        <Button label={mode === "up" ? "Create account" : "Sign in"} onPress={submit} />
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setMode(mode === "up" ? "in" : "up");
            setError("");
          }}
        >
          <Txt weight="semibold" color={colors.lime} style={{ textAlign: "center" }}>
            {mode === "up" ? "I already have an account" : "Need an account? Create one"}
          </Txt>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  secureTextEntry?: boolean;
  keyboardType?: "default" | "email-address";
}) {
  return (
    <View style={{ gap: 8 }}>
      <Txt size={13} weight="semibold" color={colors.muted}>
        {label}
      </Txt>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#6E7A70"
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize="none"
        autoCorrect={false}
        style={{
          backgroundColor: colors.card,
          color: colors.text,
          borderRadius: 16,
          paddingHorizontal: 16,
          paddingVertical: 14,
          fontSize: 16,
          fontFamily: font.medium,
        }}
      />
    </View>
  );
}
