import { useCallback, useState, type KeyboardEvent } from "react";
import { MenuDialog } from "./MenuDialog";
import { generateRandomName } from "../../randomName";

type Props = {
  open: boolean;
  onClose: () => void;
  name: string;
  setName: (v: string) => void;
  joinCode: string;
  setJoinCode: (v: string) => void;
  onJoinRoomByCode: (code: string) => void;
  onSpectateRoomByCode: (code: string) => void;
};

export function JoinRoomDialog({
  open,
  onClose,
  name,
  setName,
  joinCode,
  setJoinCode,
  onJoinRoomByCode,
  onSpectateRoomByCode,
}: Props) {
  const [asSpectator, setAsSpectator] = useState(false);

  const submit = useCallback(() => {
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    if (asSpectator) onSpectateRoomByCode(code);
    else onJoinRoomByCode(code);
    onClose();
  }, [joinCode, onClose, onJoinRoomByCode, onSpectateRoomByCode, asSpectator]);

  const onKey = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") submit();
    },
    [submit],
  );

  return (
    <MenuDialog open={open} onClose={onClose} eyebrow="Join a match" title="Enter the Sealed Scroll" size="sm">
      <p className="menu-dialog-lead">
        Paste the 4-letter code your host shared, then step into the lobby.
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
        <label className="menu-field">
          <span className="menu-field-label">Room code</span>
          <input
            className="menu-field-input menu-field-input--code"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            onKeyDown={onKey}
            placeholder="ABCD"
            inputMode="text"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={8}
            autoFocus
          />
        </label>
        <label className="menu-field menu-field--inline">
          <input
            type="checkbox"
            checked={asSpectator}
            onChange={(e) => setAsSpectator(e.target.checked)}
          />
          <span>Watch as spectator (read-only, no seat at the table)</span>
        </label>
      </div>
      <div className="menu-dialog-actions">
        <button type="button" className="btn-ghost btn-compact" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn-primary menu-dialog-cta"
          onClick={submit}
          disabled={joinCode.trim().length === 0}
        >
          {asSpectator ? "Spectate room" : "Join room"}
        </button>
      </div>
    </MenuDialog>
  );
}
