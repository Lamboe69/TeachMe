import { useEffect, useRef } from 'react';

interface ParticleFieldProps {
  /** Number of particles to draw. */
  count?: number;
  /** Upward drift speed range: `vy` is `-(random * speed + 0.1)`. */
  speed?: number;
  /** Maximum extra opacity on top of the 0.1 base. */
  maxAlpha?: number;
}

const COLORS = ['#1558C9', '#D4FF24', '#ffffff'];

type Particle = { x: number; y: number; r: number; vx: number; vy: number; alpha: number; color: string };

/**
 * Decorative drifting-particle background.
 *
 * - Honours `prefers-reduced-motion`: draws one static frame, no animation.
 * - Pauses while the tab is hidden so it never burns battery in the background.
 * - Resizes the canvas (and re-seeds particles) when its box changes size.
 */
export function ParticleField({ count = 40, speed = 0.35, maxAlpha = 0.45 }: ParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery?.matches ?? false;
    let particles: Particle[] = [];
    let raf = 0;

    const seed = () => {
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: Math.random() * 2 + 0.5,
        vx: (Math.random() - 0.5) * 0.3,
        vy: -(Math.random() * speed + 0.1),
        alpha: Math.random() * maxAlpha + 0.1,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
      }));
    };

    const paint = (advance: boolean) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of particles) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.fill();
        if (!advance) continue;
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -5) { p.y = canvas.height + 5; p.x = Math.random() * canvas.width; }
        if (p.x < 0) p.x = canvas.width;
        if (p.x > canvas.width) p.x = 0;
      }
      ctx.globalAlpha = 1;
    };

    const frame = () => {
      paint(true);
      raf = requestAnimationFrame(frame);
    };

    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const start = () => {
      stop();
      if (reducedMotion || document.hidden) {
        paint(false);
        return;
      }
      raf = requestAnimationFrame(frame);
    };

    seed();
    start();

    const onVisibility = () => (document.hidden ? stop() : start());
    const onMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      start();
    };
    const resizeObserver =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            if (canvas.width === canvas.offsetWidth && canvas.height === canvas.offsetHeight) return;
            seed();
            if (!raf) paint(false);
          });

    document.addEventListener('visibilitychange', onVisibility);
    motionQuery?.addEventListener?.('change', onMotionChange);
    resizeObserver?.observe(canvas);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      motionQuery?.removeEventListener?.('change', onMotionChange);
      resizeObserver?.disconnect();
    };
  }, [count, speed, maxAlpha]);

  return <canvas ref={canvasRef} className="absolute inset-0 h-full w-full pointer-events-none" aria-hidden="true" />;
}
