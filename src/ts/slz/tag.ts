import { cloneTemplate, firstElement } from '@ts/humans/helper';
import type { Person } from '@ts/slz/types';

/**
 * Creates a person tag from #tpl-tag, or a clickable chip from #tpl-chip
 * The color is passed as internal custom property `--_tag-color`
 */
export function createTag(person: Person, asButton = false): HTMLElement {
    const element = firstElement(cloneTemplate(asButton ? 'tpl-chip' : 'tpl-tag'));
    element.textContent = person.name;
    element.style.setProperty('--_tag-color', `var(--tag-${person.color})`);

    return element;
}
