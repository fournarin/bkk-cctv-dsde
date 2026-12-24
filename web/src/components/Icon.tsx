import {
  Building2, ChevronsLeftRight, Compass, Info, Minus, Pause, Play, Plus, Route, Search, SquareSplitHorizontal, TrainFront, X,
} from "lucide-react";

const ICONS = {
  search: Search, close: X, play: Play, pause: Pause, info: Info, plus: Plus, minus: Minus, city: Building2, rail: TrainFront,
  compare: SquareSplitHorizontal, route: Route, tour: Compass, drag: ChevronsLeftRight,
};
export type IconName = keyof typeof ICONS;

export function Icon({ name }: { name: IconName }) {
  const Shape = ICONS[name];
  return <Shape className={`icon i-${name}`} aria-hidden="true" />;
}
