"use client";

import { motion, useMotionValueEvent, useScroll, useTransform } from "framer-motion";
import React, { useState } from "react";
import { cn } from "@/lib/utils";

export interface ScrollProgressProps {
  className?: string;
  size?: number;
  strokeWidth?: number;
}

/**
 * Skiper UI — Scroll Progress (inspired by skiper89)
 * Circular reading progress indicator tracking viewport or container scroll.
 */
export const ScrollProgress: React.FC<ScrollProgressProps> = ({
  className,
  size = 40,
  strokeWidth = 3,
}) => {
  const { scrollYProgress } = useScroll();
  const [percent, setPercent] = useState(0);

  const clamped = useTransform(scrollYProgress, (v) => Math.min(Math.max(v, 0), 1));
  const rounded = useTransform(clamped, (v) => Math.round(v * 100));

  useMotionValueEvent(rounded, "change", (val) => {
    setPercent(val);
  });

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percent / 100) * circumference;

  return (
    <div
      aria-label={`Reading progress: ${percent}%`}
      className={cn(
        "group relative flex items-center justify-center select-none",
        className
      )}
    >
      <svg
        width={size}
        height={size}
        className="rotate-[-90deg] transform transition-transform group-hover:scale-105 duration-200"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="currentColor"
          strokeWidth={strokeWidth}
          fill="none"
          className="text-[#e6e2da] dark:text-[#2b2f3a]"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="currentColor"
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          className="text-[#9a541b] dark:text-[#e09953] transition-all duration-150 ease-out"
        />
      </svg>
      <span className="absolute text-[10px] font-bold tabular-nums text-[#24211e] dark:text-[#edeae4]">
        {percent}%
      </span>
    </div>
  );
};
