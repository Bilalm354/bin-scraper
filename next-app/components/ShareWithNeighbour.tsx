"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { buildShare } from "@/lib/share/shareLink";

/** Opens the phone's share sheet, or copies the message where there is none. */
export function ShareWithNeighbour({
  councilSlug,
}: {
  councilSlug?: string | null;
}) {
  const [message, setMessage] = useState<string | null>(null);

  async function handleShare() {
    setMessage(null);
    const { url, text } = buildShare(councilSlug);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Bin Day", text, url });
        return;
      } catch (error) {
        // Closing the share sheet is not a failure.
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setMessage("Copied. Paste it into a message to your neighbour.");
    } catch {
      setMessage(`Share this link: ${url}`);
    }
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="secondary"
        onClick={() => void handleShare()}
        className="h-11 w-full rounded-xl border border-border/80 font-semibold"
      >
        Tell a neighbour
      </Button>
      <p
        role="status"
        className="break-words text-center text-xs text-muted-foreground"
      >
        {message}
      </p>
    </div>
  );
}
