import { useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export interface DeletableUser {
  id: string;
  name: string;
}

interface DeleteUserDialogProps {
  user: DeletableUser | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function DeleteUserDialog({
  user,
  open,
  onOpenChange,
}: DeleteUserDialogProps) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (id: string) => axios.delete(`/api/users/${id}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      onOpenChange(false);
    },
  });

  const serverError = mutation.error
    ? (axios.isAxiosError(mutation.error) &&
        mutation.error.response?.data?.error) ||
      "Failed to delete user"
    : null;

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        // Don't let the dialog close while the request is in flight.
        if (mutation.isPending) return;
        onOpenChange(next);
      }}
      onOpenChangeComplete={(isOpen) => {
        // Clear any error once closed, so it doesn't show for the next user.
        if (!isOpen) mutation.reset();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete User</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to delete {user?.name}? They will be removed
            from the user list, will no longer be able to sign in, and their
            tickets will be unassigned.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {serverError && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={mutation.isPending}
            onClick={() => user && mutation.mutate(user.id)}
          >
            {mutation.isPending ? "Deleting..." : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
