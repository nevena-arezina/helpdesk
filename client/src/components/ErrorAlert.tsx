import axios from "axios";
import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

type ErrorAlertProps =
  | { message: string; error?: never; fallback?: never }
  | { message?: never; error: unknown; fallback: string };

/**
 * Shows a static `message`, or the server's message for an Axios `error`
 * (falling back to `fallback`). Renders nothing when `error` is empty.
 */
export default function ErrorAlert({ message, error, fallback }: ErrorAlertProps) {
  if (message === undefined && !error) return null;

  const text =
    message ??
    ((axios.isAxiosError(error) && error.response?.data?.error) || fallback);

  return (
    <Alert variant="destructive">
      <AlertCircle />
      <AlertDescription>{text}</AlertDescription>
    </Alert>
  );
}
