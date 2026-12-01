import { z } from "zod";

const optionalUuid = z.preprocess((v) => (v === "" || v === undefined ? null : v), z.uuid().nullable());

export const teamSchema = z.object({
  name: z.string().trim().min(1, "Enter a team name.").max(60, "Keep it under 60 characters."),
  leaderId: optionalUuid,
});

export const updateTeamSchema = teamSchema.extend({ id: z.uuid() });

export const teamIdSchema = z.object({ id: z.uuid() });

export const teamMemberSchema = z.object({
  teamId: z.uuid(),
  userId: z.uuid({ message: "Choose a dispatcher." }),
});

export const removeTeamMemberSchema = z.object({ userId: z.uuid() });

export const claimLoadSchema = z.object({ loadId: z.uuid() });

export const loadDispatcherSchema = z.object({
  loadId: z.uuid(),
  dispatcherId: optionalUuid,
});

export const driverDispatcherSchema = z.object({
  driverId: z.uuid(),
  dispatcherId: optionalUuid,
});
