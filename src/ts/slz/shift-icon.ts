/**
 * Shift icon (Figma: icon/Tageszeit) - circle with one half filled.
 * The markup sits in the templates, this only flips it for the late shift.
 */
export function markShiftIcon(root: ParentNode, index: number): void {
    root.querySelector('.shift-icon')?.classList.toggle('shift-icon--late', index === 1);
}
