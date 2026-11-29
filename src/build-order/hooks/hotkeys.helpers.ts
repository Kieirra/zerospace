// Page shortcuts stay off while a field handles the keys itself (text, number, select), a dialog is open or a part of
// the page is busy (Optimize searching, US-010).
export const isShortcutBlocked = (event: KeyboardEvent) =>
  isTyping(event.target) || document.querySelector('dialog[open], [aria-busy="true"]') !== null;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLInputElement && !NON_TEXT_INPUTS.includes(target.type)));

const NON_TEXT_INPUTS = ['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color'];
