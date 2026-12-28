import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { createReplySchema, type CreateReplyInput, type Reply } from "core/schemas/replies.ts";
import ErrorAlert from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";

const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);

interface ReplyFormProps {
  ticketId: number;
  /** Who the reply goes to: the ticket's sender. */
  senderName: string;
}

export default function ReplyForm({ ticketId, senderName }: ReplyFormProps) {
  const queryClient = useQueryClient();

  const { control, handleSubmit, reset } = useForm<CreateReplyInput>({
    resolver: zodResolver(createReplySchema),
    defaultValues: { body: "" },
  });

  const mutation = useMutation({
    mutationFn: async (payload: CreateReplyInput) => {
      const { data } = await axios.post<Reply>(`/api/tickets/${ticketId}/replies`, payload);
      return data;
    },
    onSuccess: (reply) => {
      // The response is the new reply: add it to the thread without a refetch.
      queryClient.setQueryData<Reply[]>(["replies", ticketId], (replies) => [
        ...(replies ?? []),
        reply,
      ]);
      reset();
    },
  });

  const submit = handleSubmit((data) => {
    if (!mutation.isPending) mutation.mutate(data);
  });

  return (
    <Card>
      <CardContent>
        <form onSubmit={submit} noValidate className="space-y-3">
          <ErrorAlert error={mutation.error} fallback="Failed to send reply" />
          <Controller
            name="body"
            control={control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="reply-body">Reply to {senderName}</FieldLabel>
                <Textarea
                  {...field}
                  id="reply-body"
                  aria-invalid={fieldState.invalid}
                  placeholder="Type your reply..."
                  className="max-h-96 min-h-24 resize-none"
                  onKeyDown={(event) => {
                    // Cmd/Ctrl+Enter sends, like most email clients.
                    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                      event.preventDefault();
                      submit();
                    }
                  }}
                />
                {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
              </Field>
            )}
          />
          <div className="flex items-center justify-end gap-3">
            <span className="hidden text-xs text-muted-foreground sm:inline">
              {isMac ? "⌘" : "Ctrl"} + Enter to send
            </span>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Sending..." : "Send Reply"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
