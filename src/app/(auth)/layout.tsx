import Link from "next/link";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-8 block text-center text-lg font-bold tracking-tight">
          AD <span className="text-primary">INTELLIGENCE</span>
        </Link>
        {children}
      </div>
    </main>
  );
}
