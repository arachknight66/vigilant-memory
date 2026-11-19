"use client";

import { motion, useReducedMotion } from "framer-motion";
import React from "react";
import { cn } from "@/lib/utils";

const STAGGER = 0.025;

export interface TextRollProps {
  children: string;
  className?: string;
  center?: boolean;
}

/**
 * Skiper UI — TextRoll (inspired by skiper58)
 * Staggered letter-by-letter kinetic rolling typography on hover.
 */
export const TextRoll: React.FC<TextRollProps> = ({
  children,
  className,
  center = false,
}) => {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <span className={className}>{children}</span>;
  }

  const letters = children.split("");

  return (
    <motion.span
      initial="initial"
      whileHover="hovered"
      className={cn("relative inline-block overflow-hidden align-middle select-none", className)}
      style={{ lineHeight: "1.15" }}
    >
      <span className="inline-block">
        {letters.map((l, i) => {
          const delay = center
            ? STAGGER * Math.abs(i - (letters.length - 1) / 2)
            : STAGGER * i;

          return (
            <motion.span
              key={i}
              variants={{
                initial: { y: 0 },
                hovered: { y: "-100%" },
              }}
              transition={{
                duration: 0.28,
                ease: [0.23, 1, 0.32, 1],
                delay,
              }}
              className="inline-block whitespace-pre"
            >
              {l}
            </motion.span>
          );
        })}
      </span>
      <span className="absolute inset-0 pointer-events-none" aria-hidden="true">
        {letters.map((l, i) => {
          const delay = center
            ? STAGGER * Math.abs(i - (letters.length - 1) / 2)
            : STAGGER * i;

          return (
            <motion.span
              key={i}
              variants={{
                initial: { y: "100%" },
                hovered: { y: 0 },
              }}
              transition={{
                duration: 0.28,
                ease: [0.23, 1, 0.32, 1],
                delay,
              }}
              className="inline-block whitespace-pre"
            >
              {l}
            </motion.span>
          );
        })}
      </span>
    </motion.span>
  );
};
