import type { Transition, Variants } from "motion/react";

/**
 * Purposeful Snappy Craft (150-240ms) motion tokens.
 * Tight curves with zero sluggish bounce; honors prefers-reduced-motion via MotionConfig.
 */
export const EASE_SNAPPY: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const TRANSITION_FAST: Transition = {
  duration: 0.15,
  ease: EASE_SNAPPY,
};

export const TRANSITION_SNAPPY: Transition = {
  duration: 0.2,
  ease: EASE_SNAPPY,
};

export const SPRING_INDICATOR: Transition = {
  type: "spring",
  stiffness: 520,
  damping: 38,
  mass: 0.8,
};

export const SPRING_DRAWER: Transition = {
  type: "spring",
  stiffness: 380,
  damping: 34,
  mass: 0.9,
};

export const cardFadeVariants: Variants = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: TRANSITION_SNAPPY },
  exit: { opacity: 0, y: -6, transition: TRANSITION_FAST },
};

export const errorShakeVariants: Variants = {
  idle: { x: 0 },
  shake: {
    x: [0, -7, 7, -5, 5, -2, 0],
    transition: { duration: 0.34, ease: "easeInOut" },
  },
};

export const stepSlideVariants: Variants = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? 18 : -18,
  }),
  center: {
    opacity: 1,
    x: 0,
    transition: TRANSITION_SNAPPY,
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? -18 : 18,
    transition: TRANSITION_FAST,
  }),
};
