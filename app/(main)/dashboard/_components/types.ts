export type DashJob = { title: string; category: string; hours: number; labor: number; earned: number };
export type DashRo = {
  id: string;
  ro: string;
  date: string; // YYYY-MM-DD
  vehicle: string;
  make: string;
  model: string;
  year: number | null;
  customer: string;
  hours: number;
  earned: number;
  jobs: DashJob[];
};
export type Filter = { p: 'day' | 'week' | 'month' | 'year'; k: string } | null;
