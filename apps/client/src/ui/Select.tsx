import { forwardRef } from "react";

type Props = import("react").SelectHTMLAttributes<HTMLSelectElement> & {
  /** Optional label text for screen readers when no visible label exists. */
  "aria-label"?: string;
};

export const Select = forwardRef<HTMLSelectElement, Props>(function Select(
  { className, children, ...rest }: Props,
  ref,
) {
  const cls = ["ui-select", className].filter(Boolean).join(" ");
  return (
    <select ref={ref} className={cls} {...rest}>
      {children}
    </select>
  );
});

