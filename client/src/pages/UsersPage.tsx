import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import DeleteUserDialog, { type DeletableUser } from "./DeleteUserDialog";
import UserForm, { type EditableUser } from "./UserForm";
import UsersTable from "./UsersTable";

// null = create a new user. Kept after the dialog closes so the title and
// form don't switch while the close animation plays.
type Editing = EditableUser | null;

export default function UsersPage() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState<DeletableUser | null>(null);

  const openDialog = (user: Editing) => {
    setEditing(user);
    setOpen(true);
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
          <p className="text-sm text-muted-foreground">
            Manage who can sign in to the helpdesk.
          </p>
        </div>
        <Button onClick={() => openDialog(null)}>
          <Plus />
          New User
        </Button>
      </div>
      <UsersTable
        onCreate={() => openDialog(null)}
        onEdit={({ id, name, email }) => openDialog({ id, name, email })}
        onDelete={({ id, name }) => {
          setDeleting({ id, name });
          setDeleteOpen(true);
        }}
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit User" : "Create User"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Update this user's details. Leave the password blank to keep the current one."
                : "New users join as agents and can sign in right away."}
            </DialogDescription>
          </DialogHeader>
          <UserForm
            key={editing?.id ?? "create"}
            user={editing ?? undefined}
            onSuccess={() => setOpen(false)}
          />
        </DialogContent>
      </Dialog>
      <DeleteUserDialog
        user={deleting}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
      />
    </div>
  );
}
