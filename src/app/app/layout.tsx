import Link from "next/link";

const NAV = [
  { href: "/app", label: "Dashboard", ready: true },
  { href: "/app/searches", label: "Pesquisas", ready: true },
  { href: "/app/ads", label: "Anúncios", ready: true },
  { href: "/app/trending", label: "Em alta", ready: true },
  { href: "#", label: "Persistentes", ready: false },
  { href: "#", label: "Concorrentes", ready: false },
  { href: "#", label: "Oportunidades", ready: false },
  { href: "#", label: "Relatórios", ready: false },
  { href: "/app/settings/members", label: "Equipe e acesso", ready: true },
];

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="flex min-h-full flex-1 flex-col md:flex-row">
      <aside className="border-b border-border bg-white md:w-60 md:shrink-0 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-5 py-4">
          <Link href="/app" className="text-base font-bold tracking-tight">
            AD <span className="text-primary">INTELLIGENCE</span>
          </Link>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:overflow-visible">
          {NAV.map((item) =>
            item.ready ? (
              <Link
                key={item.label}
                href={item.href}
                className="whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium hover:bg-slate-100"
              >
                {item.label}
              </Link>
            ) : (
              <span
                key={item.label}
                title="Disponível nas próximas etapas"
                className="flex items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm text-muted"
              >
                {item.label}
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] uppercase">em breve</span>
              </span>
            ),
          )}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
