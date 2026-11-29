import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';

/**
 * Turns off a screen's ScrollView while a slider (or any other drag control)
 * inside it is being dragged, so the native iOS scroll gesture can never take
 * the touch mid-drag (Build 42 era-slider bug, 2026-11-29).
 *
 * Usage:
 *   const eraLock = useDragScrollLock(sliderVisible);
 *   <ScrollView scrollEnabled={!eraLock.scrollLocked}>
 *     <View {...eraLock.touchHandlers}>
 *       <MultiSlider onValuesChangeStart={eraLock.beginDrag}
 *                    onValuesChangeFinish={eraLock.endDrag} />
 *
 * The lock is released by every path that can end a drag, so the screen can
 * never stay stuck without scrolling:
 * - endDrag (the control's normal "drag finished" callback);
 * - touchHandlers: onTouchEnd / onTouchCancel on a wrapper View — touch
 *   events bubble regardless of which view owns the responder, so this fires
 *   even when the control never reports the end of the drag;
 * - AppState leaving 'active' (app backgrounded, Control Center, call);
 * - the screen losing focus (navigation away);
 * - `active` turning false (the control is no longer rendered).
 * Unmounting the screen drops the state together with the ScrollView.
 */
export function useDragScrollLock(active = true) {
  const [scrollLocked, setScrollLocked] = useState(false);
  // Synchronous mirror so endDrag can skip a re-render when nothing is locked
  // (onTouchEnd fires on every touch inside the wrapper).
  const lockedRef = useRef(false);

  const beginDrag = useCallback(() => {
    lockedRef.current = true;
    setScrollLocked(true);
  }, []);

  const endDrag = useCallback(() => {
    if (!lockedRef.current) return;
    lockedRef.current = false;
    setScrollLocked(false);
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') endDrag();
    });
    return () => sub.remove();
  }, [endDrag]);

  useFocusEffect(
    useCallback(() => {
      return () => endDrag();
    }, [endDrag]),
  );

  useEffect(() => {
    if (!active) endDrag();
  }, [active, endDrag]);

  return {
    scrollLocked,
    beginDrag,
    endDrag,
    touchHandlers: { onTouchEnd: endDrag, onTouchCancel: endDrag },
  };
}
