import { ReactNode, useContext, useEffect, useRef } from 'react';
import { StyleProp, View, ViewInstance, ViewStyle } from 'react-native';

import { TourScrollContext } from './scrollHost';
import { registerTarget } from './targets';

interface Props {
  id: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Overrides how to bring the element on screen. Inside `Screen` (or a scroll view that provides
   * `TourScrollContext`) this happens on its own. */
  scrollIntoView?: () => void;
}

/** Marks a real element the guided tour can spotlight. It renders a plain wrapper and nothing else. */
export function TourTarget({ id, children, style, scrollIntoView }: Props) {
  const ref = useRef<ViewInstance>(null);
  const scrollRef = useRef(scrollIntoView);
  const host = useContext(TourScrollContext);
  const hostRef = useRef(host);
  useEffect(() => {
    scrollRef.current = scrollIntoView;
    hostRef.current = host;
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
        scrollIntoView: async () => {
          if (scrollRef.current) {
            scrollRef.current();
            return true;
          }
          return hostRef.current && ref.current ? hostRef.current(ref.current) : false;
        },
      }),
    [id],
  );

  return (
    <View ref={ref} collapsable={false} style={style}>
      {children}
    </View>
  );
}
