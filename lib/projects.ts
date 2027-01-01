import 'server-only';
import { db } from './supabase';

export const STATUSES = ['pitching', 'active', 'on_hold', 'done', 'cancelled'] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS_LABEL: Record<Status, string> = { pitching: 'Pitching', active: 'Active', on_hold: 'On hold', done: 'Done', cancelled: 'Cancelled' };

export type Project = {
  id: number; name: string; client: string; kind: 'project' | 'ongoing'; status: Status;
  budget: number; billed: number; start_date: string | null; due_date: string | null; notes: string;
};

export async function loadProjects(): Promise<{ projects: Project[]; missing: boolean }> {
  const { data, error } = await db().from('cfo_projects').select('*').order('due_date', { ascending: true, nullsFirst: false }).order('name');
  if (error) return { projects: [], missing: true };
  return {
    missing: false,
    projects: (data || []).map((p: any) => ({ ...p, budget: Number(p.budget), billed: Number(p.billed) }))
  };
}

/** Totals for the open work (pitching, active, on hold). */
export function summarize(list: Project[], today: string) {
  const open = list.filter((p) => p.status === 'active' || p.status === 'on_hold');
  const budget = open.reduce((a, p) => a + p.budget, 0);
  const billed = open.reduce((a, p) => a + p.billed, 0);
  const pitching = list.filter((p) => p.status === 'pitching');
  const overdue = open.filter((p) => p.due_date && p.due_date < today && p.status === 'active');
  return {
    activeCount: list.filter((p) => p.status === 'active').length,
    budget, billed, leftToBill: Math.max(0, budget - billed),
    pitchingCount: pitching.length, pitchingValue: pitching.reduce((a, p) => a + p.budget, 0),
    overdueCount: overdue.length
  };
}
