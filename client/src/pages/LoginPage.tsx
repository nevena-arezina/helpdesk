import { useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod/v4";
import { signIn, useSession } from "@/lib/auth-client";
import ErrorAlert from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import PageLoader from "@/components/PageLoader";
import BrandMark from "@/components/BrandMark";

const loginSchema = z.object({
  email: z.email("Please enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormData = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const { data: session, isPending } = useSession();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState("");

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  if (isPending) {
    return <PageLoader />;
  }

  if (session) {
    return <Navigate to="/" replace />;
  }

  const onSubmit = async (data: LoginFormData) => {
    setServerError("");

    const { error } = await signIn.email(data);

    if (error) {
      setServerError(error.message ?? "Login failed");
      return;
    }

    navigate("/", { replace: true });
  };

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* What the helpdesk does, for whoever lands here. Hidden on small screens. */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-canvas p-12 lg:flex">
        <div className="flex items-center gap-2.5 text-[0.9375rem] font-semibold tracking-tight">
          <BrandMark />
          Helpdesk
        </div>
        <div className="max-w-md space-y-5">
          <p className="font-display text-[2.75rem] leading-[1.05]">
            Support email, sorted before you open it.
          </p>
          <p className="max-w-sm text-base leading-relaxed text-muted-foreground">
            The AI reads each new ticket, answers the ones it can, and leaves the rest for your team.
          </p>
          <ul className="flex gap-5 pt-2 text-sm text-muted-foreground">
            <li className="flex items-center gap-2">
              <span aria-hidden className="size-2 rounded-xs bg-ai" />
              Handled by AI
            </li>
            <li className="flex items-center gap-2">
              <span aria-hidden className="size-2 rounded-xs bg-primary" />
              Handled by your team
            </li>
          </ul>
        </div>
      </section>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-8">
          <div className="space-y-2">
            <BrandMark className="size-9 lg:hidden" />
            <h1 className="font-display text-[1.75rem] leading-tight">Sign in</h1>
            <p className="text-sm text-muted-foreground">
              Use the email and password your admin set up for you.
            </p>
          </div>
          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <FieldGroup>
              {serverError && <ErrorAlert message={serverError} />}
              <Controller
                name="email"
                control={control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={field.name}>Email</FieldLabel>
                    <Input
                      {...field}
                      id={field.name}
                      type="email"
                      autoComplete="email"
                      placeholder="you@company.com"
                      aria-invalid={fieldState.invalid}
                    />
                    {fieldState.invalid && (
                      <FieldError errors={[fieldState.error]} />
                    )}
                  </Field>
                )}
              />
              <Controller
                name="password"
                control={control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={field.name}>Password</FieldLabel>
                    <Input
                      {...field}
                      id={field.name}
                      type="password"
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      aria-invalid={fieldState.invalid}
                    />
                    {fieldState.invalid && (
                      <FieldError errors={[fieldState.error]} />
                    )}
                  </Field>
                )}
              />
              <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
                {isSubmitting && <Spinner aria-hidden />}
                {isSubmitting ? "Signing in..." : "Sign in"}
              </Button>
            </FieldGroup>
          </form>
        </div>
      </div>
    </div>
  );
}
