export const zones = [
  "Asia/Tehran",
  "Asia/Kabul",
  "Asia/Dubai",
  "Asia/Riyadh",
  "UTC",
];
export const lengths = [15, 30, 45, 60, 90, 120];
export type Plan = {
  title: string;
  days: string[];
  zone: string;
  start: number;
  end: number;
  step: number;
};
export type View = Plan & {
  id: string;
  mine: number[] | null;
  counts: number[];
  answered: number;
  members: number;
  best: number[];
  link?: string;
};
export type Home = {
  first: boolean;
  name: string;
  events: { id: string; title: string; answered: boolean; owner: boolean }[];
};
export const size = (p: Plan) => (p.days.length * (p.end - p.start)) / p.step;
