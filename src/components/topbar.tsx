import { switchWorkspaceAction } from "@/app/app/actions";
import type { WorkspaceContext } from "@/lib/workspaces";
import { ROLE_LABELS } from "@/lib/validation";
import { Button, Select } from "@/components/ui";

export function Topbar({ ctx, title }: { ctx: WorkspaceContext; title: string }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-white px-6 py-3">
      <h1 className="text-lg font-semibold">{title}</h1>
      <div className="flex flex-wrap items-center gap-3">
        <form action={switchWorkspaceAction} className="flex items-center gap-2">
          <label htmlFor="workspaceId" className="sr-only">
            Workspace
          </label>
          <Select id="workspaceId" name="workspaceId" defaultValue={ctx.active.id}>
            {ctx.workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({ROLE_LABELS[w.role]})
              </option>
            ))}
          </Select>
          <Button type="submit" variant="secondary">
            Trocar
          </Button>
        </form>
        <span className="hidden text-sm text-muted sm:inline">{ctx.user.fullName ?? ctx.user.email}</span>
        <form action="/auth/signout" method="post">
          <Button type="submit" variant="ghost">
            Sair
          </Button>
        </form>
      </div>
    </header>
  );
}
