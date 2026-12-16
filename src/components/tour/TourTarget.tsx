import { ReactNode, useEffect, useRef } from 'react';
import { StyleProp, View, ViewInstance, ViewStyle } from 'react-native';

import { registerTarget } from './targets';

interface Props {
  id: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** For an element inside a scroll view: bring it on screen so the tour can frame it. */
  scrollIntoView?: () => void;
}

/** Marks a real element the guided tour can spotlight. It renders a plain wrapper and nothing else. */
export function TourTarget({ id, children, style, scrollIntoView }: Props) {
  const ref = useRef<ViewInstance>(null);
  const scrollRef = useRef(scrollIntoView);
  useEffect(() => {
    scrollRef.current = scrollIntoView;
  });

  useEffect(
    () =>
      registerTarget(id, {
        measure: () =>
          new Promise((resolve) => {
            const node = ref.current;
            if (!node) return resolve(null);
            node.measureInWindow((x, y, width, height) => resolve(width > 0 && height > 0 ? { x, y, width, height } : null));
          }),
        scrollIntoView: () => scrollRef.current?.(),
      }),
    [id],
  );

  return (
    <View ref={ref} collapsable={false} style={style}>
      {children}
    </View>
  );
}
