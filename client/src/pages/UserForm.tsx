import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { AlertCircle } from "lucide-react";
import {
  createUserSchema,
  updateUserSchema,
  type CreateUserInput,
  type UpdateUserInput,
} from "core/schemas/users";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export interface EditableUser {
  id: string;
  name: string;
  email: string;
}

interface UserFormProps {
  /** The user to edit. Leave out to create a new user. */
  user?: EditableUser;
  onSuccess: () => void;
}

type UserFormInput = CreateUserInput | UpdateUserInput;

export default function UserForm({ user, onSuccess }: UserFormProps) {
  const isEdit = !!user;
  const queryClient = useQueryClient();

  const { control, handleSubmit } = useForm<UserFormInput>({
    resolver: zodResolver(isEdit ? updateUserSchema : createUserSchema),
    defaultValues: {
      name: user?.name ?? "",
      email: user?.email ?? "",
      password: "",
    },
  });

  const mutation = useMutation({
    mutationFn: async (payload: UserFormInput) => {
      const { data } = isEdit
        ? await axios.put(`/api/users/${user.id}`, payload)
        : await axios.post("/api/users", payload);
      return data.user;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      onSuccess();
    },
  });

  const serverError = mutation.error
    ? (axios.isAxiosError(mutation.error) &&
        mutation.error.response?.data?.error) ||
      `Failed to ${isEdit ? "update" : "create"} user`
    : null;

  const fields = [
    { name: "name", label: "Name", type: "text", placeholder: "Full name", autoComplete: "off" },
    { name: "email", label: "Email", type: "email", placeholder: "user@example.com", autoComplete: "off" },
    {
      name: "password",
      label: "Password",
      type: "password",
      placeholder: isEdit ? "Leave blank to keep current" : "Minimum 8 characters",
      autoComplete: "new-password",
    },
  ] as const;

  const submitLabel = isEdit
    ? mutation.isPending ? "Saving..." : "Save Changes"
    : mutation.isPending ? "Creating..." : "Create User";

  return (
    <form
      onSubmit={handleSubmit((data) => mutation.mutate(data))}
      autoComplete="off"
      noValidate
    >
      <FieldGroup>
        {serverError && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        )}
        {fields.map(({ name, label, ...inputProps }) => (
          <Controller
            key={name}
            name={name}
            control={control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
                <Input
                  {...field}
                  {...inputProps}
                  id={field.name}
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
        ))}
        <div className="flex justify-end">
          <Button type="submit" disabled={mutation.isPending}>
            {submitLabel}
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}
