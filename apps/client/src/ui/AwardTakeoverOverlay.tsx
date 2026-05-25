import { AnimatePresence, motion } from "framer-motion";
import { SPRITES } from "./spriteAssets";

export type AwardTakeoverTrigger = {
  /** Which award changed hands. */
  award: "longestRoad" | "largestArmy";
  /** Display name of the new holder. */
  toName: string;
  /** Display name of the previous holder, or null when the award was unclaimed. */
  fromName: string | null;
  /** Re-mount nonce so repeat awards (e.g. takeover then re-take) replay cleanly. */
  version: number;
};

type Props = {
  trigger: AwardTakeoverTrigger | null;
  onDone: () => void;
};

const TITLE: Record<AwardTakeoverTrigger["award"], string> = {
  longestRoad: "Longest Road",
  largestArmy: "Largest Army",
};

/**
 * Centered fanfare when Longest Road or Largest Army changes hands. The icon
 * also slides between roster cards (via the existing LayoutGroup), but that
 * motion is easy to miss — this banner makes it impossible to.
 */
export function AwardTakeoverOverlay({ trigger, onDone }: Props) {
  if (!trigger) return null;
  const sprite = trigger.award === "longestRoad" ? SPRITES.road : SPRITES.knight;
  const eyebrow = trigger.fromName ? `${trigger.toName} takes` : `${trigger.toName} claims`;
  return (
    <div className="award-takeover-wrap" aria-hidden>
      <AnimatePresence>
        <motion.div
          key={trigger.version}
          className="award-takeover"
          initial={{ opacity: 0, scale: 0.7, y: 12 }}
          animate={{ opacity: [0, 1, 1, 0], scale: [0.7, 1.08, 1, 0.96], y: [12, 0, 0, -6] }}
          exit={{ opacity: 0, transition: { duration: 0.2 } }}
          transition={{ duration: 2.4, times: [0, 0.18, 0.82, 1], ease: "easeOut" }}
          onAnimationComplete={() => onDone()}
        >
          <img src={sprite} width={56} height={56} alt="" className="award-takeover-icon" />
          <span className="award-takeover-eyebrow">{eyebrow}</span>
          <span className="award-takeover-title">{TITLE[trigger.award]}</span>
          {trigger.fromName ? (
            <span className="award-takeover-from">from {trigger.fromName}</span>
          ) : null}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
