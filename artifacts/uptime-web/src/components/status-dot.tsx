export function StatusDot({ status, className = "" }: { status: "up" | "down" | "paused" | "pending"; className?: string }) {
  let color = "bg-yellow-500"; // pending
  if (status === "up") color = "bg-primary";
  if (status === "down") color = "bg-destructive";
  if (status === "paused") color = "bg-muted-foreground";

  return (
    <span className={`relative flex h-3 w-3 ${className}`}>
      {status === "up" && (
        <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${color}`}></span>
      )}
      <span className={`relative inline-flex rounded-full h-3 w-3 ${color}`}></span>
    </span>
  );
}
