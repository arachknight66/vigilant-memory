import React from "react";

export interface ProgressiveBlurProps {
  className?: string;
  backgroundColor?: string;
  position?: "top" | "bottom";
  height?: string;
  blurAmount?: string;
}

/**
 * Skiper UI — Progressive Blur (inspired by skiper41 / Rauno Freiberg)
 * Creates a gradual backdrop blur with directional gradient mask so content
 * dissolves smoothly into edges without hard cutoff borders.
 */
export const ProgressiveBlur: React.FC<ProgressiveBlurProps> = ({
  className = "",
  backgroundColor = "transparent",
  position = "top",
  height = "80px",
  blurAmount = "8px",
}) => {
  const isTop = position === "top";

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute left-0 right-0 w-full select-none z-10 ${className}`}
      style={{
        [isTop ? "top" : "bottom"]: 0,
        height,
        background: isTop
          ? `linear-gradient(to top, transparent, ${backgroundColor})`
          : `linear-gradient(to bottom, transparent, ${backgroundColor})`,
        maskImage: isTop
          ? `linear-gradient(to bottom, black 40%, transparent 100%)`
          : `linear-gradient(to top, black 40%, transparent 100%)`,
        WebkitMaskImage: isTop
          ? `linear-gradient(to bottom, black 40%, transparent 100%)`
          : `linear-gradient(to top, black 40%, transparent 100%)`,
        WebkitBackdropFilter: `blur(${blurAmount})`,
        backdropFilter: `blur(${blurAmount})`,
      }}
    />
  );
};
