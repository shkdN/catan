export type BoardRoadSegmentProps = {
  length: number;
  accent: string;
  accentStroke: string;
  brickPatternId: string;
  wallGradientId: string;
  deckShadeGradientId: string;
  pillarBodyFill: string;
  pillarCapFill: string;
  isDark: boolean;
};

export type BoardRoadLayoutItem = {
  eid: number;
  renderLength: number;
  spawnR: boolean;
  fill: string;
  stroke: string;
  mx: number;
  my: number;
  ang: number;
};
