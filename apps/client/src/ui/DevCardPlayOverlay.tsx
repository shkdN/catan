import { AnimatePresence, motion } from "framer-motion";
import type { Resource } from "@catan/shared";
import { ResourceGlyph } from "./ResourceGlyph";
import { SPRITES } from "./spriteAssets";

export type DevCardPlayTrigger = {
  /** Which dev card was played. Each kind gets a different banner. */
  kind: "roadBuilding" | "yop" | "monopoly";
  /** Display name of the player who played the card. */
  playerName: string;
  /** YoP picks (1-2 resources). Ignored for road building. */
  resources?: Resource[];
  /** Single monopolised resource. Ignored for road building / yop. */
  resource?: Resource;
  /** Total cards taken across all opponents — shown as a subtitle on monopoly. */
  monopolyTotal?: number;
  /** Re-mount nonce so back-to-back plays of the same kind replay cleanly. */
  version: number;
};

type Props = {
  trigger: DevCardPlayTrigger | null;
  onDone: () => void;
};

const TITLE: Record<DevCardPlayTrigger["kind"], string> = {
  roadBuilding: "Road Building",
  yop: "Year of Plenty",
  monopoly: "Monopoly",
};

/**
 * Centered fanfare when a non-Knight, non-Monopoly dev card is played. Mirrors
 * `DevCardRevealOverlay`'s framing — eyebrow + title with a brief face-flip —
 * but anchored to the play event (visible to all viewers) rather than the
 * buyer's private reveal.
 */
export function DevCardPlayOverlay({ trigger, onDone }: Props) {
  if (!trigger) return null;

  return (
    <div className="dev-card-reveal-wrap" aria-hidden>
      <AnimatePresence>
        <motion.div
          key={trigger.version}
          className="dev-card-reveal dev-card-play"
          initial={{ opacity: 0, rotateY: 180, scale: 0.7 }}
          animate={{ opacity: [0, 1, 1, 0], rotateY: [180, 0, 0, 0], scale: [0.7, 1.08, 1, 0.96] }}
          exit={{ opacity: 0, transition: { duration: 0.2 } }}
          transition={{ duration: 2.1, times: [0, 0.22, 0.82, 1], ease: "easeOut" }}
          onAnimationComplete={() => onDone()}
        >
          <span className="dev-card-reveal-eyebrow">{trigger.playerName} plays</span>
          <span className="dev-card-reveal-title">{TITLE[trigger.kind]}</span>
          {trigger.kind === "roadBuilding" ? (
            <div className="dev-card-play-icons">
              <img src={SPRITES.road} width={48} height={48} alt="" className="dev-card-play-road" />
              <img src={SPRITES.road} width={48} height={48} alt="" className="dev-card-play-road" />
            </div>
          ) : null}
          {trigger.kind === "yop" && trigger.resources && trigger.resources.length > 0 ? (
            <div className="dev-card-play-icons">
              {trigger.resources.map((r, i) => (
                <ResourceGlyph key={i} resource={r} size={44} strokeWidth={2.4} />
              ))}
            </div>
          ) : null}
          {trigger.kind === "monopoly" && trigger.resource ? (
            <>
              <div className="dev-card-play-icons">
                <ResourceGlyph resource={trigger.resource} size={56} strokeWidth={2.6} />
              </div>
              {trigger.monopolyTotal && trigger.monopolyTotal > 0 ? (
                <span className="dev-card-play-subtitle">
                  took {trigger.monopolyTotal} card{trigger.monopolyTotal === 1 ? "" : "s"} from
                  opponents
                </span>
              ) : null}
            </>
          ) : null}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
