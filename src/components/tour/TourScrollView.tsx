import { useCallback } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, ScrollViewProps } from 'react-native';

import { TourScrollContext, useTourScroll } from './scrollHost';

interface Props extends ScrollViewProps {
  /** How much of the view's bottom sits under something floating, such as the tab bar. */
  bottomCover?: number;
}

/** A ScrollView whose tour targets can bring themselves on screen. Use it where a screen scrolls on its own. */
export function TourScrollView({ bottomCover = 0, onScroll, children, scrollEventThrottle, ...rest }: Props) {
  const { ref: scrollRef, onScroll: track, scrollTo } = useTourScroll(bottomCover);
  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      track(e);
      onScroll?.(e);
    },
    [track, onScroll],
  );
  return (
    <ScrollView ref={scrollRef} onScroll={handleScroll} scrollEventThrottle={scrollEventThrottle ?? 32} {...rest}>
      <TourScrollContext.Provider value={scrollTo}>{children}</TourScrollContext.Provider>
    </ScrollView>
  );
}
