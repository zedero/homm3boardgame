import { MatDialog } from '@angular/material/dialog';

/** Whether a key press is meant for the map, not for a dialog or an input. */
export const isMapShortcut = (
  event: KeyboardEvent,
  dialog: MatDialog
): boolean => {
  const target = event.target as HTMLElement;
  return (
    !event.defaultPrevented &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    dialog.openDialogs.length === 0 &&
    !target.isContentEditable &&
    !target.matches?.('input, textarea, select')
  );
};
