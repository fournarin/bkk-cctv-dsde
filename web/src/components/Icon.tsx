import {
  ArrowLeft, Building2, Check, ChevronsLeftRight, Compass, Download, Info, Link, Minus, Pause, Play, Plus, Printer, Route, Scan, Search,
  SquareSplitHorizontal, TrainFront, TriangleAlert, X,
} from "lucide-react";

const ICONS = {
  search: Search, close: X, play: Play, pause: Pause, info: Info, plus: Plus, minus: Minus, city: Building2, rail: TrainFront,
  compare: SquareSplitHorizontal, route: Route, tour: Compass, drag: ChevronsLeftRight, back: ArrowLeft, link: Link, check: Check,
  download: Download, area: Scan, print: Printer, alert: TriangleAlert,
};
export type IconName = keyof typeof ICONS;

export function Icon({ name }: { name: IconName }) {
  const Shape = ICONS[name];
  return <Shape className={`icon i-${name}`} aria-hidden="true" />;
}
