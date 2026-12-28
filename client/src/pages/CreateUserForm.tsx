import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { AlertCircle } from "lucide-react";
import { createUserSchema, type CreateUserInput } from "core/schemas/users";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";

interface CreateUserFormProps {
  onSuccess: () => void;
}

const fields = [
  { name: "name", label: "Name", type: "text", placeholder: "Full name", autoComplete: "off" },
  { name: "email", label: "Email", type: "email", placeholder: "user@example.com", autoComplete: "off" },
  { name: "password", label: "Password", type: "password", placeholder: "Minimum 8 characters", autoComplete: "new-password" },
] as const;

export default function CreateUserForm({ onSuccess }: CreateUserFormProps) {
  const queryClient = useQueryClient();

  const { control, handleSubmit } = useForm<CreateUserInput>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { name: "", email: "", password: "" },
  });

  const createUser = useMutation({
    mutationFn: async (payload: CreateUserInput) => {
      const { data } = await axios.post("/api/users", payload);
      return data.user;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      onSuccess();
    },
  });

  const serverError = createUser.error
    ? (axios.isAxiosError(createUser.error) &&
        createUser.error.response?.data?.error) ||
      "Failed to create user"
    : null;

  return (
    <form
      onSubmit={handleSubmit((data) => createUser.mutate(data))}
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
          <Button type="submit" disabled={createUser.isPending}>
            {createUser.isPending ? "Creating..." : "Create User"}
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}
