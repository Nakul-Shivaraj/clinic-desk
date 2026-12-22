"use client";
import { useEffect, useRef } from "react";

/** Moves keyboard/screen-reader focus to the new step's heading when the step changes. */
export function useStepFocus(step: string) {
  const ref = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    ref.current?.focus();
  }, [step]);
  return ref;
}
