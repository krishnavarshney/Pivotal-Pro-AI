import { flushSync } from 'react-dom';

/** Changes the page while the browser moves from a picture of the old one to the new one. `className` picks the movement in the styles. Without it where it is not supported or not wanted. */
export const withTransition = async (className: string, update: () => void) => {
    const page = document as Document & { startViewTransition?: (update: () => void) => { updateCallbackDone: Promise<void>; finished: Promise<void> } };
    if (!page.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return update();
    document.documentElement.classList.add(className);
    const transition = page.startViewTransition(() => flushSync(update));
    void transition.finished.catch(() => undefined).then(() => document.documentElement.classList.remove(className));
    await transition.updateCallbackDone;
};

/** Light or dark, growing out of the control that has the focus. */
export const revealTheme = (update: () => void) => {
    const { left, top, width, height } = (document.activeElement ?? document.body).getBoundingClientRect();
    const [x, y] = [left + width / 2, top + height / 2];
    const { style } = document.documentElement;
    style.setProperty('--reveal-x', `${x}px`);
    style.setProperty('--reveal-y', `${y}px`);
    style.setProperty('--reveal-size', `${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px`);
    void withTransition('is-changing-theme', update);
};
