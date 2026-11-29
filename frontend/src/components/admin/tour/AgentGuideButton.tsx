"use client";

import { CirclePlay } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FLAT_STEPS } from "./tour-steps";
import { useTourStore } from "./useTourStore";

const agentStepIndex = FLAT_STEPS.findIndex(step => step.id === "agent-key");

export function AgentGuideButton() {
  const preload = useTourStore(state => state.preload);
  const startAt = useTourStore(state => state.startAt);

  return <Button type="button" size="sm" data-tour-launcher
    className="border border-transparent bg-black text-white hover:bg-neutral-800 dark:border-[color:var(--agent-button-border)] dark:bg-[var(--agent-button-hover)] dark:hover:bg-[var(--agent-motif)]"
    onPointerEnter={preload} onFocus={preload}
    onClick={() => startAt(agentStepIndex)}>
    <CirclePlay className="size-3.5" /> 查看实时引导
  </Button>;
}
