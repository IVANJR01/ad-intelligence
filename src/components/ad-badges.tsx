import { FORMAT_LABELS, PLATFORM_LABELS, SOURCE_LABELS, STATUS_LABELS } from "@/lib/ad-input";
import { RISK_SIGNALS, type RiskSignal } from "@/lib/risk-signals";
import { cn } from "@/components/ui";

export function Badge({ children, tone = "slate" }: { children: React.ReactNode; tone?: "slate" | "green" | "amber" | "red" | "blue" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    green: "bg-green-100 text-green-800",
    amber: "bg-amber-100 text-amber-800",
    red: "bg-red-100 text-red-800",
    blue: "bg-blue-100 text-blue-800",
  };
  return <span className={cn("inline-flex items-center rounded px-2 py-0.5 text-xs font-medium", tones[tone])}>{children}</span>;
}

export function StatusBadge({ status }: { status: keyof typeof STATUS_LABELS | null }) {
  if (!status) return <Badge>Sem observação</Badge>;
  return <Badge tone={status === "active" ? "green" : "slate"}>{STATUS_LABELS[status]}</Badge>;
}

export function SourceBadge({ source }: { source: keyof typeof SOURCE_LABELS }) {
  return <Badge tone="blue">{SOURCE_LABELS[source]}</Badge>;
}

export function FormatLabel({ format }: { format: keyof typeof FORMAT_LABELS }) {
  return <>{FORMAT_LABELS[format]}</>;
}

export function PlatformList({ platforms }: { platforms: string[] }) {
  if (!platforms.length) return <span className="text-muted">—</span>;
  return <>{platforms.map((p) => PLATFORM_LABELS[p as keyof typeof PLATFORM_LABELS] ?? p).join(", ")}</>;
}

export function RiskBadges({ flags }: { flags: string[] }) {
  if (!flags.length) return null;
  return (
    <span className="flex flex-wrap gap-1" title="Sinais heurísticos no texto. Não provam fraude.">
      {flags.map((f) => (
        <Badge key={f} tone="amber">
          ⚠ {RISK_SIGNALS[f as RiskSignal] ?? f}
        </Badge>
      ))}
    </span>
  );
}

export function formatDate(d: string | null | undefined, withTime = false) {
  if (!d) return "—";
  const date = new Date(d.length === 10 ? `${d}T12:00:00` : d);
  return withTime
    ? date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" })
    : date.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}
