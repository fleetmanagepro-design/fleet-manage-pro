import { describe, expect, it } from "vitest";
import {
  canChangeDispatcher,
  coveredDispatchers,
  dispatcherChoices,
  leadsATeam,
  membersWithoutTeam,
  teamOf,
  type TeamDef,
} from "./scope";

const teams: TeamDef[] = [
  { id: "t1", name: "North", leaderId: "carla", memberIds: ["luis", "priya"] },
  { id: "t2", name: "South", leaderId: null, memberIds: ["sam"] },
];
const members = [
  { userId: "luis", name: "Luis Ortega" },
  { userId: "priya", name: "Priya Nair" },
  { userId: "carla", name: "Carla Mendes" },
  { userId: "sam", name: "Sam Hill" },
  { userId: "dana", name: "Dana Price" },
];

describe("coveredDispatchers", () => {
  it("is just yourself when you lead nothing", () => {
    expect([...coveredDispatchers("luis", teams)]).toEqual(["luis"]);
  });
  it("adds everyone on the teams you lead", () => {
    expect([...coveredDispatchers("carla", teams)].sort()).toEqual(["carla", "luis", "priya"]);
  });
  it("ignores a team without a leader", () => {
    expect(leadsATeam("sam", teams)).toBe(false);
  });
});

describe("canChangeDispatcher", () => {
  it("lets team managers move any driver, even one without a dispatcher", () => {
    expect(canChangeDispatcher({ userId: "dana", canManageTeams: true, teams, currentDispatcher: null })).toBe(true);
  });
  it("lets a leader move drivers of their team", () => {
    expect(canChangeDispatcher({ userId: "carla", canManageTeams: false, teams, currentDispatcher: "priya" })).toBe(true);
  });
  it("does not let a leader take drivers from outside the team or without a dispatcher", () => {
    expect(canChangeDispatcher({ userId: "carla", canManageTeams: false, teams, currentDispatcher: "sam" })).toBe(false);
    expect(canChangeDispatcher({ userId: "carla", canManageTeams: false, teams, currentDispatcher: null })).toBe(false);
  });
  it("never lets a plain dispatcher move drivers", () => {
    expect(canChangeDispatcher({ userId: "luis", canManageTeams: false, teams, currentDispatcher: "luis" })).toBe(false);
  });
});

describe("dispatcherChoices", () => {
  it("offers everyone, by name, to team managers", () => {
    expect(dispatcherChoices({ userId: "dana", canManageTeams: true, teams, members }).map((m) => m.userId))
      .toEqual(["carla", "dana", "luis", "priya", "sam"]);
  });
  it("offers a leader only whom they cover", () => {
    expect(dispatcherChoices({ userId: "carla", canManageTeams: false, teams, members }).map((m) => m.userId))
      .toEqual(["carla", "luis", "priya"]);
  });
  it("offers a plain dispatcher nobody", () => {
    expect(dispatcherChoices({ userId: "luis", canManageTeams: false, teams, members })).toEqual([]);
  });
});

describe("teams", () => {
  it("finds a dispatcher's team", () => {
    expect(teamOf("priya", teams)?.name).toBe("North");
    expect(teamOf("dana", teams)).toBeUndefined();
  });
  it("lists members who are on no team yet", () => {
    expect(membersWithoutTeam(members, teams).map((m) => m.userId)).toEqual(["carla", "dana"]);
  });
});
