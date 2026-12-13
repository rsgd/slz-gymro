import { subscribe } from '@ts/humans/helper';

/**
 * Toast - Short status message at the top
 *
 * Events:
 * - listens to `toast.show` with `{ message }`
 *
 * DOM Hooks:
 * - `.js-toast`
 */
export default class Toast {
    static #instance: Toast;

    protected ui = { toast: '.js-toast' };
    protected config = { visibleClass: 'is-visible', duration: 3200 };

    protected element: HTMLElement | null = null;
    protected timer = 0;

    protected constructor() {
        this.init();
    }

    public static getInstance(): Toast {
        if (!Toast.#instance) {
            Toast.#instance = new Toast();
        }
        return Toast.#instance;
    }

    protected init(): void {
        this.element = document.querySelector(this.ui.toast);
        subscribe<{ message: string }>('toast.show', (_, payload) => this.show(payload.message));
    }

    public show(message: string): void {
        if (!this.element) return;

        this.element.textContent = message;
        this.element.classList.add(this.config.visibleClass);
        window.clearTimeout(this.timer);
        this.timer = window.setTimeout(() => {
            this.element?.classList.remove(this.config.visibleClass);
        }, this.config.duration);
    }
}
