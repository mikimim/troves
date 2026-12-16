import type { Metadata } from "next";
import { signin } from "./actions";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<{ error?: string; next?: string }>;

export default async function SignInPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { error, next } = await searchParams;

  return (
    <main className="min-h-screen bg-white text-[#111] flex items-center justify-center px-6">
      <form action={signin} className="w-full max-w-sm">
        <p className="text-xs uppercase tracking-[0.3em] text-[#9A9A9A] mb-6">
          Troves · Preview
        </p>
        <h1 className="text-3xl font-normal leading-[1.1] tracking-tight mb-10">
          Enter the password
        </h1>

        {next ? <input type="hidden" name="next" value={next} /> : null}

        <label className="block">
          <span className="block text-xs uppercase tracking-[0.25em] text-[#9A9A9A] mb-2">
            Password
          </span>
          <input
            type="password"
            name="password"
            required
            autoFocus
            autoComplete="current-password"
            inputMode="text"
            className="w-full bg-transparent border-b border-black py-2 text-base outline-none focus:border-b-2"
          />
        </label>

        {error ? (
          <p className="mt-3 text-xs uppercase tracking-[0.2em] text-[#B00]">
            Wrong password
          </p>
        ) : null}

        <button
          type="submit"
          className="mt-10 text-xs uppercase tracking-[0.25em] font-medium border-b border-black pb-1 hover:border-b-2"
        >
          Continue →
        </button>

        <p className="mt-16 text-xs text-[#9A9A9A] leading-[1.6]">
          Private preview — ask Mimi for the password.
        </p>
      </form>
    </main>
  );
}
