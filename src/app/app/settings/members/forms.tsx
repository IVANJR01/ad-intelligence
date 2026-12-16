"use client";

import { useActionState } from "react";
import { addMemberAction, changeRoleAction, removeMemberAction, renameWorkspaceAction } from "@/app/app/actions";
import { initialActionState } from "@/lib/action-state";
import { ROLE_LABELS, ROLES, type WorkspaceRole } from "@/lib/validation";
import { FormMessage, Input, Label, Select } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function AddMemberForm({ workspaceId }: { workspaceId: string }) {
  const [state, action] = useActionState(addMemberAction, initialActionState);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <FormMessage error={state.error} success={state.success} />
      <div>
        <Label htmlFor="member-email">E-mail</Label>
        <Input id="member-email" name="email" type="email" required />
      </div>
      <div>
        <Label htmlFor="member-role">Papel</Label>
        <Select id="member-role" name="role" defaultValue="viewer" className="mt-1 w-full">
          {ROLES.filter((r) => r !== "owner").map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </Select>
      </div>
      <SubmitButton className="w-full" pendingText="Adicionando…">
        Adicionar
      </SubmitButton>
    </form>
  );
}

export function RenameWorkspaceForm({ workspaceId, name }: { workspaceId: string; name: string }) {
  const [state, action] = useActionState(renameWorkspaceAction, initialActionState);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <FormMessage error={state.error} success={state.success} />
      <Input name="name" defaultValue={name} required minLength={2} maxLength={80} aria-label="Nome do workspace" />
      <SubmitButton variant="secondary" className="w-full" pendingText="Salvando…">
        Salvar nome
      </SubmitButton>
    </form>
  );
}

export function MemberRow({
  workspaceId,
  member,
  isMe,
  canManage,
  isOwner,
}: {
  workspaceId: string;
  member: { userId: string; role: WorkspaceRole; fullName: string | null };
  isMe: boolean;
  canManage: boolean;
  isOwner: boolean;
}) {
  const [roleState, roleAction] = useActionState(changeRoleAction, initialActionState);
  const [removeState, removeAction] = useActionState(removeMemberAction, initialActionState);
  const canEditThis = canManage && (isOwner || member.role !== "owner");
  const roleOptions = isOwner ? ROLES : ROLES.filter((r) => r !== "owner");

  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-sm font-medium">
          {member.fullName ?? "Sem nome"} {isMe ? <span className="text-muted">(você)</span> : null}
        </p>
        <p className="text-xs text-muted">{ROLE_LABELS[member.role]}</p>
        <div className="mt-1 space-y-1">
          <FormMessage error={roleState.error ?? removeState.error} success={roleState.success} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {canEditThis ? (
          <form action={roleAction} className="flex items-center gap-2">
            <input type="hidden" name="workspaceId" value={workspaceId} />
            <input type="hidden" name="userId" value={member.userId} />
            <Select name="role" defaultValue={member.role} aria-label="Papel">
              {roleOptions.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </Select>
            <SubmitButton variant="secondary" pendingText="…">
              Salvar
            </SubmitButton>
          </form>
        ) : null}
        {canEditThis || isMe ? (
          <form action={removeAction}>
            <input type="hidden" name="workspaceId" value={workspaceId} />
            <input type="hidden" name="userId" value={member.userId} />
            <SubmitButton variant="danger" pendingText="…">
              {isMe ? "Sair" : "Remover"}
            </SubmitButton>
          </form>
        ) : null}
      </div>
    </li>
  );
}
