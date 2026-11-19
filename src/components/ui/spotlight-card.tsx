"use client";

import { motion, useMotionTemplate, useMotionValue } from "framer-motion";
import React, { useCallback } from "react";
import { cn } from "@/lib/utils";

export interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  spotlightColor?: string;
  spotlightSize?: number;
  children: React.ReactNode;
}

/**
 * Skiper UI — Spotlight Card (inspired by skiper61)
 * Interactive card with physics-based cursor spotlight tracking.
 */
export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  spotlightColor = "rgba(154, 84, 27, 0.12)",
  spotlightSize = 350,
  className,
  children,
  ...props
}) => {
  const mouseX = useMotionValue(-1000);
  const mouseY = useMotionValue(-1000);

  const handleMouseMove = useCallback(
    ({ currentTarget, clientX, clientY }: React.MouseEvent) => {
      const { left, top } = currentTarget.getBoundingClientRect();
      mouseX.set(clientX - left);
      mouseY.set(clientY - top);
    },
    [mouseX, mouseY]
  );

  const handleMouseLeave = useCallback(() => {
    mouseX.set(-1000);
    mouseY.set(-1000);
  }, [mouseX, mouseY]);

  const background = useMotionTemplate`radial-gradient(${spotlightSize}px circle at ${mouseX}px ${mouseY}px, ${spotlightColor}, transparent 80%)`;

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={cn(
        "relative rounded-2xl overflow-hidden border border-[#e6e2da] dark:border-[#2b2f3a] bg-[#ffffff] dark:bg-[#1a1c22] transition-shadow duration-300 hover:shadow-lg group",
        className
      )}
      {...props}
    >
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px rounded-2xl opacity-0 transition-opacity duration-300 group-hover:opacity-100 z-10"
        style={{ background }}
      />
      <div className="relative z-0 h-full w-full">{children}</div>
    </div>
  );
};
