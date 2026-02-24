"use client";

import { useEffect, useState } from "react";
import { ArrowUp, SkipForward } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/primitives";

type VoteControlsProps = {
  chainId: string;
  onSkip: () => void;
  onVote?: (value: 1 | -1) => void;
  voted?: boolean;
  votePending?: boolean;
  disableVote?: boolean;
  disableSkip?: boolean;
};

export function VoteControls({
  chainId,
  onSkip,
  onVote,
  voted: externalVoted,
  votePending = false,
  disableVote = false,
  disableSkip = false,
}: VoteControlsProps) {
  const [localVoted, setLocalVoted] = useState(false);
  const voted = externalVoted ?? localVoted;

  useEffect(() => {
    setLocalVoted(false);
  }, [chainId]);

  const handleVote = () => {
    if (voted || votePending || disableVote) return;
    setLocalVoted(true);
    onVote?.(1);
  };

  return (
    <div className="flex items-center gap-3 shrink-0">
      <Button
        variant="primary"
        size="sm"
        onClick={handleVote}
        disabled={voted || votePending || disableVote}
        className={cn(
          "min-h-10 gap-2 px-4 py-2 text-xs tracking-[0.08em]",
          "md:min-h-0 md:gap-1.5 md:px-3 md:py-1.5 md:text-[0.6875rem] md:tracking-[0.06em]",
          voted && "text-app-accent-dim border-[rgba(212,168,42,0.1)]",
        )}
      >
        <ArrowUp className="h-4 w-4 md:h-3.5 md:w-3.5" />
        {voted ? "voted" : "upvote"}
      </Button>
      <Button
        variant="secondary"
        size="sm"
        disabled={votePending || disableSkip}
        className={cn(
          "min-h-10 gap-2 px-4 py-2 text-xs tracking-[0.08em]",
          "md:min-h-0 md:gap-1.5 md:px-3 md:py-1.5 md:text-[0.6875rem] md:tracking-[0.06em]",
        )}
        onClick={onSkip}
      >
        skip
        <SkipForward className="h-4 w-4 md:h-3.5 md:w-3.5" />
      </Button>
    </div>
  );
}
