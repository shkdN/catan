import type { PlayerColorIndex } from "@catan/shared";

export type ColorPickerDialogProps = {
  open: boolean;
  onClose: () => void;
  currentColor: PlayerColorIndex;
  slotsTakenByOthers: ReadonlySet<PlayerColorIndex>;
  onPick: (c: PlayerColorIndex) => void;
};
