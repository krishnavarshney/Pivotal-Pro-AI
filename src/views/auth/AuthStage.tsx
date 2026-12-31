import { FC, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Pause, Play } from 'lucide-react';
import { cn } from '../../components/ui/utils';

const MotionDiv = motion.div as any;
const MotionSpan = motion.span as any;

/** Revenue by region and month, added up from the sample file site/coffee-orders.csv. */
const REGIONS = ['East', 'North', 'South', 'West'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const REVENUE = [
    [3036, 4258, 5088, 5023, 5309, 7490, 4188, 9020, 5460, 5772, 5569, 5330],
    [7672, 8303, 9664, 7888, 10968, 9374, 14155, 13166, 10605, 10235, 11301, 11668],
    [11840, 11070, 15109, 11049, 10564, 18891, 20260, 21054, 20563, 16492, 19436, 3633],
    [3938, 3028, 4254, 3443, 4868, 4380, 4633, 3546, 4571, 4317, 5884, 6274],
];
const TOTALS = MONTHS.map((_month, m) => REVENUE.reduce((sum, row) => sum + row[m], 0));
const HIGHEST = Math.max(...REVENUE.flat());
const SOUTH = 2;
const DECEMBER = 11;

const SCENES = [
    { title: ['Drop in a', 'spreadsheet.'], text: 'CSV, Excel or a JSON address.' },
    { title: ['Watch it', 'take shape.'], text: 'Twelve months of a coffee seller, four regions. Sample data.' },
    { title: ['Spot', 'the fall.'], text: 'December is 36% below November.' },
    { title: ['Know', 'the reason.'], text: 'South went from 19,436 to 3,633. Worked out from the rows, without AI.' },
];
const [SHEET, BARS, LINE, REASON] = [0, 1, 2, 3];
const SCENE_MS = 4600;
const MOVE_MS = 1100;

type Rgb = [number, number, number];
const INK = '#0a0f1f';
const BLUE: Rgb = [107, 147, 255];
const ORANGE: Rgb = [255, 138, 61];
const PAPER: Rgb = [24, 33, 62];

interface Cell { x: number; y: number; w: number; h: number; round: number; color: Rgb; alpha: number; text: number }
interface Area { left: number; top: number; width: number; height: number }

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);
const between = (a: number, b: number, t: number) => a + (b - a) * t;
const blend = (a: Cell, b: Cell, t: number): Cell => ({
    x: between(a.x, b.x, t), y: between(a.y, b.y, t), w: between(a.w, b.w, t), h: between(a.h, b.h, t), round: between(a.round, b.round, t),
    color: a.color.map((v, i) => between(v, b.color[i], t)) as Rgb, alpha: between(a.alpha, b.alpha, t), text: between(a.text, b.text, t),
});

/** The place of one number in a scene. Each number stays itself, only its shape changes. */
const place = (scene: number, r: number, m: number, { left, top, width, height }: Area): Cell => {
    const step = width / MONTHS.length;
    const x = left + m * step;
    const highest = Math.max(...TOTALS);
    const value = REVENUE[r][m];
    if (scene === SHEET) {
        const h = height / REGIONS.length;
        return { x: x + 1.5, y: top + r * h + 1.5, w: step - 3, h: h - 3, round: 4, color: PAPER, alpha: 1, text: 1 };
    }
    if (scene === BARS) {
        const below = REVENUE.slice(r + 1).reduce((sum, row) => sum + row[m], 0);
        const scale = height / highest;
        return { x: x + step * 0.14, y: top + height - (below + value) * scale + 1, w: step * 0.72, h: Math.max(1, value * scale - 2), round: 3, color: BLUE, alpha: 1 - r * 0.2, text: 0 };
    }
    if (scene === LINE) {
        const size = m === DECEMBER ? 14 : 8;
        return { x: x + step / 2 - size / 2, y: top + height * (1 - TOTALS[m] / highest) - size / 2, w: size, h: size, round: size / 2, color: m === DECEMBER ? ORANGE : BLUE, alpha: 1, text: 0 };
    }
    const lane = height / REGIONS.length;
    const h = Math.max(2, (value / HIGHEST) * lane * 0.74);
    const isReason = r === SOUTH;
    return { x: x + step * 0.14, y: top + (r + 1) * lane - h, w: step * 0.72, h, round: 3, color: isReason && m >= DECEMBER - 1 ? ORANGE : BLUE, alpha: isReason ? 1 : 0.28, text: 0 };
};

/** One canvas for all scenes, because forty-eight numbers that change shape at once are too much for the page itself. */
const useScene = (scene: number, isStill: boolean) => {
    const canvas = useRef<HTMLCanvasElement>(null);
    const cells = useRef<Cell[] | null>(null);

    useEffect(() => {
        const element = canvas.current!;
        const context = element.getContext('2d')!;
        let area: Area = { left: 0, top: 0, width: 0, height: 0 };
        let size = { width: 0, height: 0 };
        let from: Cell[] = [];
        let frame = 0;
        let start = 0;

        const draw = (now: number) => {
            const time = isStill ? Infinity : now - start;
            const { width, height } = size;
            if (area.width <= 0) return;
            context.clearRect(0, 0, width, height);
            const step = area.width / MONTHS.length;
            const arrival = isStill ? 1 : ease((time - MOVE_MS * 0.7) / 900);

            const now48 = from.map((cell, i) => {
                const m = i % MONTHS.length;
                const r = Math.floor(i / MONTHS.length);
                // A wave from left to right
                return blend(cell, place(scene, r, m, area), ease((time - m * 32 - r * 18) / MOVE_MS));
            });
            cells.current = now48;

            if (scene === LINE) {
                context.save();
                context.beginPath();
                context.rect(area.left, 0, area.width * arrival, height);
                context.clip();
                context.beginPath();
                MONTHS.forEach((_month, m) => context.lineTo(area.left + (m + 0.5) * step, area.top + area.height * (1 - TOTALS[m] / Math.max(...TOTALS))));
                context.lineWidth = 3;
                context.lineJoin = 'round';
                context.strokeStyle = `rgb(${BLUE})`;
                context.stroke();
                context.restore();
            }

            const isNarrow = step < 46;
            context.textBaseline = 'middle';
            now48.forEach(({ x, y, w, h, round, color, alpha, text }, i) => {
                context.globalAlpha = alpha;
                context.fillStyle = `rgb(${color.map(Math.round)})`;
                context.beginPath();
                context.roundRect(x, y, w, h, Math.max(0, Math.min(round, w / 2, h / 2)));
                context.fill();
                if (text < 0.02) return;
                context.globalAlpha = text * 0.92;
                context.fillStyle = '#dbe4ff';
                context.textAlign = 'right';
                context.font = `500 ${isNarrow ? 8 : Math.min(14, step * 0.2)}px "Roboto Mono", monospace`;
                const value = REVENUE[Math.floor(i / 12)][i % 12];
                context.fillText(isNarrow ? `${(value / 1000).toFixed(0)}k` : value.toLocaleString('en'), x + w - (isNarrow ? 4 : 9), y + h / 2);
            });

            context.globalAlpha = 0.62;
            context.fillStyle = '#dbe4ff';
            context.font = `500 ${isNarrow ? 9 : 12}px Archivo, sans-serif`;
            context.textAlign = 'center';
            MONTHS.forEach((month, m) => { if (!isNarrow || m % 2 === 1) context.fillText(month, area.left + (m + 0.5) * step, area.top + area.height + 18); });

            if (scene === LINE) {
                const x = area.left + (DECEMBER + 0.5) * step;
                const y = area.top + area.height * (1 - TOTALS[DECEMBER] / Math.max(...TOTALS));
                const pulse = isStill ? 0.35 : (time % 1500) / 1500;
                context.globalAlpha = arrival * (1 - pulse) * 0.8;
                context.strokeStyle = `rgb(${ORANGE})`;
                context.lineWidth = 2;
                context.beginPath();
                context.arc(x, y, 8 + pulse * 22, 0, 2 * Math.PI);
                context.stroke();
                context.globalAlpha = arrival;
                context.fillStyle = `rgb(${ORANGE})`;
                context.textAlign = 'right';
                context.font = `800 ${isNarrow ? 22 : 40}px Archivo, sans-serif`;
                context.fillText('\u221236%', x + step * 0.3, y + (isNarrow ? 28 : 46));
            }
            if (scene === REASON) {
                context.textAlign = 'left';
                REGIONS.forEach((region, r) => {
                    context.globalAlpha = arrival * (r === SOUTH ? 1 : 0.5);
                    context.fillStyle = r === SOUTH ? `rgb(${ORANGE})` : '#dbe4ff';
                    context.font = `${r === SOUTH ? 800 : 500} ${isNarrow ? 10 : 14}px Archivo, sans-serif`;
                    context.fillText(region, area.left + step * 0.14, area.top + ((r + 1) * area.height) / 4 - (Math.max(...REVENUE[r]) / HIGHEST) * (area.height / 4) * 0.74 - (isNarrow ? 7 : 12));
                });
            }
            context.globalAlpha = 1;
        };

        const loop = (now: number) => {
            start ||= now;
            draw(now);
            // Only the pulse goes on after the numbers arrived
            if (scene === LINE || now - start < MOVE_MS * 2.2) frame = requestAnimationFrame(loop);
        };
        const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => {
            const ratio = Math.min(2, window.devicePixelRatio || 1);
            element.width = Math.round(width * ratio);
            element.height = Math.round(height * ratio);
            context.setTransform(ratio, 0, 0, ratio, 0, 0);
            size = { width, height };
            const isFirst = area.width === 0;
            area = { left: width * 0.02, top: height * 0.04, width: width * 0.96, height: height * 0.96 - 40 };
            const home = REVENUE.flatMap((row, r) => row.map((_value, m) => place(SHEET, r, m, area)));
            if (isFirst) {
                // At first the numbers fall into their cells
                from = cells.current ?? home.map((cell, i) => ({ ...cell, y: cell.y - height * (0.5 + ((i * 7) % 11) / 10), alpha: 0, text: 0 }));
                if (!isStill) frame = requestAnimationFrame(loop);
            }
            if (isStill || !isFirst) draw(isStill ? 0 : performance.now());
        });
        observer.observe(element);
        // The canvas does not know when a font arrives
        if (isStill) void document.fonts.ready.then(() => draw(0));
        return () => {
            observer.disconnect();
            cancelAnimationFrame(frame);
        };
    }, [scene, isStill]);

    return canvas;
};

/** The sheet lies on the table and stands up as it becomes a chart. */
const CAMERA = [
    'perspective(1400px) rotateX(46deg) rotateZ(-9deg) scale(0.94) translateY(-3%)',
    'perspective(1400px) rotateX(8deg) rotateY(-9deg)',
    'perspective(1400px) rotateX(0deg) rotateY(0deg)',
    'perspective(1400px) rotateX(5deg) rotateY(9deg)',
];

const LINE_VARIANTS = {
    hidden: { y: '110%', fontVariationSettings: "'wdth' 62" },
    shown: { y: '0%', fontVariationSettings: "'wdth' 118", transition: { duration: 0.9, ease: [0.16, 1, 0.3, 1] } },
    gone: { y: '-110%', transition: { duration: 0.25, ease: 'easeIn' } },
};
const Headline: FC<{ lines: string[] }> = ({ lines }) => (
    <MotionDiv className="auth-headline" initial="hidden" animate="shown" exit="gone" transition={{ staggerChildren: 0.1 }}>
        {lines.map(line => <span key={line} className="block overflow-hidden whitespace-nowrap pb-[0.1em]"><MotionSpan className="inline-block" variants={LINE_VARIANTS}>{line}</MotionSpan></span>)}
    </MotionDiv>
);

export const AuthStage: FC = () => {
    const isStill = Boolean(useReducedMotion());
    const [scene, setScene] = useState(isStill ? REASON : SHEET);
    const [isPaused, setIsPaused] = useState(false);
    const isPlaying = !isStill && !isPaused;
    const canvas = useScene(scene, isStill);

    useEffect(() => {
        if (!isPlaying) return;
        const timer = setTimeout(() => setScene(current => (current + 1) % SCENES.length), SCENE_MS);
        return () => clearTimeout(timer);
    }, [scene, isPlaying]);

    return (
        <section aria-label="What the app does" className="relative flex min-h-0 flex-col overflow-hidden text-[#eef2ff]" style={{ background: INK }}>
            <div aria-hidden className="auth-light" data-scene={scene} />
            <div className="relative min-h-0 flex-1 px-5 pt-14 sm:px-10 lg:px-14 lg:pt-24">
                <canvas
                    ref={canvas} aria-hidden className="h-full w-full"
                    style={{ transform: isStill ? undefined : CAMERA[scene], transition: 'transform 1400ms cubic-bezier(0.65, 0, 0.35, 1)' }}
                />
            </div>
            <div className="relative px-5 pb-4 pt-1 sm:px-10 sm:pb-10 lg:px-14 lg:pb-12">
                <p className="sr-only">Drop in a spreadsheet and see what changed, and why. The numbers are worked out in your browser.</p>
                <div aria-hidden className="auth-headline h-[2.3em]">
                    <AnimatePresence mode="wait" initial={!isStill}><Headline key={scene} lines={SCENES[scene].title} /></AnimatePresence>
                </div>
                <div className="flex items-end justify-between gap-6 sm:mt-3">
                    <AnimatePresence mode="wait">
                        <MotionDiv key={scene} aria-hidden className="hidden text-sm text-[#b9c5ea] sm:block lg:text-base" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.35 } }} exit={{ opacity: 0, transition: { duration: 0.15 } }}>
                            {SCENES[scene].text}
                        </MotionDiv>
                    </AnimatePresence>
                    <div className="-mr-1.5 ml-auto flex flex-shrink-0 items-center gap-1">
                        {SCENES.map(({ title }, i) => (
                            <button key={title[1]} type="button" aria-label={title.join(' ')} aria-current={i === scene || undefined} onClick={() => { setScene(i); setIsPaused(true); }} className="group flex h-6 w-7 items-center sm:w-9">
                                <span className="block h-1 w-full overflow-hidden rounded-full bg-white/25 group-hover:bg-white/45">
                                    {i === scene && <span className={cn('block h-full w-full origin-left rounded-full bg-[#ff8a3d]', isPlaying && 'auth-progress')} style={{ animationDuration: `${SCENE_MS}ms` }} />}
                                </span>
                            </button>
                        ))}
                        {!isStill && (
                            <button type="button" aria-label={isPaused ? 'Play the animation' : 'Pause the animation'} onClick={() => setIsPaused(!isPaused)} className="ml-1 rounded-md p-1.5 hover:bg-white/10">
                                {isPaused ? <Play size={14} /> : <Pause size={14} />}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </section>
    );
};
