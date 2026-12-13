import Store from '@ts/slz/store';
import { subscribe } from '@ts/humans/helper';
import type { Filter } from '@ts/slz/types';

/**
 * NavFilter - Floating filter at the bottom (Alle / Meine / Offen)
 *
 * DOM Hooks:
 * - `.js-nav-filter` - container with `[data-filter]` buttons
 */
export default class NavFilter {
    static #instance: NavFilter;

    protected ui = {
        container: '.js-nav-filter',
        item: '[data-filter]',
    };

    protected store = Store.getInstance();
    protected items: HTMLButtonElement[] = [];

    protected constructor() {
        this.init();
    }

    public static getInstance(): NavFilter {
        if (!NavFilter.#instance) {
            NavFilter.#instance = new NavFilter();
        }
        return NavFilter.#instance;
    }

    protected init(): void {
        const container = document.querySelector(this.ui.container);
        if (!container) return;

        this.items = [...container.querySelectorAll<HTMLButtonElement>(this.ui.item)];
        container.addEventListener('click', (event) => {
            const item = (event.target as HTMLElement).closest<HTMLButtonElement>(this.ui.item);
            if (!item) return;

            this.store.setFilter(item.dataset.filter as Filter);
            window.scrollTo({ top: 0 });
        });

        subscribe('store.updated', () => this.render());
    }

    protected render(): void {
        // The active filter spells out "… Schichten"
        for (const item of this.items) {
            const active = item.dataset.filter === this.store.filter;
            item.setAttribute('aria-pressed', String(active));
            item.textContent = (active ? item.dataset.labelActive : item.dataset.label) ?? '';
        }
    }
}
