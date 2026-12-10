"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { FaTrashAlt } from "react-icons/fa";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { submitForm } from "@/app/serverActions/submitForm";
import { useRouter } from "next/navigation";
import { signUpSchema, type SignUpInput } from "@/lib/validation/signUpSchema";

export function SignUpForm() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      houseNumber: "",
      postcode: "",
    },
  });

  async function onSubmit(values: SignUpInput) {
    setServerError(null);
    try {
      const result = await submitForm(values);
      if (!result.ok) {
        setServerError(result.error);
        return;
      }
      router.push("/thank-you");
    } catch {
      setServerError(
        "Something went wrong submitting your sign-up. Please try again."
      );
    }
  }

  return (
    <Card className="py-4 px-8 rounded-lg shadow-lg">
      <CardHeader>
        <CardTitle className="text-center text-3xl font-semibold mb-2 flex justify-center items-center">
          <FaTrashAlt className="mr-2 text-2xl" />
          Bin Day
        </CardTitle>
        <CardDescription className="text-center text-lg">
          Sign up to receive weekly text message reminders about which bin is
          due for collection in your area.
        </CardDescription>
      </CardHeader>

      <CardContent className="p-0 pt-2">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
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
                  <FormLabel>Phone</FormLabel>
                  <FormControl>
                    <Input
                      type="tel"
                      autoComplete="tel"
                      placeholder="07700900999"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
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
              name="postcode"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Postcode</FormLabel>
                  <FormControl>
                    <Input
                      type="text"
                      autoComplete="postal-code"
                      placeholder="SW1A 1AA"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button
              type="submit"
              className="w-full"
              disabled={form.formState.isSubmitting}
            >
              {form.formState.isSubmitting ? "Submitting..." : "Submit"}
            </Button>
          </form>
        </Form>
      </CardContent>

      <CardFooter>
        <div className="mt-10 text-sm text-muted-foreground w-full">
          <p className="text-center mt-4">
            This service is free and requires no payment details. If this
            changes, we&apos;ll send you a payment link, and you can choose
            whether to continue.
          </p>
          <h3 className="text-lg font-semibold text-center mt-8 text-foreground">
            How It Works
          </h3>
          <p className="text-center mt-2">
            We fetch bin collection schedules directly from local council
            websites and public APIs where possible. Once registered,
            you&apos;ll receive a weekly SMS reminder telling you which bin to
            put out, so you never miss a collection day.
          </p>
        </div>
      </CardFooter>
    </Card>
  );
}
