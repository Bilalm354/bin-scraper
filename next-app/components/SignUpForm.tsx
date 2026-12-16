"use client";

import Link from "next/link";
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FaCheckCircle, FaTrashAlt } from "react-icons/fa";
import {
  postcodeLookupAction,
  type PostcodeLookupResponse,
} from "@/app/serverActions/postcodeLookup";
import {
  requestSignupOtp,
  verifySignupOtpAndCreateUser,
} from "@/app/serverActions/smsOtp";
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
import {
  otpSignUpSchema,
  type OtpSignUpInput,
} from "@/lib/validation/signUpSchema";

export function SignUpForm() {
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
      <Card className="py-6 px-8 rounded-lg shadow-lg">
        <CardHeader className="items-center text-center">
          <FaCheckCircle className="text-emerald-500 text-5xl mb-3" />
          <CardTitle className="text-2xl">
            {completion.status === "active"
              ? "You're All Set!"
              : "Phone Verified & Added to Setup"}
          </CardTitle>
          <CardDescription className="text-base pt-1">
            {completion.status === "active"
              ? `Reminders are active${
                  completion.councilName ? ` for ${completion.councilName}` : ""
                }. You'll get a text the evening before each collection.`
              : `Your mobile number is verified${
                  completion.councilName ? ` (${completion.councilName})` : ""
                }. Once your schedule is confirmed, your weekly texts will start automatically.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-center">
          <Link
            href={completion.managePath}
            className="inline-flex w-full items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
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
      <Card className="py-4 px-8 rounded-lg shadow-lg">
        <CardHeader>
          <CardTitle className="text-center text-2xl font-semibold">
            Verify Your Mobile
          </CardTitle>
          <CardDescription className="text-center">
            Enter the 6-digit SMS code sent to{" "}
            <span className="font-medium text-foreground">
              {form.getValues("phone")}
            </span>
            .
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onVerifyOtp} className="space-y-5">
            {devPreviewCode ? (
              <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
                Dry-run dev mode active — preview code:{" "}
                <strong className="font-mono">{devPreviewCode}</strong>
              </div>
            ) : null}

            {serverError ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              >
                {serverError}
              </div>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="otp-code">6-Digit Code</Label>
              <Input
                id="otp-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
              />
            </div>

            <Button type="submit" className="w-full" disabled={otpLoading}>
              {otpLoading ? "Verifying..." : "Verify & Complete Sign-Up"}
            </Button>

            <div className="flex items-center justify-between text-xs text-muted-foreground">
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
    <Card className="py-4 px-8 rounded-lg shadow-lg">
      <CardHeader>
        <CardTitle className="text-center text-3xl font-semibold mb-2 flex justify-center items-center">
          <FaTrashAlt className="mr-2 text-2xl" />
          Bin Day
        </CardTitle>
        <CardDescription className="text-center text-lg">
          Sign up to receive a concise text message the evening before your bin
          is due.
        </CardDescription>
      </CardHeader>

      <CardContent className="p-0 pt-2">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onRequestOtp)} className="space-y-5">
            {serverError ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              >
                {serverError}
              </div>
            ) : null}

            <FormField
              control={form.control}
              name="postcode"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Postcode</FormLabel>
                  <div className="flex gap-2">
                    <FormControl>
                      <Input
                        type="text"
                        autoComplete="postal-code"
                        placeholder="SW1A 1AA"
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
                      onClick={() => void handlePostcodeCheck(field.value)}
                      disabled={lookupLoading}
                    >
                      {lookupLoading ? "..." : "Check"}
                    </Button>
                  </div>
                  {lookup ? (
                    <div className="mt-1.5 flex items-center gap-2 text-xs">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-medium ${
                          lookup.supportLevel === "auto"
                            ? "bg-emerald-500/15 text-emerald-400"
                            : lookup.supportLevel === "recurrence"
                              ? "bg-blue-500/15 text-blue-400"
                              : "bg-amber-500/15 text-amber-400"
                        }`}
                      >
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
                        className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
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

            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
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
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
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
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>UK Mobile Number</FormLabel>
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="houseNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>House Number or Name</FormLabel>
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
                  <FormItem>
                    <FormLabel>Street (Optional)</FormLabel>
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
                  <FormItem>
                    <FormLabel>UPRN (Recommended for {lookup.councilName})</FormLabel>
                    <FormControl>
                      <Input
                        type="text"
                        inputMode="numeric"
                        placeholder="e.g. 10033002851 (optional — findmyaddress.co.uk)"
                        {...field}
                      />
                    </FormControl>
                    {watchedUprn &&
                    selectedAddressUprn &&
                    watchedUprn === selectedAddressUprn ? (
                      <p className="text-xs text-emerald-400">
                        Matched automatically from council records
                      </p>
                    ) : lookup.addresses.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No automatic address list for {lookup.councilName} yet &mdash;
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
              <div className="space-y-3 rounded-md border bg-secondary/20 p-4">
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
                      className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                    >
                      <option value={7}>Weekly (7d)</option>
                      <option value={14}>Fortnightly (14d)</option>
                    </select>
                  </div>
                </div>
              </div>
            ) : null}

            <FormField
              control={form.control}
              name="consentAccepted"
              render={({ field }) => (
                <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-3">
                  <FormControl>
                    <input
                      type="checkbox"
                      checked={field.value}
                      onChange={(e) => field.onChange(e.target.checked)}
                      className="mt-1 h-4 w-4 accent-primary"
                    />
                  </FormControl>
                  <div className="space-y-1 leading-snug">
                    <FormLabel className="text-xs font-normal text-muted-foreground">
                      I agree to receive automated SMS bin day reminders and a
                      verification text, and I have read the{" "}
                      <Link
                        href="/privacy"
                        className="text-foreground underline underline-offset-4"
                      >
                        Privacy Notice
                      </Link>
                      . I can pause or delete my data anytime.
                    </FormLabel>
                    <FormMessage />
                  </div>
                </FormItem>
              )}
            />

            <Button
              type="submit"
              className="w-full"
              disabled={form.formState.isSubmitting}
            >
              {form.formState.isSubmitting
                ? "Sending Verification Code..."
                : "Continue & Verify Mobile"}
            </Button>
          </form>
        </Form>
      </CardContent>

      <CardFooter>
        <div className="mt-8 text-sm text-muted-foreground w-full">
          <p className="text-center">
            Free service, no payment details required. Need help?{" "}
            <a
              href="mailto:help@binday.org"
              className="text-foreground underline underline-offset-4"
            >
              help@binday.org
            </a>
          </p>
        </div>
      </CardFooter>
    </Card>
  );
}
