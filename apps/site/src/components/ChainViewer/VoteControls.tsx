"use client";

import { useState } from "react";
import { ArrowUp, SkipForward } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/primitives";

type VoteControlsProps = {
  chainId: string;
  onSkip: () => void;
  onVote?: (value: 1 | -1) => void;
  voted?: boolean;
};

export function VoteControls({ chainId: _chainId, onSkip, onVote, voted: externalVoted }: VoteControlsProps) {
  const [localVoted, setLocalVoted] = useState(false);
  const voted = externalVoted ?? localVoted;

  const handleVote = () => {
    setLocalVoted(true);
    onVote?.(1);
  };

  return (
    <div className="flex items-center gap-3 shrink-0">
      <Button
        variant="primary"
        size="sm"
        onClick={handleVote}
        disabled={voted}
        className={cn("gap-1.5", voted && "text-app-accent-dim border-[rgba(212,168,42,0.1)]")}
      >
        <ArrowUp className="h-3.5 w-3.5" />
        {voted ? "voted" : "upvote"}
      </Button>
      <Button variant="secondary" size="sm" className="gap-1.5" onClick={onSkip}>
        skip
        <SkipForward className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}
