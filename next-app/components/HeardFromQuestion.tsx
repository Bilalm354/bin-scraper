"use client";

import { useState } from "react";
import { saveHeardFrom } from "@/app/serverActions/heardFrom";
import { Button } from "@/components/ui/button";
import { HEARD_FROM_OPTIONS } from "@/lib/visits/heardFrom";

/** One-tap optional question, shown once someone has signed up. */
export function HeardFromQuestion({ token }: { token: string }) {
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">(
    "idle"
  );

  async function answer(key: string) {
    setState("saving");
    const res = await saveHeardFrom({ token, answer: key }).catch(() => ({
      ok: false,
    }));
    setState(res.ok ? "saved" : "failed");
  }

  return (
    <div className="space-y-2.5 border-t border-border/70 pt-4">
      <h2 className="text-sm font-semibold">
        How did you hear about us?{" "}
        <span className="font-normal text-muted-foreground">(optional)</span>
      </h2>
      {state !== "saved" && (
        <div className="flex flex-wrap justify-center gap-2">
          {Object.entries(HEARD_FROM_OPTIONS).map(([key, label]) => (
            <Button
              key={key}
              type="button"
              variant="secondary"
              disabled={state === "saving"}
              onClick={() => void answer(key)}
              className="h-11 rounded-full border border-border/80 px-4"
            >
              {label}
            </Button>
          ))}
        </div>
      )}
      <p role="status" className="text-xs text-muted-foreground">
        {state === "saved" && "Thanks for telling us."}
        {state === "failed" && "That didn't save. Tap an answer to try again."}
      </p>
    </div>
  );
}
