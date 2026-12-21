import Store from '@ts/slz/store';
import { config } from '@ts/slz/config';
import { storage } from '@ts/humans/storage';
import { publish, subscribe } from '@ts/humans/helper';

/**
 * Who - Header: group name and greeting ("Moin Eva ···"), a random greeting per visit
 * Coming back to the app after a longer break counts as a new visit.
 * Without a person it says "Nur ansehen". Opens the menu.
 *
 * DOM Hooks:
 * - `.js-head-title` - group name
 * - `.js-who` - trigger button
 * - `.js-who-label` - greeting text
 */
export default class Who {
    static #instance: Who;

    protected ui = {
        title: '.js-head-title',
        trigger: '.js-who',
        label: '.js-who-label',
    };

    protected store = Store.getInstance();
    protected label: HTMLElement | null = null;
    protected title: HTMLElement | null = null;
    protected greeting = this.pickGreeting();
    protected hiddenAt: number | null = null;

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
        this.title = document.querySelector(this.ui.title);

        document.querySelector(this.ui.trigger)?.addEventListener('click', () => {
            if (this.store.isLoaded) publish('sheet.requested', { name: 'menu' });
        });

        document.addEventListener('visibilitychange', () => this.handleVisibility());

        subscribe('store.updated', () => this.render());
        this.render();
    }

    /** An installed app often stays in memory for days, so a page load alone is not enough */
    protected handleVisibility(): void {
        if (document.hidden) {
            this.hiddenAt = Date.now();
            return;
        }

        const away = this.hiddenAt === null ? 0 : Date.now() - this.hiddenAt;
        this.hiddenAt = null;
        if (away < config.greetingPause) return;

        this.greeting = this.pickGreeting();
        this.render();
    }

    /** Random greeting, never the same twice in a row */
    protected pickGreeting(): string {
        const last = storage.get(config.storageKeys.greeting);
        const options = config.greetings.filter((greeting) => greeting !== last);
        const greeting = options[Math.floor(Math.random() * options.length)] ?? config.greetings[0];
        storage.set(config.storageKeys.greeting, greeting);
        return greeting;
    }

    protected render(): void {
        const { me, group, isLoaded } = this.store;
        const title = group?.title ?? config.title;
        if (this.title && this.title.textContent !== title) this.title.textContent = title;
        if (this.label) {
            this.label.textContent = me ? `${this.greeting} ${me.name}` : isLoaded ? 'Nur ansehen' : '';
        }
    }
}
