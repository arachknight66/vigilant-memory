"use client";

import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import React, { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export interface AnimatedCounterProps {
  value: number;
  duration?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  formatter?: (val: number) => string;
}

/**
 * Skiper UI — Animated Counter (inspired by skiper37)
 * Physics-driven number counter with easing and viewport triggering.
 */
export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  duration = 1.2,
  decimals = 0,
  prefix = "",
  suffix = "",
  className,
  formatter,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState(shouldReduceMotion ? value : 0);
  const count = useMotionValue(0);

  useEffect(() => {
    if (shouldReduceMotion) {
      setDisplayValue(value);
      return;
    }

    const controls = animate(count, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => {
        const factor = Math.pow(10, decimals);
        setDisplayValue(Math.round(latest * factor) / factor);
      },
    });

    return () => controls.stop();
  }, [value, duration, decimals, shouldReduceMotion, count]);

  const formatted = formatter
    ? formatter(displayValue)
    : decimals > 0
    ? displayValue.toFixed(decimals)
    : displayValue.toLocaleString();

  return (
    <span className={cn("tabular-nums inline-block font-sans", className)}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};
