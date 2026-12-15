import { Component, ReactNode } from 'react';
import { Text, View } from 'react-native';

import { darkColors } from '@/theme/colors';

interface State {
  error: Error | null;
}

/**
 * Last line of defence: a render crash shows a calm recovery screen instead of a red box or a
 * blank app. The data is safe — it lives in SQLite — so "Try again" just re-renders.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    const c = darkColors;
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <Text style={{ fontSize: 44 }}>🧭</Text>
        <Text accessibilityRole="header" style={{ color: c.text, fontSize: 22, fontWeight: '800', marginTop: 16, textAlign: 'center' }}>
          We took a wrong turn
        </Text>
        <Text style={{ color: c.subtle, fontSize: 15, marginTop: 8, textAlign: 'center' }}>
          Your trips are saved on this phone. Tap below to get back on track.
        </Text>
        <Text
          accessibilityRole="button"
          onPress={() => this.setState({ error: null })}
          style={{ marginTop: 24, backgroundColor: c.accent, color: c.onAccent, fontSize: 16, fontWeight: '700', paddingHorizontal: 28, paddingVertical: 16, borderRadius: 999, overflow: 'hidden' }}
        >
          Try again
        </Text>
      </View>
    );
  }
}
