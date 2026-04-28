import { useCallback, useId } from "react";
import { MenuDialog } from "./MenuDialog";
import { ToggleSwitch } from "../ToggleSwitch";
import { generateRandomName } from "../../randomName";

type Props = {
  open: boolean;
  onClose: () => void;
  name: string;
  setName: (v: string) => void;
  createAsPublic: boolean;
  setCreateAsPublic: (v: boolean) => void;
  onCreateRoom: () => void;
};

export function HostRoomDialog({
  open,
  onClose,
  name,
  setName,
  createAsPublic,
  setCreateAsPublic,
  onCreateRoom,
}: Props) {
  const id = useId();
  const submit = useCallback(() => {
    onCreateRoom();
    onClose();
  }, [onClose, onCreateRoom]);
  return (
    <MenuDialog open={open} onClose={onClose} eyebrow="Host a match" title="Raise Your Banner" size="md">
      <p className="menu-dialog-lead">
        You'll be given a 4-letter code. Share it with friends and they'll appear at the table.
      </p>
      <div className="menu-dialog-form">
        <label className="menu-field">
          <span className="menu-field-label">Your settler name</span>
          <div className="menu-field-row">
            <input
              className="menu-field-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="How you appear in the lobby"
              autoFocus
            />
            <button
              type="button"
              className="btn-ghost btn-compact"
              onClick={() => setName(generateRandomName())}
            >
              Randomize
            </button>
          </div>
        </label>

        <div className="menu-field menu-switch-field">
          <ToggleSwitch
            id={`${id}-public`}
            checked={createAsPublic}
            onCheckedChange={setCreateAsPublic}
          />
          <label htmlFor={`${id}-public`} className="menu-switch-label">
            <span className="menu-switch-title">List as a public lobby</span>
            <span className="menu-switch-desc">Anyone can find this match in the public browser.</span>
          </label>
        </div>
      </div>
      <div className="menu-dialog-actions">
        <button type="button" className="btn-ghost btn-compact" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn-primary menu-dialog-cta" onClick={submit}>
          Create room
        </button>
      </div>
    </MenuDialog>
  );
}
