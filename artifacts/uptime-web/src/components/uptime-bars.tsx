import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function UptimeBars({ data }: { data: { status: "up" | "down" | "none", timestamp: string }[] }) {
  // Ensure we have exactly 90 bars, fill with "none" if not enough
  const bars = [...data];
  while (bars.length < 90) {
    bars.unshift({ status: "none", timestamp: "" });
  }
  const displayBars = bars.slice(-90);

  return (
    <div className="flex items-end h-8 gap-[2px] w-full max-w-full overflow-hidden">
      {displayBars.map((bar, i) => {
        let colorClass = "bg-muted";
        if (bar.status === "up") colorClass = "bg-primary";
        if (bar.status === "down") colorClass = "bg-destructive";

        return (
          <Tooltip key={i} delayDuration={0}>
            <TooltipTrigger asChild>
              <div 
                className={`flex-1 h-full min-w-[2px] rounded-sm transition-opacity hover:opacity-80 ${colorClass}`} 
              />
            </TooltipTrigger>
            {bar.timestamp && (
              <TooltipContent>
                <p>{new Date(bar.timestamp).toLocaleString()}</p>
                <p className="capitalize">{bar.status}</p>
              </TooltipContent>
            )}
          </Tooltip>
        );
      })}
    </div>
  );
}
