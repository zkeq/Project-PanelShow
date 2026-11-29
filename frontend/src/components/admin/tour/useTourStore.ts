"use client";

import { create } from "zustand";

interface TourStore {
  active: boolean;
  preloaded: boolean;
  stepIndex: number;
  preload: () => void;
  start: () => void;
  startAt: (stepIndex: number) => void;
  goTo: (index: number) => void;
  close: () => void;
}

export const useTourStore = create<TourStore>((set, get) => ({
  active: false,
  preloaded: false,
  stepIndex: 0,
  preload: () => {
    if (window.self === window.top) set({ preloaded: true });
  },
  start: () => get().startAt(0),
  startAt: (stepIndex) => {
    if (window.self === window.top && stepIndex >= 0) set({ active: true, preloaded: true, stepIndex });
  },
  goTo: (stepIndex) => set({ stepIndex }),
  close: () => set({ active: false }),
}));
