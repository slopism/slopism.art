"use client";

import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type TooltipProps = {
  content: ReactNode;
  children: ReactNode;
  className?: string;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  delayDuration?: number;
};

export function Tooltip({
  content,
  children,
  className,
  side = "top",
  align = "center",
  delayDuration = 120,
}: TooltipProps) {
  return (
    <TooltipPrimitive.Provider delayDuration={delayDuration}>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            side={side}
            align={align}
            sideOffset={8}
            className={cn(
              "z-[120] max-w-[16rem] rounded-md border border-app-border bg-app-elevated px-2.5 py-1.5",
              "font-body text-[0.6875rem] leading-snug text-app-ink shadow-[0_6px_20px_rgba(0,0,0,0.35)]",
              className,
            )}
          >
            {content}
            <TooltipPrimitive.Arrow className="fill-app-elevated" />
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}
