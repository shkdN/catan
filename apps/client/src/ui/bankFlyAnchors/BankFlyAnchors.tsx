import { RESOURCES } from "@catan/shared";

export function BankFlyAnchors() {
  return (
    <div className="bank-fly-anchors" aria-hidden="true">
      {RESOURCES.map((resource) => (
        <div
          key={resource}
          className="bank-fly-anchor"
          data-fly-anchor={`bank-${resource}`}
        />
      ))}
      <div className="bank-fly-anchor bank-fly-anchor--bank" data-fly-anchor="bank" />
      <div className="bank-fly-anchor bank-fly-anchor--dev" data-fly-anchor="dev-deck" />
    </div>
  );
}
