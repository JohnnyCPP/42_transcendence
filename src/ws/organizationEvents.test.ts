import { describe, it, expect, vi } from "vitest";
import { WebSocketOrganizationEvents } from "./organizationEvents.js";

const	flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("WebSocketOrganizationEvents", () =>
{
	it("sends organization:boards:changed to every member of the organization", async () =>
	{
		const	listMembers = vi.fn().mockResolvedValue([{ userId: "a" }, { userId: "b" }]);
		const	sendToUser = vi.fn();
		const	events = new WebSocketOrganizationEvents({ listMembers } as never, { sendToUser }, vi.fn());

		events.boardsChanged("org-1", "a");
		await flush();

		expect(listMembers).toHaveBeenCalledWith("org-1");
		expect(sendToUser.mock.calls.map(([userId]) => userId)).toEqual(["a", "b"]);
		expect(sendToUser.mock.calls[0][1]).toMatchObject({
			type: "organization:boards:changed",
			organizationId: "org-1",
			actorUserId: "a",
		});
	});

	it("a failure listing members is logged, never thrown", async () =>
	{
		const	error = new Error("db down");
		const	logError = vi.fn();
		const	events = new WebSocketOrganizationEvents(
			{ listMembers: vi.fn().mockRejectedValue(error) } as never, { sendToUser: vi.fn() }, logError);

		expect(() => events.boardsChanged("org-1", "a")).not.toThrow();
		await flush();

		expect(logError).toHaveBeenCalledWith(error);
	});
});
