"use client";

import { SkipForward } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/primitives";

type VoteControlsProps = {
  onSkip: () => void;
  disableSkip?: boolean;
};

export function VoteControls({
  onSkip,
  disableSkip = false,
}: VoteControlsProps) {
  return (
    <div className="flex shrink-0 items-center gap-4">
      <Button
        variant="secondary"
        size="sm"
        disabled={disableSkip}
        className={cn(
          "min-h-11 gap-2.5 px-5 py-2.5 text-[0.8125rem] tracking-[0.08em]",
          "md:min-h-10 md:gap-2 md:px-4 md:py-2 md:text-[0.75rem] md:tracking-[0.06em]",
        )}
        onClick={onSkip}
      >
        next chain
        <SkipForward className="h-4 w-4" />
      </Button>
    </div>
  );
}
