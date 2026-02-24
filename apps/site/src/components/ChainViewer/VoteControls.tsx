"use client";

import { useEffect, useState } from "react";
import { ArrowUp, SkipForward } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/primitives";

const VOTE_CTA_INTERACTED_STORAGE_KEY = "slopism:le-vin-nouveau:vote-controls-interacted";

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
  const [hasInteractedWithControls, setHasInteractedWithControls] = useState(false);
  const voted = externalVoted ?? localVoted;

  useEffect(() => {
    setLocalVoted(false);
  }, [chainId]);

  useEffect(() => {
    const saved = window.localStorage.getItem(VOTE_CTA_INTERACTED_STORAGE_KEY);
    setHasInteractedWithControls(saved === "1");
  }, []);

  const markControlsInteracted = () => {
    if (hasInteractedWithControls) return;
    setHasInteractedWithControls(true);
    window.localStorage.setItem(VOTE_CTA_INTERACTED_STORAGE_KEY, "1");
  };

  const handleVote = () => {
    if (voted || votePending || disableVote) return;
    markControlsInteracted();
    setLocalVoted(true);
    onVote?.(1);
  };

  const handleSkip = () => {
    markControlsInteracted();
    onSkip();
  };

  const showUpvoteAttention = !hasInteractedWithControls && !voted && !votePending && !disableVote;

  return (
    <div className="flex shrink-0 items-center gap-4">
      <Button
        variant="primary"
        size="sm"
        onClick={handleVote}
        disabled={voted || votePending || disableVote}
        className={cn(
          "min-h-11 gap-2.5 px-5 py-2.5 text-[0.8125rem] tracking-[0.08em]",
          "md:min-h-10 md:gap-2 md:px-4 md:py-2 md:text-[0.75rem] md:tracking-[0.06em]",
          showUpvoteAttention && "vote-cta-attention",
          voted && "text-app-accent-dim border-[rgba(212,168,42,0.1)]",
        )}
      >
        <ArrowUp className="h-4 w-4" />
        {voted ? "voted" : "upvote"}
      </Button>
      <Button
        variant="secondary"
        size="sm"
        disabled={votePending || disableSkip}
        className={cn(
          "min-h-11 gap-2.5 px-5 py-2.5 text-[0.8125rem] tracking-[0.08em]",
          "md:min-h-10 md:gap-2 md:px-4 md:py-2 md:text-[0.75rem] md:tracking-[0.06em]",
        )}
        onClick={handleSkip}
      >
        skip
        <SkipForward className="h-4 w-4" />
      </Button>
    </div>
  );
}
