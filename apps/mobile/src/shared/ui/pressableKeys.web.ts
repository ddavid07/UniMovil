// Only supplement Pressable roles rendered as divs. Native controls handle their own keys.
export function handlePressableKey(event: KeyboardEvent) {
  const { target, key } = event;
  if (
    event.defaultPrevented ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.isComposing ||
    !(target instanceof HTMLDivElement) ||
    target.getAttribute('aria-disabled') === 'true'
  )
    return;

  const role = target.getAttribute('role');
  if (role === 'link' && key === 'Enter') {
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) target.click();
    return;
  }
  if (role !== 'radio' && role !== 'checkbox' && role !== 'tab') return;

  if (key === ' ') {
    event.preventDefault();
    if (!event.repeat) target.click();
    return;
  }

  if (role === 'checkbox') return;
  const group = target.closest(
    role === 'tab' ? '[role="tablist"]' : '[role="radiogroup"]',
  );
  if (!group) return;
  const previous = key === 'ArrowLeft' || (role === 'radio' && key === 'ArrowUp');
  const next = key === 'ArrowRight' || (role === 'radio' && key === 'ArrowDown');
  if (!previous && !next) return;
  const choices = Array.from(
    group.querySelectorAll<HTMLElement>(`[role="${role}"]:not([aria-disabled="true"])`),
  );
  const index = choices.indexOf(target);
  if (index < 0) return;
  event.preventDefault();
  const choice =
    choices[(index + (previous ? -1 : 1) + choices.length) % choices.length];
  choice?.focus();
  choice?.click();
}
