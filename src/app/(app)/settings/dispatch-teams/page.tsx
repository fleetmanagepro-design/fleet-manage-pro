import { redirect } from "next/navigation";

/** Dispatch teams moved under Members (12/02/2026); old links still work. */
export default function OldDispatchTeamsPage() {
  redirect("/settings/members/teams");
}
