import { prefersReducedMotion, subscribe } from '@ts/humans/helper';
import type { ShiftAssigned } from '@ts/slz/types';

interface Piece {
    x: number;
    y: number;
    vx: number;
    vy: number;
    angle: number;
    spin: number;
    size: number;
    color: string;
}

/**
 * Confetti - Small burst when someone takes a shift
 * Drawn on a temporary canvas, which is removed when the burst is over.
 * Skipped when the user prefers reduced motion.
 *
 * Events:
 * - listens to `shift.assigned` with `{ date, slot, color }`
 */
export default class Confetti {
    static #instance: Confetti;

    protected config = {
        pieces: 42,
        duration: 1400, // ms
        gravity: 0.32,
        drag: 0.985,
        colors: 4, // the person's color plus three random tag colors
    };

    protected canvas: HTMLCanvasElement | null = null;

    protected constructor() {
        this.init();
    }

    public static getInstance(): Confetti {
        if (!Confetti.#instance) {
            Confetti.#instance = new Confetti();
        }
        return Confetti.#instance;
    }

    protected init(): void {
        subscribe<ShiftAssigned>('shift.assigned', (_, detail) => this.burst(detail));
    }

    protected burst({ date, slot, color }: ShiftAssigned): void {
        if (prefersReducedMotion() || this.canvas) return;

        // Burst from the shift that was just taken, otherwise from the middle
        const target = document.querySelector(
            `.js-shift[data-date="${date}"][data-slot="${slot}"]`,
        );
        const rect = target?.getBoundingClientRect();
        const originX = rect ? rect.left + rect.width * 0.75 : window.innerWidth / 2;
        const originY = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;

        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        if (!context) return;

        const ratio = window.devicePixelRatio || 1;
        canvas.className = 'confetti';
        canvas.width = window.innerWidth * ratio;
        canvas.height = window.innerHeight * ratio;
        canvas.setAttribute('aria-hidden', 'true');
        context.scale(ratio, ratio);
        document.body.append(canvas);
        this.canvas = canvas;

        const colors = this.colors(color);
        const pieces: Piece[] = Array.from({ length: this.config.pieces }, () => {
            const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9;
            const speed = 6 + Math.random() * 7;
            return {
                x: originX,
                y: originY,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                angle: Math.random() * Math.PI,
                spin: (Math.random() - 0.5) * 0.4,
                size: 5 + Math.random() * 4,
                color: colors[Math.floor(Math.random() * colors.length)],
            };
        });

        const start = performance.now();
        const frame = (now: number): void => {
            const progress = (now - start) / this.config.duration;
            context.clearRect(0, 0, window.innerWidth, window.innerHeight);
            context.globalAlpha = Math.max(0, 1 - Math.max(0, progress - 0.6) / 0.4);

            for (const piece of pieces) {
                piece.vx *= this.config.drag;
                piece.vy = piece.vy * this.config.drag + this.config.gravity;
                piece.x += piece.vx;
                piece.y += piece.vy;
                piece.angle += piece.spin;

                context.save();
                context.translate(piece.x, piece.y);
                context.rotate(piece.angle);
                context.fillStyle = piece.color;
                context.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
                context.restore();
            }

            if (progress < 1) {
                requestAnimationFrame(frame);
            } else {
                canvas.remove();
                this.canvas = null;
            }
        };
        requestAnimationFrame(frame);
    }

    /** Tag colors from the custom properties, the person's own color first */
    protected colors(own: number): string[] {
        const style = getComputedStyle(document.documentElement);
        const read = (n: number): string => style.getPropertyValue(`--tag-${n}`).trim();
        const others = Array.from({ length: 16 }, (_, i) => i + 1) // the bright ones
            .filter((n) => n !== own)
            .sort(() => Math.random() - 0.5)
            .slice(0, this.config.colors - 1);
        // The own color twice as often
        return [own, own, ...others].map(read).filter(Boolean);
    }
}
