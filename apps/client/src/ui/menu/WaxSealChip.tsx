import { useCallback, useState } from "react";

type Props = {
  code: string;
  inviteUrl?: string;
};

export function WaxSealChip({ code, inviteUrl }: Props) {
  const [copied, setCopied] = useState(false);
  const onCopy = useCallback(async () => {
    const text = inviteUrl || code;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      window.prompt("Copy this:", text);
    }
  }, [inviteUrl, code]);

  return (
    <div className="wax-seal-wrap">
      <div className="wax-seal-chip" role="group" aria-label="Room code">
        <span className="wax-seal-chip-seal" aria-hidden>
          <svg viewBox="0 0 64 64" width="64" height="64">
            <defs>
              <radialGradient id="waxGrad" cx="40%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#d96452" />
                <stop offset="60%" stopColor="#8b2a1f" />
                <stop offset="100%" stopColor="#4c1612" />
              </radialGradient>
            </defs>
            <path
              d="M32 4 L38 10 L48 8 L48 18 L56 24 L50 32 L56 40 L48 46 L48 56 L38 54 L32 60 L26 54 L16 56 L16 46 L8 40 L14 32 L8 24 L16 18 L16 8 L26 10 Z"
              fill="url(#waxGrad)"
              stroke="#3a100b"
              strokeWidth="1.2"
              opacity="0.97"
            />
            <polygon
              points="32,18 42,24 42,36 32,42 22,36 22,24"
              fill="#3a100b"
              opacity="0.55"
            />
            <polygon
              points="32,20 40,25 40,35 32,40 24,35 24,25"
              fill="none"
              stroke="#f2c495"
              strokeWidth="0.8"
              opacity="0.7"
            />
          </svg>
        </span>
        <span className="wax-seal-chip-body">
          <span className="wax-seal-chip-label">Room code</span>
          <span className="wax-seal-chip-code">{code}</span>
        </span>
      </div>
      <button
        type="button"
        className="wax-seal-copy-btn"
        onClick={onCopy}
        title={inviteUrl ? "Copy invite link" : "Copy room code"}
      >
        <span className="wax-seal-copy-btn-label">{copied ? "Copied" : "Copy link"}</span>
      </button>
    </div>
  );
}
