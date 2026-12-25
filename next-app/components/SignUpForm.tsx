"use client";

import Link from "next/link";
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FaCheckCircle } from "react-icons/fa";
import {
  postcodeLookupAction,
  type PostcodeLookupResponse,
} from "@/app/serverActions/postcodeLookup";
import {
  requestSignupOtp,
  verifySignupOtpAndCreateUser,
} from "@/app/serverActions/smsOtp";
import { WheelieBinIcon } from "@/components/WheelieBinIcon";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { councilCountLine } from "@/lib/stats/publicStats";
import {
  otpSignUpSchema,
  type OtpSignUpInput,
} from "@/lib/validation/signUpSchema";

function StepIndicator({ step }: { step: "details" | "otp" }) {
  return (
    <div className="mb-4 grid grid-cols-2 gap-2" aria-label="Sign-up progress">
      <div
        className={`flex items-center gap-1.5 border-b-2 pb-2 text-xs ${
          step === "details"
            ? "border-blue-500 font-semibold text-foreground"
            : "border-border/60 font-medium text-muted-foreground"
        }`}
      >
        <span
          className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-semibold ${
            step === "details"
              ? "bg-blue-500/20 text-blue-400"
              : "bg-secondary text-muted-foreground"
          }`}
        >
          1
        </span>
        Your details
      </div>
      <div
        className={`flex items-center gap-1.5 border-b-2 pb-2 text-xs ${
          step === "otp"
            ? "border-blue-500 font-semibold text-foreground"
            : "border-border/60 font-medium text-muted-foreground"
        }`}
      >
        <span
          className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-semibold ${
            step === "otp"
              ? "bg-blue-500/20 text-blue-400"
              : "bg-secondary text-muted-foreground"
          }`}
        >
          2
        </span>
        SMS code
      </div>
    </div>
  );
}

export function SignUpForm({ councilCount = 0 }: { councilCount?: number }) {
  const councilLine = councilCountLine(councilCount);
  const [step, setStep] = useState<"details" | "otp" | "done">("details");
  const [serverError, setServerError] = useState<string | null>(null);
  const [lookup, setLookup] = useState<PostcodeLookupResponse | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [selectedAddressUprn, setSelectedAddressUprn] = useState("");

  const [otpCode, setOtpCode] = useState("");
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [otpLoading, setOtpLoading] = useState(false);

  // Optional initial recurrence setup when council is recurrence-based (e.g. Boston)
  const [recurrenceBinType, setRecurrenceBinType] = useState("Green Refuse Bin");
  const [recurrenceNextDate, setRecurrenceNextDate] = useState("");
  const [recurrenceIntervalDays, setRecurrenceIntervalDays] = useState(14);

  const [completion, setCompletion] = useState<{
    managePath: string;
    status: "active" | "pending_setup";
    councilName: string | null;
  } | null>(null);

  const form = useForm<OtpSignUpInput>({
    resolver: zodResolver(otpSignUpSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      houseNumber: "",
      street: "",
      postcode: "",
      uprn: "",
      consentAccepted: false,
    },
  });

  const watchedUprn = form.watch("uprn");

  async function handlePostcodeCheck(rawPostcode: string) {
    setSelectedAddressUprn("");
    form.setValue("uprn", "");

    if (!rawPostcode.trim()) {
      setLookup(null);
      return;
    }
    setLookupLoading(true);
    try {
      const res = await postcodeLookupAction(rawPostcode);
      if (res.ok) {
        setLookup(res);
        form.setValue("postcode", res.normalizedPostcode, {
          shouldValidate: true,
        });
      } else {
        setLookup(null);
      }
    } finally {
      setLookupLoading(false);
    }
  }

  async function onRequestOtp(values: OtpSignUpInput) {
    setServerError(null);
    setDevPreviewCode(null);

    if (!lookup) {
      await handlePostcodeCheck(values.postcode);
    }

    const res = await requestSignupOtp({ phone: values.phone });
    if (!res.ok) {
      setServerError(res.error);
      return;
    }

    if (res.devPreviewCode) {
      setDevPreviewCode(res.devPreviewCode);
    }
    setStep("otp");
  }

  async function onVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setServerError(null);
    setOtpLoading(true);

    try {
      const values = form.getValues();
      const res = await verifySignupOtpAndCreateUser({
        ...values,
        otpCode,
        recurrenceBinType:
          lookup?.supportLevel === "recurrence" && recurrenceNextDate
            ? recurrenceBinType
            : undefined,
        recurrenceNextDate:
          lookup?.supportLevel === "recurrence" && recurrenceNextDate
            ? recurrenceNextDate
            : undefined,
        recurrenceIntervalDays:
          lookup?.supportLevel === "recurrence" && recurrenceNextDate
            ? recurrenceIntervalDays
            : undefined,
      });

      if (!res.ok) {
        setServerError(res.error);
        return;
      }

      setCompletion({
        managePath: res.managePath,
        status: res.status,
        councilName: res.councilName,
      });
      setStep("done");
    } catch {
      setServerError("Unable to verify your code right now. Please try again.");
    } finally {
      setOtpLoading(false);
    }
  }

  if (step === "done" && completion) {
    return (
      <Card>
        <CardHeader className="items-center px-5 pt-7 pb-4 text-center sm:px-7">
          <FaCheckCircle className="mb-3 text-5xl text-emerald-400" />
          <CardTitle className="text-2xl font-bold tracking-tight">
            {completion.status === "active"
              ? "You're All Set!"
              : "Phone Verified & Added to Setup"}
          </CardTitle>
          <CardDescription className="pt-1 text-sm sm:text-base">
            {completion.status === "active"
              ? `Reminders are active${
                  completion.councilName ? ` for ${completion.councilName}` : ""
                }. You'll get a text the evening before each collection.`
              : `Your mobile number is verified${
                  completion.councilName ? ` (${completion.councilName})` : ""
                }. Once your schedule is confirmed, your weekly texts will start automatically.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 px-5 pb-7 text-center sm:px-7">
          <Link
            href={completion.managePath}
            className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-md shadow-blue-600/25 transition-colors hover:bg-primary/90"
          >
            Open Your Personal Reminder Portal
          </Link>
          <p className="text-xs text-muted-foreground">
            Bookmark this link anytime to report inaccurate dates, pause texts,
            or delete your data.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (step === "otp") {
    return (
      <Card>
        <CardHeader className="px-5 pt-6 pb-4 sm:px-7">
          <CardTitle className="text-center text-2xl font-bold tracking-tight">
            Verify Your Mobile
          </CardTitle>
          <CardDescription className="text-center text-sm">
            Enter the 6-digit SMS code sent to{" "}
            <span className="font-mono font-medium text-foreground">
              {form.getValues("phone")}
            </span>
            .
          </CardDescription>
        </CardHeader>
        <CardContent className="px-5 pb-6 sm:px-7">
          <StepIndicator step="otp" />

          <form onSubmit={onVerifyOtp} className="space-y-4">
            {devPreviewCode ? (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
                Dry-run dev mode active: preview code{" "}
                <strong className="font-mono">{devPreviewCode}</strong>
              </div>
            ) : null}

            {serverError ? (
              <div
                role="alert"
                className="rounded-xl border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              >
                {serverError}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="otp-code" className="text-xs font-medium">
                6-Digit Code
              </Label>
              <Input
                id="otp-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                className="h-11 text-center font-mono text-base tracking-[0.25em]"
              />
            </div>

            <Button
              type="submit"
              className="h-11 w-full rounded-xl font-semibold shadow-md shadow-blue-600/25"
              disabled={otpLoading}
            >
              {otpLoading ? "Verifying..." : "Verify & Complete Sign-Up"}
            </Button>

            <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
              <button
                type="button"
                className="underline underline-offset-4 hover:text-foreground"
                onClick={() => {
                  setServerError(null);
                  setStep("details");
                }}
              >
                Edit details
              </button>
              <button
                type="button"
                className="underline underline-offset-4 hover:text-foreground"
                onClick={() => onRequestOtp(form.getValues())}
              >
                Resend code
              </button>
            </div>
          </form>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="px-5 pt-6 pb-4 sm:px-7">
        <div className="mb-1.5 flex items-center justify-center gap-2.5">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-400/25 bg-blue-500/15 text-blue-400">
            <WheelieBinIcon className="h-[19px] w-[19px]" />
          </span>
          <h1 className="text-[25px] font-bold leading-tight tracking-tight text-foreground">
            Bin Day
          </h1>
        </div>
        <p className="text-balance text-center text-base font-semibold leading-snug text-foreground">
          A text the night before, no app needed.
        </p>
        <CardDescription className="text-center text-[13px] text-muted-foreground">
          Free for UK homes.{councilLine ? ` ${councilLine}` : ""}
        </CardDescription>
      </CardHeader>

      <CardContent className="px-5 pb-4 sm:px-7">
        <div className="mb-4 rounded-xl border border-border/70 bg-muted/60 px-3.5 py-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-semibold text-blue-400">
              Bin Day SMS
            </span>
            <span className="text-[11px] tabular-nums text-muted-foreground">
              Yesterday, 18:00
            </span>
          </div>
          <p className="text-[12.5px] leading-relaxed text-foreground/90">
            Bin Day: Tomorrow (Tue 17 Dec) - Green Refuse Bin &amp; Food Waste
            Caddy. Wrong or stop?{" "}
            <span className="font-mono text-[11.5px] text-blue-400">
              binday.org/r/demo9k
            </span>
          </p>
          <div className="mt-2.5 flex items-center gap-3 border-t border-border/50 pt-2 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                aria-hidden="true"
              />
              Green Refuse
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-1.5 w-1.5 rounded-full bg-amber-500"
                aria-hidden="true"
              />
              Food Caddy
            </span>
          </div>
        </div>

        <StepIndicator step="details" />

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onRequestOtp)} className="space-y-3.5">
            {serverError ? (
              <div
                role="alert"
                className="rounded-xl border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              >
                {serverError}
              </div>
            ) : null}

            <FormField
              control={form.control}
              name="postcode"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="text-xs font-medium text-foreground/90">
                    Postcode
                  </FormLabel>
                  <div className="flex gap-2">
                    <FormControl>
                      <Input
                        type="text"
                        autoComplete="postal-code"
                        placeholder="SW1A 1AA"
                        className={lookup ? "border-blue-500/45" : undefined}
                        {...field}
                        onBlur={(e) => {
                          field.onBlur();
                          const compact = e.target.value
                            .trim()
                            .toUpperCase()
                            .replace(/\s+/g, "");
                          const prevCompact = lookup?.normalizedPostcode
                            ?.replace(/\s+/g, "")
                            .toUpperCase();
                          if (prevCompact && compact === prevCompact) {
                            return;
                          }
                          void handlePostcodeCheck(e.target.value);
                        }}
                      />
                    </FormControl>
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-10 rounded-lg border border-border/80 px-4 font-semibold"
                      onClick={() => void handlePostcodeCheck(field.value)}
                      disabled={lookupLoading}
                    >
                      {lookupLoading ? "..." : "Check"}
                    </Button>
                  </div>
                  {lookup ? (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold ${
                          lookup.supportLevel === "auto"
                            ? "bg-blue-500/15 text-blue-300"
                            : lookup.supportLevel === "recurrence"
                              ? "bg-blue-500/15 text-blue-300"
                              : "bg-amber-500/15 text-amber-300"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            lookup.supportLevel === "auto"
                              ? "bg-emerald-400"
                              : lookup.supportLevel === "recurrence"
                                ? "bg-sky-400"
                                : "bg-amber-400"
                          }`}
                          aria-hidden="true"
                        />
                        {lookup.supportLevel === "auto"
                          ? "Instant Setup"
                          : lookup.supportLevel === "recurrence"
                            ? "Schedule Cycle Setup"
                            : "Waitlist"}
                      </span>
                      <span className="text-muted-foreground">
                        {lookup.councilName || "UK Council"}
                      </span>
                    </div>
                  ) : null}
                  {lookup?.addresses && lookup.addresses.length > 0 ? (
                    <div className="mt-2 space-y-1">
                      <Label
                        htmlFor="address-picker"
                        className="text-xs text-muted-foreground"
                      >
                        Select your address (auto-fills house, street &amp; UPRN)
                      </Label>
                      <select
                        id="address-picker"
                        value={selectedAddressUprn}
                        onChange={(e) => {
                          const value = e.target.value;
                          setSelectedAddressUprn(value);
                          if (!value) {
                            form.setValue("uprn", "", { shouldValidate: true });
                            return;
                          }
                          const selected = lookup.addresses.find(
                            (a) => a.uprn === value
                          );
                          if (!selected) return;
                          if (selected.houseNumber) {
                            form.setValue("houseNumber", selected.houseNumber, {
                              shouldValidate: true,
                            });
                          }
                          if (selected.street) {
                            form.setValue("street", selected.street, {
                              shouldValidate: true,
                            });
                          }
                          form.setValue("uprn", selected.uprn, {
                            shouldValidate: true,
                          });
                        }}
                        className="h-10 w-full rounded-lg border border-input bg-background/80 px-3 text-xs dark:bg-[#070D19] sm:text-sm"
                      >
                        <option value="">Choose your address...</option>
                        {lookup.addresses.map((addr) => (
                          <option key={addr.uprn} value={addr.uprn}>
                            {addr.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <FormField
                control={form.control}
                name="houseNumber"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs font-medium text-foreground/90">
                      House no. / name
                    </FormLabel>
                    <FormControl>
                      <Input
                        type="text"
                        autoComplete="address-line1"
                        placeholder="12 or Flat 3"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="street"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs font-medium text-foreground/90">
                      Street{" "}
                      <span className="font-normal text-muted-foreground">
                        (opt.)
                      </span>
                    </FormLabel>
                    <FormControl>
                      <Input
                        type="text"
                        autoComplete="address-line2"
                        placeholder="High Street"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {lookup?.requiresUprn ? (
              <FormField
                control={form.control}
                name="uprn"
                render={({ field }) => (
                  <FormItem className="space-y-1.5 rounded-xl border border-border/70 bg-muted/60 p-3.5">
                    <FormLabel className="text-xs font-medium text-foreground/90">
                      UPRN (Recommended for {lookup.councilName})
                    </FormLabel>
                    <FormControl>
                      <Input
                        type="text"
                        inputMode="numeric"
                        placeholder="e.g. 10033002851 (optional - findmyaddress.co.uk)"
                        {...field}
                      />
                    </FormControl>
                    {watchedUprn &&
                    selectedAddressUprn &&
                    watchedUprn === selectedAddressUprn ? (
                      <p className="text-xs text-blue-300">
                        Matched automatically from council records
                      </p>
                    ) : lookup.addresses.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No automatic address list for {lookup.councilName} yet -
                        look up your UPRN for free on{" "}
                        <a
                          href="https://www.findmyaddress.co.uk/search"
                          target="_blank"
                          rel="noreferrer"
                          className="text-foreground underline underline-offset-4"
                        >
                          findmyaddress.co.uk
                        </a>{" "}
                        to activate instantly, or leave blank and we&apos;ll set it up
                        for you.
                      </p>
                    ) : null}
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : null}

            {lookup?.supportLevel === "recurrence" ? (
              <div className="space-y-3 rounded-xl border border-border/70 bg-muted/60 p-3.5">
                <p className="text-sm font-medium">
                  Optional: Set Your Next Collection Date ({lookup.councilName})
                </p>
                <p className="text-xs text-muted-foreground">
                  {lookup.councilName} blocks automated lookups, so we run your
                  reminders on a verified calendar cycle with UK bank holiday
                  monitoring.
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label htmlFor="rec-bin" className="text-xs">
                      Next Bin
                    </Label>
                    <Input
                      id="rec-bin"
                      value={recurrenceBinType}
                      onChange={(e) => setRecurrenceBinType(e.target.value)}
                      placeholder="Green Refuse Bin"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="rec-date" className="text-xs">
                      Next Date
                    </Label>
                    <Input
                      id="rec-date"
                      type="date"
                      value={recurrenceNextDate}
                      onChange={(e) => setRecurrenceNextDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="rec-interval" className="text-xs">
                      Repeat
                    </Label>
                    <select
                      id="rec-interval"
                      value={recurrenceIntervalDays}
                      onChange={(e) =>
                        setRecurrenceIntervalDays(Number(e.target.value))
                      }
                      className="h-10 w-full rounded-lg border border-input bg-background/80 px-3 text-sm dark:bg-[#070D19]"
                    >
                      <option value={7}>Weekly (7d)</option>
                      <option value={14}>Fortnightly (14d)</option>
                    </select>
                  </div>
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs font-medium text-foreground/90">
                      Name
                    </FormLabel>
                    <FormControl>
                      <Input
                        type="text"
                        autoComplete="name"
                        placeholder="Alex Smith"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs font-medium text-foreground/90">
                      UK Mobile
                    </FormLabel>
                    <FormControl>
                      <Input
                        type="tel"
                        autoComplete="tel"
                        placeholder="07700900123"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="text-xs font-medium text-foreground/90">
                    Email
                  </FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      autoComplete="email"
                      placeholder="alex@example.com"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="consentAccepted"
              render={({ field }) => (
                <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-xl border border-border/70 bg-muted/60 p-3">
                  <FormControl>
                    <input
                      type="checkbox"
                      checked={field.value}
                      onChange={(e) => field.onChange(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded accent-primary"
                    />
                  </FormControl>
                  <div className="space-y-1 leading-snug">
                    <FormLabel className="text-xs font-normal leading-relaxed text-muted-foreground">
                      I agree to receive automated SMS bin day reminders and a
                      verification text (
                      <Link
                        href="/privacy"
                        className="text-foreground underline underline-offset-4"
                      >
                        Privacy Notice
                      </Link>
                      ). Pause or delete anytime.
                    </FormLabel>
                    <FormMessage />
                  </div>
                </FormItem>
              )}
            />

            <Button
              type="submit"
              className="h-11 w-full rounded-xl font-semibold shadow-md shadow-blue-600/25"
              disabled={form.formState.isSubmitting}
            >
              {form.formState.isSubmitting
                ? "Sending Verification Code..."
                : "Continue & Verify Mobile"}
            </Button>
          </form>
        </Form>
      </CardContent>

      <CardFooter className="px-5 pt-0 pb-6 sm:px-7">
        <p className="w-full text-center text-xs text-muted-foreground">
          Free service, no payment details required &middot;{" "}
          <a
            href="mailto:help@binday.org"
            className="text-foreground/90 underline underline-offset-4 hover:text-foreground"
          >
            help@binday.org
          </a>
        </p>
      </CardFooter>
    </Card>
  );
}
