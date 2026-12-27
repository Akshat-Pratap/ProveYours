import React, { useEffect, useRef, useState } from 'react';
import { animate, useReducedMotion } from 'framer-motion';

export default function AnimatedCounter({ value, suffix = '', duration = 0.85 }) {
  const shouldReduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(shouldReduceMotion ? value : 0);
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
      setDisplay(value);
      return;
    }

    if (shouldReduceMotion || hasAnimatedRef.current) {
      setDisplay(numeric);
      hasAnimatedRef.current = true;
      return;
    }

    hasAnimatedRef.current = true;
    const controls = animate(0, numeric, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [value, duration, shouldReduceMotion]);

  return (
    <span>
      {display}
      {suffix}
    </span>
  );
}
