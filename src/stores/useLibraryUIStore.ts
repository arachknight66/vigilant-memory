import { create } from 'zustand';
import type { ReadingStatus } from '../types/domain';

export type ShelfFilter = 'all' | ReadingStatus;

/** Ephemeral library UI state shared by the sidebar and the library page. */
export const useLibraryUIStore = create<{
  statusFilter: ShelfFilter;
  setStatusFilter: (filter: ShelfFilter) => void;
}>((set) => ({
  statusFilter: 'all',
  setStatusFilter: (statusFilter) => set({ statusFilter }),
}));
