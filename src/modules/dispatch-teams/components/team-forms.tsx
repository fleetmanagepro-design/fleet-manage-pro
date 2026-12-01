"use client";

import { useActionState } from "react";
import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { initialActionState, type ActionState } from "@/lib/action-state";
import {
  addTeamMember, claimLoad, createTeam, deleteTeam, removeTeamMember, setDriverDispatcher, setLoadDispatcher, updateTeam,
} from "../actions";
import type { PersonRef } from "../scope";

function Feedback({ state, fieldErrors }: { state: ActionState; fieldErrors?: boolean }) {
  if (state.status === "error" && !(fieldErrors && Object.keys(state.fieldErrors ?? {}).length)) {
    return <p role="alert" className="text-xs text-destructive">{state.message}</p>;
  }
  if (state.status === "success") return <p role="status" className="text-xs text-muted-foreground">{state.message}</p>;
  return null;
}

function PersonSelect({ id, name, label, people, defaultValue, empty }: {
  id: string; name: string; label?: string; people: PersonRef[]; defaultValue?: string; empty: string;
}) {
  return (
    <NativeSelect id={id} name={name} aria-label={label} defaultValue={defaultValue ?? ""} className="min-w-48">
      <NativeSelectOption value="">{empty}</NativeSelectOption>
      {people.map((p) => <NativeSelectOption key={p.userId} value={p.userId}>{p.name}</NativeSelectOption>)}
    </NativeSelect>
  );
}

/** New team: a name and, optionally, its leader. */
export function CreateTeamForm({ people }: { people: PersonRef[] }) {
  const [state, action] = useActionState(createTeam, initialActionState);
  const v = state.status === "error" ? state.values : undefined;
  return (
    <form action={action} className="flex flex-wrap items-end gap-3" noValidate aria-label="New team">
      <FormField id="new-team-name" name="name" label="Team name" defaultValue={v?.name} errors={state.fieldErrors?.name}
        className="w-56" />
      <FormField id="new-team-leader" label="Leader">
        <PersonSelect id="new-team-leader" name="leaderId" people={people} defaultValue={v?.leaderId} empty="No leader yet" />
      </FormField>
      <SubmitButton pendingLabel="Creating…">Create team</SubmitButton>
      <Feedback state={state} fieldErrors />
    </form>
  );
}

/** A team's name and leader. */
export function EditTeamForm({ id, name, leaderId, people }: {
  id: string; name: string; leaderId: string | null; people: PersonRef[];
}) {
  const [state, action] = useActionState(updateTeam, initialActionState);
  const v = state.status === "error" ? state.values : undefined;
  return (
    <form action={action} className="flex flex-wrap items-end gap-3" noValidate aria-label={`Edit ${name}`}>
      <input type="hidden" name="id" value={id} />
      <FormField id={`team-name-${id}`} name="name" label="Team name" defaultValue={v?.name ?? name}
        errors={state.fieldErrors?.name} className="w-56" />
      <FormField id={`team-leader-${id}`} label="Leader">
        <PersonSelect id={`team-leader-${id}`} name="leaderId" people={people}
          defaultValue={v?.leaderId ?? leaderId ?? ""} empty="No leader" />
      </FormField>
      <SubmitButton size="sm" variant="outline" pendingLabel="Saving…">Save</SubmitButton>
      <Feedback state={state} fieldErrors />
    </form>
  );
}

export function DeleteTeamForm({ id, name }: { id: string; name: string }) {
  const [state, action] = useActionState(deleteTeam, initialActionState);
  return (
    <form action={action} aria-label={`Delete ${name}`}
      onSubmit={(e) => { if (!window.confirm(`Delete ${name}? Its dispatchers keep their drivers.`)) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      <SubmitButton size="sm" variant="ghost" pendingLabel="Deleting…">Delete team</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

export function AddTeamMemberForm({ teamId, teamName, people }: { teamId: string; teamName: string; people: PersonRef[] }) {
  const [state, action] = useActionState(addTeamMember, initialActionState);
  if (people.length === 0) {
    return <p className="text-xs text-muted-foreground">Everyone is already on a team. A dispatcher on another team must be released by its leader first.</p>;
  }
  return (
    <form action={action} className="flex flex-wrap items-center gap-2" noValidate aria-label={`Add a dispatcher to ${teamName}`}>
      <input type="hidden" name="teamId" value={teamId} />
      <PersonSelect id={`add-member-${teamId}`} name="userId" label={`Dispatcher to add to ${teamName}`} people={people}
        empty="Choose a dispatcher" />
      <SubmitButton size="sm" variant="outline" pendingLabel="Adding…">Add</SubmitButton>
      <Feedback state={state} />
      <p className="w-full text-xs text-muted-foreground">Only dispatchers on no team are listed; one on another team must be released by its leader first.</p>
    </form>
  );
}

export function RemoveTeamMemberForm({ userId, name }: { userId: string; name: string }) {
  const [state, action] = useActionState(removeTeamMember, initialActionState);
  return (
    <form action={action} aria-label={`Release ${name} from the team`} className="inline">
      <input type="hidden" name="userId" value={userId} />
      <SubmitButton size="sm" variant="ghost" pendingLabel="Releasing…" aria-label={`Release ${name} from the team`}>Release</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

/** On a driver: who dispatches them. */
export function DriverDispatcherForm({ driverId, current, people, allowNone }: {
  driverId: string; current: string | null; people: PersonRef[]; allowNone: boolean;
}) {
  const [state, action] = useActionState(setDriverDispatcher, initialActionState);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2" noValidate aria-label="Dispatcher">
      <input type="hidden" name="driverId" value={driverId} />
      <NativeSelect name="dispatcherId" aria-label="Dispatcher" defaultValue={current ?? ""} className="min-w-48">
        {(allowNone || !current) && <NativeSelectOption value="">No dispatcher</NativeSelectOption>}
        {people.map((p) => <NativeSelectOption key={p.userId} value={p.userId}>{p.name}</NativeSelectOption>)}
      </NativeSelect>
      <SubmitButton size="sm" variant="outline" pendingLabel="Saving…">Save</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

/** On a load: who dispatches it. */
export function LoadDispatcherForm({ loadId, current, people, allowNone }: {
  loadId: string; current: string | null; people: PersonRef[]; allowNone: boolean;
}) {
  const [state, action] = useActionState(setLoadDispatcher, initialActionState);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2" noValidate aria-label="Load dispatcher">
      <input type="hidden" name="loadId" value={loadId} />
      <NativeSelect name="dispatcherId" aria-label="Dispatcher" defaultValue={current ?? ""} size="sm" className="min-w-40">
        {(allowNone || !current) && <NativeSelectOption value="">No dispatcher</NativeSelectOption>}
        {people.map((p) => <NativeSelectOption key={p.userId} value={p.userId}>{p.name}</NativeSelectOption>)}
      </NativeSelect>
      <SubmitButton size="sm" variant="outline" pendingLabel="Saving…">Save</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

/** "Take load" on an open load: the load becomes the signed-in dispatcher's. */
export function ClaimLoadButton({ loadId, loadNumber }: { loadId: string; loadNumber: string }) {
  const [state, action] = useActionState(claimLoad, initialActionState);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2" aria-label={`Take load ${loadNumber}`}>
      <input type="hidden" name="loadId" value={loadId} />
      <SubmitButton size="sm" pendingLabel="Taking…">Take load</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}
