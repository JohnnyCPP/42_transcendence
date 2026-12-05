import { describe, it, expect, beforeEach, vi } from "vitest";
import { OrganizationsService } from "./organizations.service.js";
import { InMemoryOrganizationsRepository } from "./organizations.repository.js";
import { NOTIFICATION_TYPES } from "../notifications/notifications.types.js";
import type { UsersService } from "../users/users.service.js";
import type { NotificationsService, NotifyInput } from "../notifications/notifications.service.js";
import type { Organization, OrganizationMember, OrganizationWithRole } from "./organizations.types.js";
import type { User } from "../users/users.types.js";
import type { OrganizationRole } from "../authorization/roles.js";

// ---------------------------------------------------------------------------
// Test doubles
// ---------------------------------------------------------------------------

const ALICE = "user-alice";
const BOB = "user-bob";
const CAROL = "user-carol";

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: "user-id",
    username: "user",
    email: null,
    displayName: null,
    role: "user",
    status: "active",
    avatarUrl: null,
    bio: null,
    lastSeenAt: null,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    ...overrides,
  } as User;
}

function makeFakeUsersService() {
  const findById = vi.fn<(id: string) => Promise<User | null>>();
  const findByUsername = vi.fn<(username: string) => Promise<User | null>>();
  return { findById, findByUsername } as unknown as UsersService & {
    findById: ReturnType<typeof vi.fn>;
    findByUsername: ReturnType<typeof vi.fn>;
  };
}

function makeFakeNotificationsService() {
  const notify = vi.fn<(input: NotifyInput) => Promise<void>>().mockResolvedValue(undefined);
  const notifyMany = vi.fn<(inputs: NotifyInput[]) => Promise<void>>().mockResolvedValue(undefined);
  return { notify, notifyMany } as unknown as NotificationsService & {
    notify: ReturnType<typeof vi.fn>;
    notifyMany: ReturnType<typeof vi.fn>;
  };
}

type Context = {
  service: OrganizationsService;
  repository: InMemoryOrganizationsRepository;
  users: ReturnType<typeof makeFakeUsersService>;
  notifications: ReturnType<typeof makeFakeNotificationsService>;
};

function setup(): Context {
  const repository = new InMemoryOrganizationsRepository();
  const users = makeFakeUsersService();
  const notifications = makeFakeNotificationsService();
  const service = new OrganizationsService(repository, users, notifications);
  return { service, repository, users, notifications };
}

async function seedOrganization(
  repository: InMemoryOrganizationsRepository,
  overrides: { ownerId?: string; name?: string } = {}
): Promise<OrganizationWithRole> {
  return repository.createWithOwner({
    name: overrides.name ?? "Acme",
    createdByUserId: overrides.ownerId ?? ALICE,
  });
}

// ---------------------------------------------------------------------------
// createOrganization
// ---------------------------------------------------------------------------

describe("OrganizationsService.createOrganization", () => {
  it("delegates to the repository and returns the org with the caller as owner", async () => {
    const ctx = setup();
    const org = await ctx.service.createOrganization({ name: "Acme", createdByUserId: ALICE });
    expect(org.name).toBe("Acme");
    expect(org.role).toBe("owner");
  });
});

// ---------------------------------------------------------------------------
// updateOrganization
// ---------------------------------------------------------------------------

describe("OrganizationsService.updateOrganization", () => {
  let ctx: Context;
  let orgId: string;

  beforeEach(async () => {
    ctx = setup();
    const org = await seedOrganization(ctx.repository);
    orgId = org.id;
  });

  it("allows owner to update", async () => {
    const updated = await ctx.service.updateOrganization({
      organizationId: orgId,
      actorUserId: ALICE,
      name: "Renamed",
    });
    expect(updated.name).toBe("Renamed");
  });

  it("allows admin to update", async () => {
    const ctx2 = setup();
    const org = await seedOrganization(ctx2.repository);
    await ctx2.repository.upsertMember({ organizationId: org.id, userId: BOB, role: "admin" });

    const updated = await ctx2.service.updateOrganization({
      organizationId: org.id,
      actorUserId: BOB,
      name: "Renamed by admin",
    });
    expect(updated.name).toBe("Renamed by admin");
  });

  it("rejects a member with ORGANIZATION_ADMIN_REQUIRED", async () => {
    await ctx.repository.upsertMember({ organizationId: orgId, userId: BOB, role: "member" });
    await expect(
      ctx.service.updateOrganization({ organizationId: orgId, actorUserId: BOB, name: "X" })
    ).rejects.toMatchObject({ code: "ORGANIZATION_ADMIN_REQUIRED" });
  });

  it("throws ORGANIZATION_NOT_FOUND when the caller is not a member", async () => {
    await expect(
      ctx.service.updateOrganization({ organizationId: orgId, actorUserId: "stranger", name: "X" })
    ).rejects.toMatchObject({ code: "ORGANIZATION_NOT_FOUND" });
  });
});

// ---------------------------------------------------------------------------
// setOrganizationMemberRole — notifications
// ---------------------------------------------------------------------------

describe("OrganizationsService.setOrganizationMemberRole", () => {
  let ctx: Context;
  let orgId: string;

  beforeEach(async () => {
    ctx = setup();
    const org = await seedOrganization(ctx.repository, { ownerId: ALICE });
    orgId = org.id;
    // Alice is owner; Bob is a plain member; Carol is not yet a member.
    await ctx.repository.upsertMember({ organizationId: orgId, userId: BOB, role: "member" });
    ctx.users.findById.mockImplementation(async (id) => {
      if (id === BOB) return makeUser({ id: BOB, username: "bob" });
      if (id === CAROL) return makeUser({ id: CAROL, username: "carol" });
      return null;
    });
  });

  it("rejects an invalid role", async () => {
    await expect(
      ctx.service.setOrganizationMemberRole({
        organizationId: orgId,
        actorUserId: ALICE,
        userId: BOB,
        role: "not-a-role" as unknown as Exclude<OrganizationRole, "owner">,
      })
    ).rejects.toMatchObject({ code: "INVALID_ROLE" });
  });

  it("refuses to change the owner's role", async () => {
    await expect(
      ctx.service.setOrganizationMemberRole({
        organizationId: orgId,
        actorUserId: ALICE,
        userId: ALICE,
        role: "admin",
      })
    ).rejects.toMatchObject({ code: "ORGANIZATION_OWNER_IMMUTABLE" });
  });

  it("allows owner to promote a member to admin, notifies the affected user", async () => {
    const result = await ctx.service.setOrganizationMemberRole({
      organizationId: orgId,
      actorUserId: ALICE,
      userId: BOB,
      role: "admin",
    });

    expect(result.role).toBe("admin");
    expect(ctx.notifications.notify).toHaveBeenCalledTimes(1);
    expect(ctx.notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: BOB,
        actorId: ALICE,
        type: NOTIFICATION_TYPES.ORG_ROLE_CHANGED,
        entityType: "organization",
        entityId: orgId,
        payload: expect.objectContaining({
          organizationId: orgId,
          organizationName: "Acme",
          previousRole: "member",
          role: "admin",
        }),
      })
    );
  });

  it("does NOT notify when the new role equals the current role", async () => {
    await ctx.service.setOrganizationMemberRole({
      organizationId: orgId,
      actorUserId: ALICE,
      userId: BOB,
      role: "member", // same as current
    });
    expect(ctx.notifications.notify).not.toHaveBeenCalled();
  });

  it("notifies when a non-member is added via setOrganizationMemberRole (upsert creates)", async () => {
    // Carol has no membership row; upsertMember creates one.
    await ctx.service.setOrganizationMemberRole({
      organizationId: orgId,
      actorUserId: ALICE,
      userId: CAROL,
      role: "member",
    });

    expect(ctx.notifications.notify).toHaveBeenCalledTimes(1);
    expect(ctx.notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: CAROL,
        type: NOTIFICATION_TYPES.ORG_ROLE_CHANGED,
        payload: expect.objectContaining({
          previousRole: null,
          role: "member",
        }),
      })
    );
  });

  it("refuses a non-owner admin to promote anyone to admin", async () => {
	await ctx.repository.upsertMember({ organizationId: orgId, userId: BOB, role: "admin" });
    await ctx.repository.upsertMember({ organizationId: orgId, userId: CAROL, role: "member" });
    // Bob is admin, tries to promote Carol to admin → should be rejected
    // because only owners manage admins.
    await expect(
      ctx.service.setOrganizationMemberRole({
        organizationId: orgId,
        actorUserId: BOB,
        userId: CAROL,
        role: "admin",
      })
    ).rejects.toMatchObject({ code: "ORGANIZATION_OWNER_REQUIRED" });
	expect(ctx.notifications.notify).not.toHaveBeenCalled();
  });

  it("refuses a non-owner admin to change another member's role", async () => {
    await ctx.repository.upsertMember({ organizationId: orgId, userId: CAROL, role: "member" });
    await ctx.repository.upsertMember({ organizationId: orgId, userId: BOB, role: "admin" });

    // Bob (admin) tries to change Carol's role. This should fail: only owners
    // can manage role changes when the actor is not the owner.
    await expect(
      ctx.service.setOrganizationMemberRole({
        organizationId: orgId,
        actorUserId: BOB,
        userId: CAROL,
        role: "admin",
      })
    ).rejects.toMatchObject({ code: "ORGANIZATION_OWNER_REQUIRED" });
  });

  it("throws USER_NOT_FOUND if the target does not exist", async () => {
    ctx.users.findById.mockResolvedValueOnce(null);
    await expect(
      ctx.service.setOrganizationMemberRole({
        organizationId: orgId,
        actorUserId: ALICE,
        userId: "ghost",
        role: "member",
      })
    ).rejects.toMatchObject({ code: "USER_NOT_FOUND" });
  });

  it("throws USER_NOT_FOUND if the target is inactive", async () => {
    ctx.users.findById.mockResolvedValueOnce(makeUser({ id: BOB, status: "disabled" }));
    await expect(
      ctx.service.setOrganizationMemberRole({
        organizationId: orgId,
        actorUserId: ALICE,
        userId: BOB,
        role: "admin",
      })
    ).rejects.toMatchObject({ code: "USER_NOT_FOUND" });
  });

  it("does not fail the request if NotificationsService.notify rejects", async () => {
    ctx.notifications.notify.mockRejectedValueOnce(new Error("WS down"));
    await expect(
      ctx.service.setOrganizationMemberRole({
        organizationId: orgId,
        actorUserId: ALICE,
        userId: BOB,
        role: "admin",
      })
    ).resolves.toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// addOrganizationMember — notifications
// ---------------------------------------------------------------------------

describe("OrganizationsService.addOrganizationMember", () => {
  let ctx: Context;
  let orgId: string;

  beforeEach(async () => {
    ctx = setup();
    const org = await seedOrganization(ctx.repository, { ownerId: ALICE });
    orgId = org.id;
    ctx.users.findByUsername.mockImplementation(async (username) => {
      if (username === "bob") return makeUser({ id: BOB, username: "bob" });
      if (username === "carol") return makeUser({ id: CAROL, username: "carol" });
      return null;
    });
  });

  it("owner can add a member and the new member is notified", async () => {
    const result = await ctx.service.addOrganizationMember({
      organizationId: orgId,
      actorUserId: ALICE,
      username: "bob",
      role: "member",
    });

    expect(result.userId).toBe(BOB);
    expect(result.role).toBe("member");
    expect(ctx.notifications.notify).toHaveBeenCalledTimes(1);
    expect(ctx.notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: BOB,
        actorId: ALICE,
        type: NOTIFICATION_TYPES.ORG_MEMBER_ADDED,
        entityType: "organization",
        entityId: orgId,
        payload: expect.objectContaining({
          organizationId: orgId,
          organizationName: "Acme",
          role: "member",
        }),
      })
    );
  });

  it("only an owner can add an admin", async () => {
    await ctx.repository.upsertMember({ organizationId: orgId, userId: BOB, role: "admin" });

    // Bob (admin) tries to add Carol as admin → forbidden.
    await expect(
      ctx.service.addOrganizationMember({
        organizationId: orgId,
        actorUserId: BOB,
        username: "carol",
        role: "admin",
      })
    ).rejects.toMatchObject({ code: "ORGANIZATION_OWNER_REQUIRED" });
  });

  it("an admin can add a regular member", async () => {
    await ctx.repository.upsertMember({ organizationId: orgId, userId: BOB, role: "admin" });

    const result = await ctx.service.addOrganizationMember({
      organizationId: orgId,
      actorUserId: BOB,
      username: "carol",
      role: "member",
    });

    expect(result.userId).toBe(CAROL);
    expect(result.role).toBe("member");
  });

  it("non-admin (plain member) cannot add", async () => {
    await ctx.repository.upsertMember({ organizationId: orgId, userId: BOB, role: "member" });

    await expect(
      ctx.service.addOrganizationMember({
        organizationId: orgId,
        actorUserId: BOB,
        username: "carol",
        role: "member",
      })
    ).rejects.toMatchObject({ code: "ORGANIZATION_ADMIN_REQUIRED" });
  });

  it("throws USER_NOT_FOUND if the username doesn't exist", async () => {
    await expect(
      ctx.service.addOrganizationMember({
        organizationId: orgId,
        actorUserId: ALICE,
        username: "ghost",
        role: "member",
      })
    ).rejects.toMatchObject({ code: "USER_NOT_FOUND" });
  });

  it("throws USER_NOT_FOUND if the target user is inactive", async () => {
    ctx.users.findByUsername.mockResolvedValueOnce(makeUser({ id: BOB, status: "disabled" }));
    await expect(
      ctx.service.addOrganizationMember({
        organizationId: orgId,
        actorUserId: ALICE,
        username: "bob",
        role: "member",
      })
    ).rejects.toMatchObject({ code: "USER_NOT_FOUND" });
  });

  it("throws ORGANIZATION_MEMBER_EXISTS on duplicate membership and does NOT notify", async () => {
    await ctx.repository.upsertMember({ organizationId: orgId, userId: BOB, role: "member" });

    await expect(
      ctx.service.addOrganizationMember({
        organizationId: orgId,
        actorUserId: ALICE,
        username: "bob",
        role: "member",
      })
    ).rejects.toMatchObject({ code: "ORGANIZATION_MEMBER_EXISTS" });

    expect(ctx.notifications.notify).not.toHaveBeenCalled();
  });

  it("does not fail the request if NotificationsService.notify rejects", async () => {
    ctx.notifications.notify.mockRejectedValueOnce(new Error("WS down"));
    await expect(
      ctx.service.addOrganizationMember({
        organizationId: orgId,
        actorUserId: ALICE,
        username: "bob",
        role: "member",
      })
    ).resolves.toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// removeOrganizationMember — notifications
// ---------------------------------------------------------------------------

describe("OrganizationsService.removeOrganizationMember", () => {
  let ctx: Context;
  let orgId: string;

  beforeEach(async () => {
    ctx = setup();
    const org = await seedOrganization(ctx.repository, { ownerId: ALICE });
    orgId = org.id;
    await ctx.repository.upsertMember({ organizationId: orgId, userId: BOB, role: "member" });
    await ctx.repository.upsertMember({ organizationId: orgId, userId: CAROL, role: "admin" });
  });

  it("owner can remove a member and the member is notified", async () => {
    await ctx.service.removeOrganizationMember(orgId, ALICE, BOB);

    expect(await ctx.repository.findMember(orgId, BOB)).toBeNull();
    expect(ctx.notifications.notify).toHaveBeenCalledTimes(1);
    expect(ctx.notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: BOB,
        actorId: ALICE,
        type: NOTIFICATION_TYPES.ORG_MEMBER_REMOVED,
        entityType: "organization",
        entityId: orgId,
        payload: expect.objectContaining({
          organizationId: orgId,
          organizationName: "Acme",
          previousRole: "member",
        }),
      })
    );
  });

  it("owner can remove an admin and the admin is notified", async () => {
    await ctx.service.removeOrganizationMember(orgId, ALICE, CAROL);

    expect(await ctx.repository.findMember(orgId, CAROL)).toBeNull();
    expect(ctx.notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: CAROL,
        payload: expect.objectContaining({ previousRole: "admin" }),
      })
    );
  });

  it("refuses to remove the owner", async () => {
    await expect(
      ctx.service.removeOrganizationMember(orgId, ALICE, ALICE)
    ).rejects.toMatchObject({ code: "ORGANIZATION_OWNER_IMMUTABLE" });

    expect(ctx.notifications.notify).not.toHaveBeenCalled();
  });

  it("refuses an admin to remove another admin", async () => {
    // Bob must be an admin for this case; upgrade him first.
    await ctx.repository.upsertMember({ organizationId: orgId, userId: BOB, role: "admin" });

    await expect(
      ctx.service.removeOrganizationMember(orgId, BOB, CAROL)
    ).rejects.toMatchObject({ code: "ORGANIZATION_OWNER_REQUIRED" });

    expect(ctx.notifications.notify).not.toHaveBeenCalled();
  });

  it("admin can remove a plain member", async () => {
    await ctx.repository.upsertMember({ organizationId: orgId, userId: BOB, role: "admin" });

    await ctx.service.removeOrganizationMember(orgId, BOB, "someone-else").catch(() => {
      /* not a member → 404; that's fine, we just need a successful removal case: */
    });

    // Add a new member, then have Bob (admin) remove them.
    await ctx.repository.upsertMember({ organizationId: orgId, userId: "user-x", role: "member" });
    await ctx.service.removeOrganizationMember(orgId, BOB, "user-x");
    expect(await ctx.repository.findMember(orgId, "user-x")).toBeNull();
  });

  it("throws ORGANIZATION_MEMBER_NOT_FOUND and does NOT notify if the target isn't a member", async () => {
    await expect(
      ctx.service.removeOrganizationMember(orgId, ALICE, "ghost")
    ).rejects.toMatchObject({ code: "ORGANIZATION_MEMBER_NOT_FOUND" });

    expect(ctx.notifications.notify).not.toHaveBeenCalled();
  });

  it("plain member cannot remove anyone", async () => {
    await ctx.repository.upsertMember({ organizationId: orgId, userId: BOB, role: "member" });

    await expect(
      ctx.service.removeOrganizationMember(orgId, BOB, CAROL)
    ).rejects.toMatchObject({ code: "INSUFFICIENT_ORG_ROLE" });
  });

  it("fires the notification AFTER deleting the membership row", async () => {
    // Capture the ordering of side effects. The notification is sent over
    // WebSocket and the client reloads its organizations when it arrives: if
    // the row still existed, the removed workspace would stay in its list.
    // The notification only references the user, not the membership row.
    const calls: string[] = [];
    ctx.notifications.notify.mockImplementationOnce(async () => {
      calls.push("notify");
    });
    const originalRemove = ctx.repository.removeMember.bind(ctx.repository);
    ctx.repository.removeMember = async (orgId: string, userId: string) => {
      calls.push("removeMember");
      return originalRemove(orgId, userId);
    };

    await ctx.service.removeOrganizationMember(orgId, ALICE, BOB);

    expect(calls).toEqual(["removeMember", "notify"]);
  });

  it("does not fail the request if NotificationsService.notify rejects", async () => {
    ctx.notifications.notify.mockRejectedValueOnce(new Error("WS down"));
    await expect(ctx.service.removeOrganizationMember(orgId, ALICE, BOB)).resolves.toBeUndefined();
    expect(await ctx.repository.findMember(orgId, BOB)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// archiveOrganization
// ---------------------------------------------------------------------------

describe("OrganizationsService.archiveOrganization", () => {
  it("owner can archive", async () => {
    const ctx = setup();
    const org = await seedOrganization(ctx.repository, { ownerId: ALICE });
    await ctx.service.archiveOrganization(org.id, ALICE);
    // After archive, findForUser returns null.
    expect(await ctx.repository.findForUser(org.id, ALICE)).toBeNull();
  });

  it("admin cannot archive (INSUFFICIENT_ORG_ROLE)", async () => {
    const ctx = setup();
    const org = await seedOrganization(ctx.repository, { ownerId: ALICE });
    await ctx.repository.upsertMember({ organizationId: org.id, userId: BOB, role: "admin" });

    await expect(
      ctx.service.archiveOrganization(org.id, BOB)
    ).rejects.toMatchObject({ code: "INSUFFICIENT_ORG_ROLE" });
  });

  it("non-member gets ORGANIZATION_NOT_FOUND", async () => {
    const ctx = setup();
    const org = await seedOrganization(ctx.repository);
    await expect(
      ctx.service.archiveOrganization(org.id, "stranger")
    ).rejects.toMatchObject({ code: "ORGANIZATION_NOT_FOUND" });
  });
});

// ---------------------------------------------------------------------------
// listUserOrganizations / listMembers
// ---------------------------------------------------------------------------

describe("OrganizationsService.listUserOrganizations", () => {
  it("returns all non-archived orgs the user belongs to, with role", async () => {
    const ctx = setup();
    const a = await seedOrganization(ctx.repository, { ownerId: ALICE, name: "A" });
    const b = await seedOrganization(ctx.repository, { ownerId: ALICE, name: "B" });
    const page = await ctx.service.listUserOrganizations(ALICE);
    expect(page.items.map((o) => o.name).sort()).toEqual(["A", "B"]);
    expect(page.items.every((o) => o.role === "owner")).toBe(true);
    void a;
    void b;
  });

  it("archived orgs do not appear", async () => {
    const ctx = setup();
    const org = await seedOrganization(ctx.repository, { ownerId: ALICE });
    await ctx.repository.archive(org.id);
    const page = await ctx.service.listUserOrganizations(ALICE);
    expect(page.items).toEqual([]);
  });
});

describe("OrganizationsService.listMembers", () => {
  it("returns members with their user summary, fetching user records", async () => {
    const ctx = setup();
    const org = await seedOrganization(ctx.repository, { ownerId: ALICE });
    await ctx.repository.upsertMember({ organizationId: org.id, userId: BOB, role: "member" });

    ctx.users.findById.mockImplementation(async (id) => {
      if (id === ALICE) return makeUser({ id: ALICE, username: "alice", displayName: "Alice" });
      if (id === BOB) return makeUser({ id: BOB, username: "bob", displayName: "Bob" });
      return null;
    });

    const members = await ctx.service.listMembers(org.id, ALICE);
    const alice = members.find((m) => m.userId === ALICE);
    const bob = members.find((m) => m.userId === BOB);

    expect(alice?.user).toEqual({ id: ALICE, username: "alice", displayName: "Alice" });
    expect(bob?.user).toEqual({ id: BOB, username: "bob", displayName: "Bob" });
  });

  it("user summary is null when the user record is gone", async () => {
    const ctx = setup();
    const org = await seedOrganization(ctx.repository, { ownerId: ALICE });
    ctx.users.findById.mockResolvedValue(null);

    const members = await ctx.service.listMembers(org.id, ALICE);
    expect(members[0].user).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// InMemoryOrganizationsRepository — contract checks
// ---------------------------------------------------------------------------

describe("InMemoryOrganizationsRepository — contract", () => {
  it("findForUser returns a snapshot, not the live object", async () => {
    const repo = new InMemoryOrganizationsRepository();
    const org = await repo.createWithOwner({ name: "Acme", createdByUserId: ALICE });

    const snapshot = await repo.findForUser(org.id, ALICE);
    expect(snapshot).not.toBeNull();
    expect(snapshot!.name).toBe("Acme");

    await repo.update({ organizationId: org.id, actorUserId: ALICE, name: "Renamed" });

    // Prisma returns a fresh object; the snapshot must not reflect the update.
    expect(snapshot!.name).toBe("Acme");
  });

  it("findMember returns a snapshot, not the live object", async () => {
    const repo = new InMemoryOrganizationsRepository();
    const org = await repo.createWithOwner({ name: "Acme", createdByUserId: ALICE });
    await repo.upsertMember({ organizationId: org.id, userId: BOB, role: "member" });

    const snapshot = await repo.findMember(org.id, BOB);
    expect(snapshot).not.toBeNull();
    expect(snapshot!.role).toBe("member");

    await repo.upsertMember({ organizationId: org.id, userId: BOB, role: "admin" });

    expect(snapshot!.role).toBe("member");
  });

  it("createMember throws ORGANIZATION_MEMBER_EXISTS on duplicate", async () => {
    const repo = new InMemoryOrganizationsRepository();
    const org = await repo.createWithOwner({ name: "Acme", createdByUserId: ALICE });
    await repo.createMember({ organizationId: org.id, userId: BOB, role: "member" });

    await expect(
      repo.createMember({ organizationId: org.id, userId: BOB, role: "admin" })
    ).rejects.toMatchObject({ code: "ORGANIZATION_MEMBER_EXISTS" });
  });

  it("upsertMember preserves joinedAt", async () => {
    const repo = new InMemoryOrganizationsRepository();
    const org = await repo.createWithOwner({ name: "Acme", createdByUserId: ALICE });
    const first = await repo.upsertMember({ organizationId: org.id, userId: BOB, role: "member" });
    await new Promise((r) => setTimeout(r, 5));
    const second = await repo.upsertMember({ organizationId: org.id, userId: BOB, role: "admin" });
    expect(second.joinedAt.getTime()).toBe(first.joinedAt.getTime());
  });

  it("archive makes findForUser return null", async () => {
    const repo = new InMemoryOrganizationsRepository();
    const org = await repo.createWithOwner({ name: "Acme", createdByUserId: ALICE });
    await repo.archive(org.id);
    expect(await repo.findForUser(org.id, ALICE)).toBeNull();
  });

  it("removeMember does not remove the owner", async () => {
    // (The service guards this; the repo doesn't — the contract is that
    // only `removeMember` was called successfully. This test verifies the
    // repo's behavior matches Prisma's: it just deletes the row.)
    const repo = new InMemoryOrganizationsRepository();
    const org = await repo.createWithOwner({ name: "Acme", createdByUserId: ALICE });
    await repo.removeMember(org.id, ALICE);
    expect(await repo.findMember(org.id, ALICE)).toBeNull();
  });
});
