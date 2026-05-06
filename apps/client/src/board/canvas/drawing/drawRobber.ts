type DrawRobberOpts = {
  /** True while pointer is hovering — fades figure to peek under it. */
  peek?: boolean;
};

export function drawRobber(ctx: CanvasRenderingContext2D, opts: DrawRobberOpts = {}) {
  const peek = opts.peek === true;
  ctx.save();
  if (peek) ctx.globalAlpha = 0.4;

  // Foot shadow.
  ctx.save();
  ctx.fillStyle = "rgba(6,14,22,0.55)";
  ctx.beginPath();
  ctx.ellipse(0, 18, 15, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Cloak (radial gradient, centered roughly at top of figure).
  const cloak = ctx.createRadialGradient(0, -3, 0, 0, -3, 18);
  cloak.addColorStop(0, "#4a3a5a");
  cloak.addColorStop(0.55, "#2a1f3d");
  cloak.addColorStop(1, "#0d0814");
  ctx.save();
  ctx.fillStyle = cloak;
  ctx.strokeStyle = "#0d0814";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  // M-11 15 Q-13 -1 0 -15 Q13 -1 11 15 Z
  ctx.moveTo(-11, 15);
  ctx.quadraticCurveTo(-13, -1, 0, -15);
  ctx.quadraticCurveTo(13, -1, 11, 15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Cloak inner shadow.
  ctx.save();
  ctx.fillStyle = "#0d0814";
  ctx.globalAlpha = 0.35 * (peek ? 0.4 : 1);
  ctx.beginPath();
  // M-6 -6 Q-10 4 -8 13 L-11 15 L0 15 Q-2 4 -3 -4 Z
  ctx.moveTo(-6, -6);
  ctx.quadraticCurveTo(-10, 4, -8, 13);
  ctx.lineTo(-11, 15);
  ctx.lineTo(0, 15);
  ctx.quadraticCurveTo(-2, 4, -3, -4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Face circle (radial gradient).
  const face = ctx.createRadialGradient(0, -19, 0, 0, -19, 9);
  face.addColorStop(0, "#e8c39a");
  face.addColorStop(0.55, "#b48a64");
  face.addColorStop(1, "#5a3a1f");
  ctx.save();
  ctx.fillStyle = face;
  ctx.strokeStyle = "#3d2918";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(0, -16, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Hood brim.
  ctx.save();
  ctx.fillStyle = "#0d0814";
  ctx.strokeStyle = "#2a1f3d";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  // M-8.5 -20.5 L8.5 -20.5 Q7 -13 6 -14 L-6 -14 Q-7 -13 -8.5 -20.5 Z
  ctx.moveTo(-8.5, -20.5);
  ctx.lineTo(8.5, -20.5);
  ctx.quadraticCurveTo(7, -13, 6, -14);
  ctx.lineTo(-6, -14);
  ctx.quadraticCurveTo(-7, -13, -8.5, -20.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Eyes.
  ctx.save();
  ctx.fillStyle = "#8b2a1f";
  ctx.beginPath();
  ctx.arc(-2.4, -16.5, 0.9, 0, Math.PI * 2);
  ctx.arc(2.4, -16.5, 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}
