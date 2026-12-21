import Store from '@ts/slz/store';
import { subscribe } from '@ts/humans/helper';
import type { Filter } from '@ts/slz/types';

/**
 * NavFilter - Floating filter at the bottom (Alle / Meine / Offen)
 *
 * The active "Meine Schichten" looks like the person's own tag.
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

    protected config = {
        tagClass: 'is-tag',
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

            const color = active && item.dataset.filter === 'mine' ? this.store.me?.color : null;
            item.classList.toggle(this.config.tagClass, Boolean(color));
            if (color) item.style.setProperty('--_tag-color', `var(--tag-${color})`);

            item.textContent = (active ? item.dataset.labelActive : item.dataset.label) ?? '';
            // "Meine" needs a person
            item.hidden = item.dataset.filter === 'mine' && !this.store.me;
        }
    }
}
