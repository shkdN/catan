type Props = {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  id?: string;
  disabled?: boolean;
  "aria-label"?: string;
};

export function ToggleSwitch({ checked, onCheckedChange, id, disabled, "aria-label": ariaLabel }: Props) {
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      className="toggle-switch"
      onClick={() => onCheckedChange(!checked)}
    >
      <span className="toggle-switch-thumb" aria-hidden />
    </button>
  );
}
