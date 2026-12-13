import { cloneTemplate, firstElement } from '@ts/humans/helper';
import type { Person } from '@ts/slz/types';

/**
 * Creates a person tag from #tpl-tag, or a clickable chip from #tpl-chip
 * The color is passed as internal custom property `--_tag-color`
 * Compact tags (E/Tag kompakt) are used for display only: schedule rows and sheet titles
 */
export function createTag(person: Person, asButton = false, compact = false): HTMLElement {
    const element = firstElement(cloneTemplate(asButton ? 'tpl-chip' : 'tpl-tag'));
    element.textContent = person.name;
    element.classList.toggle('tag--compact', compact);
    element.style.setProperty('--_tag-color', `var(--tag-${person.color})`);

    return element;
}
