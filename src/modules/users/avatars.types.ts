import { z } from "zod";

export	const	getAvatarDocs = {

	tags: ["Avatars"],

	summary: "Get avatar of the current user",

	description:
		"Returns the avatar of the current user.",

	querystring: z.object({
		filename: z.string().min(1)
			.describe("The filename to look for.")
	}),

	response: {
		200: z.object().describe("The avatar of the current user.")
	}
} as const;

export	const	replaceAvatarDocs = {

	tags: ["Avatars"],

	summary: "Change avatar of the current user",

	description:
		"Accepts a file and changes the avatar of the current user.",

	response: {
		201: z.string().describe("The avatar url.")
	}
} as const;

export	const	deleteAvatarDocs = {

	tags: ["Avatars"],

	summary: "Delete avatar of the current user",

	description:
		"Deletes the avatar of the current user.",

	response: {
		204: z.object().describe("The avatar was deleted.")	
	}
} as const;
