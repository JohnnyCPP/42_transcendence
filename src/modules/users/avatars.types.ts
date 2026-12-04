import { z } from "zod";

export	const	getAvatarDocs = {

	tags: ["Avatars"],

	summary: "Get an avatar image",

	description:
		"Returns an avatar image by filename.",

	params: z.object({
		filename: z.string().min(1)
			.describe("The filename to look for.")
	})
} as const;

export	const	replaceAvatarDocs = {

	tags: ["Avatars"],

	summary: "Change avatar of the current user",

	description:
		"Accepts a file and changes the avatar of the current user.",

	response: {
		201: z.object({ avatarUrl: z.string() }).describe("The new avatar URL.")
	}
} as const;

export	const	deleteAvatarDocs = {

	tags: ["Avatars"],

	summary: "Delete avatar of the current user",

	description:
		"Deletes the avatar of the current user."
} as const;
