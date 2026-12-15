import { Component, ReactNode } from 'react';
import { Text, View } from 'react-native';

import { lightColors } from '@/theme/colors';

interface Props {
  /** What this part of the screen is, for the message ("Spending by day"). */
  name: string;
  children: ReactNode;
  /** Changing this value (e.g. the trip id) clears a previous error. */
  resetKey?: string;
}

interface State {
  error: Error | null;
  resetKey?: string;
}

/**
 * Keeps one broken card from taking the whole screen (or the app) down: if a section throws while
 * drawing, the rest of the screen stays usable and this section shows a small retry note instead.
 */
export class SafeSection extends Component<Props, State> {
  state: State = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey !== state.resetKey ? { error: null, resetKey: props.resetKey } : null;
  }

  componentDidCatch(error: Error): void {
    console.warn(`[SafeSection] ${this.props.name} failed to render:`, error.message);
  }

  render() {
    if (!this.state.error) return this.props.children;
    const c = lightColors;
    return (
      <View accessibilityRole="alert" style={{ marginTop: 16, padding: 16, borderRadius: 22, borderWidth: 1, borderColor: c.outline, backgroundColor: c.surface }}>
        <Text style={{ color: c.text, fontSize: 15, fontWeight: '600' }}>{this.props.name} couldn’t load</Text>
        <Text style={{ color: c.subtle, fontSize: 13, marginTop: 4 }}>The rest of this screen still works, and your data is safe on this phone.</Text>
        <Text accessibilityRole="button" onPress={() => this.setState({ error: null })} style={{ color: c.text, fontSize: 14, fontWeight: '600', marginTop: 12, textDecorationLine: 'underline' }}>
          Try again
        </Text>
      </View>
    );
  }
}
