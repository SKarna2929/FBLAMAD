import { Alert, Platform } from 'react-native';

/** Cross-platform confirmation, destructive unless told otherwise (react-native-web has no Alert buttons). */
export function confirmAction(title: string, message: string, confirmLabel: string, style: 'destructive' | 'default' = 'destructive'): Promise<boolean> {
  if (Platform.OS === 'web') {
    const ask = (globalThis as { confirm?: (msg: string) => boolean }).confirm;
    return Promise.resolve(ask ? ask(`${title}\n\n${message}`) : true);
  }
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: confirmLabel, style, onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
