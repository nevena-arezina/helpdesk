import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { Sparkles } from "lucide-react";
import {
  createReplySchema,
  type CreateReplyInput,
  type PolishedReply,
  type Reply,
} from "core/schemas/replies.ts";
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

  const { control, handleSubmit, reset, getValues, setValue } = useForm<CreateReplyInput>({
    resolver: zodResolver(createReplySchema),
    defaultValues: { body: "" },
  });

  const sendMutation = useMutation({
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

  const polishMutation = useMutation({
    mutationFn: async (payload: CreateReplyInput) => {
      const { data } = await axios.post<PolishedReply>(
        `/api/tickets/${ticketId}/replies/polish`,
        payload,
      );
      return data;
    },
    onSuccess: ({ body }) => setValue("body", body, { shouldDirty: true }),
  });

  const hasDraft = useWatch({ control, name: "body" }).trim() !== "";

  const submit = handleSubmit((data) => {
    if (!sendMutation.isPending && !polishMutation.isPending) sendMutation.mutate(data);
  });

  return (
    <Card>
      <CardContent>
        <form onSubmit={submit} noValidate className="space-y-3">
          <ErrorAlert error={sendMutation.error} fallback="Failed to send reply" />
          <ErrorAlert error={polishMutation.error} fallback="Failed to polish reply" />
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
                  // The polished text replaces the draft, so don't let the agent type meanwhile.
                  readOnly={polishMutation.isPending}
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
            <Button
              type="button"
              variant="outline"
              disabled={!hasDraft || polishMutation.isPending || sendMutation.isPending}
              onClick={() => polishMutation.mutate({ body: getValues("body") })}
            >
              <Sparkles className="text-ai" />
              {polishMutation.isPending ? "Polishing..." : "Polish"}
            </Button>
            <Button type="submit" disabled={!hasDraft || sendMutation.isPending || polishMutation.isPending}>
              {sendMutation.isPending ? "Sending..." : "Send Reply"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
