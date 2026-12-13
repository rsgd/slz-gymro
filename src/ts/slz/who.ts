import Store from '@ts/slz/store';
import { config } from '@ts/slz/config';
import { publish, subscribe } from '@ts/humans/helper';

/**
 * Who - Greeting in the header ("Moin Eva ···"), a random greeting per visit
 * Opens the "Wer bist du?" sheet.
 *
 * DOM Hooks:
 * - `.js-who` - trigger button
 * - `.js-who-label` - greeting text
 */
export default class Who {
    static #instance: Who;

    protected ui = {
        trigger: '.js-who',
        label: '.js-who-label',
    };

    protected store = Store.getInstance();
    protected label: HTMLElement | null = null;
    protected greeting = config.greetings[Math.floor(Math.random() * config.greetings.length)];

    protected constructor() {
        this.init();
    }

    public static getInstance(): Who {
        if (!Who.#instance) {
            Who.#instance = new Who();
        }
        return Who.#instance;
    }

    protected init(): void {
        this.label = document.querySelector(this.ui.label);

        document.querySelector(this.ui.trigger)?.addEventListener('click', () => {
            if (this.store.isLoaded) publish('sheet.requested', { name: 'who' });
        });

        subscribe('store.updated', () => this.render());
        this.render();
    }

    protected render(): void {
        if (!this.label) return;
        const me = this.store.me;
        this.label.textContent = me ? `${this.greeting} ${me.name}` : 'Wer bist du?';
    }
}
