import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";

type Variant = "menu" | "game";

type Props = {
  variant?: Variant;
};

type Ember = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  hue: number;
};

const DPR_CAP = 2;

export function CinematicBackdrop({ variant = "menu" }: Props) {
  const imageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (reduced) return;
    const imgEl = imageRef.current;
    if (!imgEl) return;
    let mouseX = 0;
    let mouseY = 0;
    let currentX = 0;
    let currentY = 0;
    let raf = 0;
    const onMove = (e: MouseEvent) => {
      mouseX = (e.clientX / window.innerWidth - 0.5) * 2;
      mouseY = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    const tick = () => {
      currentX += (mouseX - currentX) * 0.05;
      currentY += (mouseY - currentY) * 0.05;
      const tx = currentX * -14;
      const ty = currentY * -10;
      imgEl.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(1.04)`;
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("mousemove", onMove);
      cancelAnimationFrame(raf);
    };
  }, [reduced]);

  useEffect(() => {
    if (reduced) return;
    if (variant !== "menu") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const embers: Ember[] = [];
    const targetCount = Math.max(14, Math.min(40, Math.round(window.innerWidth / 40)));

    const spawn = (): Ember => {
      const maxLife = 220 + Math.random() * 280;
      return {
        x: Math.random() * window.innerWidth,
        y: window.innerHeight + Math.random() * 80,
        vx: (Math.random() - 0.5) * 0.25,
        vy: -0.35 - Math.random() * 0.6,
        r: 1 + Math.random() * 2.2,
        life: 0,
        maxLife,
        hue: 28 + Math.random() * 22,
      };
    };

    for (let i = 0; i < targetCount; i++) {
      const e = spawn();
      e.life = Math.random() * e.maxLife;
      e.y = Math.random() * window.innerHeight;
      embers.push(e);
    }

    let raf = 0;
    let running = true;
    const onVisibility = () => {
      running = !document.hidden;
      if (running) raf = requestAnimationFrame(step);
    };
    document.addEventListener("visibilitychange", onVisibility);

    const step = () => {
      if (!running) return;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (let i = 0; i < embers.length; i++) {
        const e = embers[i]!;
        e.life += 1;
        e.x += e.vx;
        e.y += e.vy;
        e.vx += (Math.random() - 0.5) * 0.01;
        const t = e.life / e.maxLife;
        const alpha = t < 0.1 ? t * 10 : t > 0.75 ? Math.max(0, 1 - (t - 0.75) * 4) : 1;
        const fade = alpha * 0.85;
        ctx.beginPath();
        const grad = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r * 6);
        grad.addColorStop(0, `hsla(${e.hue}, 95%, 72%, ${fade})`);
        grad.addColorStop(0.4, `hsla(${e.hue - 10}, 90%, 55%, ${fade * 0.55})`);
        grad.addColorStop(1, `hsla(${e.hue - 20}, 80%, 40%, 0)`);
        ctx.fillStyle = grad;
        ctx.arc(e.x, e.y, e.r * 6, 0, Math.PI * 2);
        ctx.fill();
        if (e.life >= e.maxLife || e.y < -20) {
          embers[i] = spawn();
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reduced, variant]);

  return (
    <div className={`cinematic-backdrop cinematic-backdrop--${variant}`} aria-hidden>
      {variant === "menu" ? (
        <>
          <div ref={imageRef} className="cinematic-backdrop-image" />
          <canvas ref={canvasRef} className="cinematic-backdrop-canvas" />
        </>
      ) : (
        <>
          <div className="cinematic-backdrop-warroom" />
          <div className="cinematic-backdrop-warroom-grain" />
        </>
      )}
      <div className="cinematic-backdrop-vignette" />
    </div>
  );
}
