import { motion } from "framer-motion";
import { Anchor, MapPin, Ship } from "lucide-react";
import { MenuActionTile } from "./MenuActionTile";
import { usePrefersReducedMotion, motionDurations } from "../../hooks/usePrefersReducedMotion";
import type { MenuHeroProps } from "./menu-hero.types";

export function MenuHero({
  onHost,
  onJoin,
  onBrowse,
  publicRoomCount,
  overallPlayerCount,
}: MenuHeroProps) {
  const reduced = usePrefersReducedMotion();
  const dur = motionDurations(reduced);
  return (
    <motion.div
      className="menu-hero"
      initial={reduced ? { opacity: 0.9 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: dur.slow, ease: [0.2, 0, 0.2, 1] }}
    >
      <div className="menu-hero-title-wrap">
        <h1 className="menu-hero-title">
          <span className="menu-hero-title-main">CATAN</span>
          <span className="menu-hero-title-sub">Settle · Trade · Build · Conquer</span>
        </h1>
      </div>

      <div className="menu-hero-tiles">
        <MenuActionTile
          eyebrow="New adventure"
          title="Host a Game"
          description="Raise your banner, invite friends with a 4-letter code."
          icon={<Ship size={26} strokeWidth={2.2} aria-hidden />}
          illustration="/menu/tile-host.png"
          accent="primary"
          onClick={onHost}
        />
        <MenuActionTile
          eyebrow="Join the table"
          title="Join with Code"
          description="Enter the sealed scroll your host shared."
          icon={<Anchor size={26} strokeWidth={2.2} aria-hidden />}
          illustration="/menu/tile-join.png"
          onClick={onJoin}
        />
        <MenuActionTile
          eyebrow="Open lobbies"
          title="Browse Public"
          description={
            publicRoomCount > 0
              ? `${publicRoomCount} open ${publicRoomCount === 1 ? "lobby" : "lobbies"} awaiting settlers.`
              : "Step into any public camp that's still gathering."
          }
          icon={<MapPin size={26} strokeWidth={2.2} aria-hidden />}
          illustration="/menu/tile-browse.png"
          onClick={onBrowse}
        />
      </div>

      <p className="menu-hero-counter">
        {overallPlayerCount} {overallPlayerCount === 1 ? "player" : "players"} online at the moment
      </p>

      <p className="menu-hero-footer">
        Catan — a fan-made digital hearth. Play with friends over a shared code.
      </p>
    </motion.div>
  );
}
