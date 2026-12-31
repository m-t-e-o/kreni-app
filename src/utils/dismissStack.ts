/** What is open right now and closes on Escape or Android's Back, the topmost last. */
const stack: (() => void)[] = [];

/** Close the topmost. False when nothing is open, so Back can do its usual thing. */
export function dismissTop(): boolean {
  const top = stack.at(-1);
  top?.();
  return !!top;
}

/** Returns what takes it off the stack again. */
export function pushDismiss(dismiss: () => void): () => void {
  stack.push(dismiss);
  return () => {
    const i = stack.lastIndexOf(dismiss);
    if (i >= 0) stack.splice(i, 1);
  };
}
