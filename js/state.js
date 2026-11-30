/**
 * Shared mutable application state.
 * One object, imported by every view so they all read the same values.
 */
export const ST = {
  mode: "bridge",
  view: "whole",                  // whole | arm | susp
  P: { wDeck: 70, wLive: 20, steelT: 4000, wCw: 0, towerDirect: 6500 },
  showNums: false, showZero: true,
  selMember: null,                // {which:'A'|'S', k}
  stepIdx: 0, stepWhich: "S",
  beam: null, build: null, R: null
};
