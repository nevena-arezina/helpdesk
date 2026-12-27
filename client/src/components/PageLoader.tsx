import { Spinner } from "@/components/ui/spinner";

export default function PageLoader() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 h-screen">
      <Spinner className="size-8 text-primary" />
      <span className="text-sm text-muted-foreground">Loading...</span>
    </div>
  );
}
