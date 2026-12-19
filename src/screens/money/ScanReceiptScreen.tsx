import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { EmptyState } from '@/components/EmptyState';
import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ModalHeader } from '@/components/Screen';
import { formatCents } from '@/logic/money';
import type { RootScreenProps } from '@/navigation/types';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { joinByQr } from '@/services/moneyService';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';
import { useTripData } from '@/viewmodels/useTripData';

/** Scan another phone's receipt QR to join that bill's split (replaces NFC "bill bumping"). */
export default function ScanReceiptScreen({ navigation, route }: RootScreenProps<'ScanReceipt'>) {
  useScreenTips('scanReceipt');
  const { colors, type } = useTheme();
  const data = useTripData(route.params.tripId);
  const [permission, requestPermission] = useCameraPermissions();
  const [error, setError] = useState<string | null>(null);
  const handled = useRef(false);

  const onScan = (raw: string) => {
    if (handled.current || !data) return;
    handled.current = true;
    try {
      const e = joinByQr(data.trip, raw);
      haptic.success();
      toast(`You joined “${e.description}” — your share is ${formatCents(e.splitCents[data.uid] ?? 0)}.`, { tone: 'success' });
      navigation.replace('ExpenseDetail', { tripId: data.trip.id, expenseId: e.id });
    } catch (err) {
      setError(errorMessage(err));
      haptic.warn();
      setTimeout(() => (handled.current = false), 1500);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <ModalHeader title="Scan a bill" onClose={() => navigation.goBack()} />
        {!permission ? null : !permission.granted ? (
          // Before the camera is allowed, the tip points at the prompt instead of the viewfinder.
          <TourTarget id="scanReceipt.camera">
          <EmptyState
            icon="camera-outline"
            title="Camera needed"
            message="The camera is only used to read the bill’s QR code. Nothing is recorded."
            action={<PrimaryButton label={permission.canAskAgain ? 'Allow camera' : 'Open settings to allow'} icon="camera" onPress={requestPermission} />}
          />
          </TourTarget>
        ) : (
          <View style={{ flex: 1, paddingHorizontal: 24 }}>
            <Text style={[type.body, { color: colors.subtle, marginVertical: 12 }]}>Point at the QR code on the payer’s phone (Budget → the open bill).</Text>
            <TourTarget id="scanReceipt.camera" style={{ flex: 1, maxHeight: 460 }}>
            <View style={styles.frame}>
              <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={(r) => onScan(r.data)} />
              <View style={[styles.reticle, { borderColor: colors.accent }]} pointerEvents="none" />
            </View>
            </TourTarget>
            <View style={{ marginTop: 16 }}>{error ? <InlineError message={error} /> : null}</View>
          </View>
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, maxHeight: 460, borderRadius: 28, overflow: 'hidden', backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  reticle: { width: 230, height: 230, borderWidth: 4, borderRadius: 28 },
});
