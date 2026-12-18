import type { Node } from "ts-morph";

/** A step into a function's parameter, or out of its result, at one call. */
export interface CallStep {
  site: Node;
  direction: "into" | "out of";
}

export interface Flow {
  from: Node;
  to: Node;
  call?: CallStep;
}
