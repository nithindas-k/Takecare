import React, { useEffect, useRef } from "react";
import { cn } from "../../lib/utils";

export type OrbState = "idle" | "listening" | "thinking" | "speaking";

const CONFIG: Record<OrbState, { base: number; amp: number; speed: number }> = {
  idle: { base: 0.02, amp: 0.03, speed: 0.4 },
  listening: { base: 0.06, amp: 0.16, speed: 1.2 },
  thinking: { base: 0.03, amp: 0.04, speed: 3.6 },
  speaking: { base: 0.1, amp: 0.26, speed: 1.8 },
};

// TakeCare teal / aqua palette matching #00A1B0, #008f9c, #002f33, #2dd4bf
const LAYERS = [
  {
    bg: "radial-gradient(circle at 35% 35%, #e0f7fa 0%, #2dd4bf 35%, transparent 70%)",
    k: 1.0,
    dir: 1,
    dur: "9s",
  },
  {
    bg: "radial-gradient(circle at 65% 60%, #00A1B0 0%, #008f9c 42%, transparent 72%)",
    k: 1.4,
    dir: -1,
    dur: "12s",
  },
  {
    bg: "radial-gradient(circle at 50% 75%, #002f33 0%, #0e7490 45%, transparent 75%)",
    k: 0.8,
    dir: 1,
    dur: "15s",
  },
  {
    bg: "radial-gradient(circle at 40% 30%, #ffffff 0%, #a5f3fc 18%, transparent 45%)",
    k: 1.8,
    dir: -1,
    dur: "7s",
  },
];

const ORB_CSS = `
@keyframes takecare-blob{0%,100%{border-radius:42% 58% 70% 30%/45% 45% 55% 55%;transform:rotate(0deg)}50%{border-radius:70% 30% 46% 54%/30% 39% 61% 70%;transform:rotate(180deg)}}
.takecare-animate-blob{animation:takecare-blob 12s ease-in-out infinite}
@keyframes takecare-shimmer{from{background-position:200% 0}to{background-position:-200% 0}}
.takecare-shimmer-text{background:linear-gradient(90deg,#008f9c 0%,#008f9c 38%,#002f33 50%,#008f9c 62%,#008f9c 100%);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:takecare-shimmer 2.2s linear infinite}
@media (prefers-reduced-motion: reduce){
  .takecare-animate-blob,.takecare-shimmer-text{animation:none !important}
}
`;

export interface VoiceOrbProps {
  state?: OrbState;
  size?: number;
  className?: string;
}

export const VoiceOrb: React.FC<VoiceOrbProps> = ({
  state = "idle",
  size = 56,
  className,
}) => {
  const layerRefs = useRef<Array<HTMLDivElement | null>>([]);
  const glowRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<OrbState>(state);
  stateRef.current = state;

  useEffect(() => {
    if (
      typeof document !== "undefined" &&
      !document.getElementById("takecare-orb-css")
    ) {
      const style = document.createElement("style");
      style.id = "takecare-orb-css";
      style.textContent = ORB_CSS;
      document.head.appendChild(style);
    }

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) return;

    let raf = 0;
    let amp = 0;
    let speed = 0.4;
    let rot = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(48, now - last) / 1000;
      last = now;
      const t = now / 1000;
      const cfg = CONFIG[stateRef.current];
      const noise =
        (Math.sin(t * 7.3) +
          Math.sin(t * 13.1 + 1.7) * 0.6 +
          Math.sin(t * 23.7 + 0.4) * 0.35) /
        1.95;
      const target = cfg.base + cfg.amp * (0.5 + noise * 0.5);
      amp += (target - amp) * Math.min(1, dt * 9);
      speed += (cfg.speed - speed) * Math.min(1, dt * 3);
      rot += speed * dt * 60;

      layerRefs.current.forEach((el, i) => {
        if (!el) return;
        const l = LAYERS[i];
        const wobble = Math.sin(t * (1.3 + i * 0.4)) * 4;
        el.style.transform = `translate(${wobble}%, ${
          -wobble * 0.6
        }%) rotate(${rot * l.dir * (1 + i * 0.25)}deg) scale(${
          1 + amp * l.k
        })`;
      });

      if (glowRef.current) {
        glowRef.current.style.transform = `scale(${1 + amp * 1.15})`;
        glowRef.current.style.opacity = String(0.32 + amp * 1.8);
      }
      if (ringRef.current) {
        ringRef.current.style.transform = `scale(${1.05 + amp * 0.45})`;
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div
      className={cn("relative shrink-0 select-none", className)}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <div
        ref={glowRef}
        className="absolute inset-0 rounded-full bg-[#00A1B0]/55 blur-xl"
      />
      <div
        ref={ringRef}
        className="absolute inset-0 rounded-full bg-[#2dd4bf]/10 blur-[2px]"
      />
      <div className="absolute inset-0 overflow-hidden rounded-full bg-[#002f33] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.2)]">
        {LAYERS.map((l, i) => (
          <div
            key={i}
            ref={(el) => {
              layerRefs.current[i] = el;
            }}
            className="absolute inset-[-15%] will-change-transform"
          >
            <div
              className="h-full w-full takecare-animate-blob blur-md"
              style={{ background: l.bg, animationDuration: l.dur }}
            />
          </div>
        ))}
        <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.45),transparent_42%)]" />
        <div className="absolute inset-0 rounded-full shadow-[inset_0_-10px_22px_rgba(0,47,51,0.55)]" />
      </div>
    </div>
  );
};

export default VoiceOrb;
