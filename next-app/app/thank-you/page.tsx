import Link from "next/link";
import { FaCheckCircle } from "react-icons/fa";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";

export default function ThankYouPage() {
  return (
    <main className="mx-auto flex min-h-svh max-w-md items-center justify-center px-4 py-8 sm:px-6">
      <Card className="w-full text-center">
        <CardHeader className="items-center px-5 pt-7 pb-3 sm:px-7">
          <FaCheckCircle className="mb-3 text-5xl text-emerald-400" />
          <h1 className="text-2xl font-bold leading-none tracking-tight">
            Thank you!
          </h1>
          <CardDescription className="pt-1 text-sm sm:text-base">
            You have successfully signed up. Your texts will start
            automatically once we have your bin dates.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-5 pb-7 sm:px-7">
          <Link
            href="/"
            className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-md shadow-blue-600/25 transition-colors hover:bg-primary/90"
          >
            Back to Bin Day
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
