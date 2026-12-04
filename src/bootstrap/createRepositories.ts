import { env } from "../config/env.js";
import { InMemoryCommentsRepository, type CommentsRepository } from "../modules/comments/comments.repository.js";
import { InMemoryFriendsRepository, type FriendsRepository } from "../modules/friends/friends.repository.js";
import { InMemoryApiKeysRepository } from "../modules/apiKeys/apiKeys.repository.js";
import { InMemoryAuthenticationRepository } from "../modules/authentication/authentication.repository.js";
import { InMemoryBoardsRepository } from "../modules/boards/boards.repository.js";
import { InMemoryCardsRepository } from "../modules/cards/cards.repository.js";
import { InMemoryLabelsRepository } from "../modules/labels/labels.repository.js";
import { InMemoryNotificationsRepository } from "../modules/notifications/notifications.repository.js";
import { InMemoryOrganizationsRepository } from "../modules/organizations/organizations.repository.js";
import { InMemoryRegistrationRepository } from "../modules/authentication/registration.repository.js";
import { InMemorySessionsRepository } from "../modules/sessions/sessions.repository.js";
import { InMemoryTwoFactorRepository } from "../modules/twoFactor/twoFactor.repository.js";
import { InMemoryUsersRepository } from "../modules/users/users.repository.js";
import { InMemoryListsRepository } from "../modules/lists/lists.repository.js";
import { PrismaApiKeysRepository } from "../modules/apiKeys/apiKeys.prismaRepository.js";
import { PrismaAuthenticationRepository } from "../modules/authentication/authentication.prismaRepository.js";
import { PrismaBoardsRepository } from "../modules/boards/boards.prismaRepository.js";
import { PrismaCardsRepository } from "../modules/cards/cards.prismaRepository.js";
import { PrismaCommentsRepository } from "../modules/comments/comments.prismaRepository.js";
import { PrismaFriendsRepository } from "../modules/friends/friends.prismaRepository.js";
import { PrismaListsRepository } from "../modules/lists/lists.prismaRepository.js";
import { PrismaLabelsRepository } from "../modules/labels/labels.prismaRepository.js";
import { PrismaNotificationsRepository } from "../modules/notifications/notifications.prismaRepository.js";
import { PrismaOrganizationsRepository } from "../modules/organizations/organizations.prismaRepository.js";
import { PrismaRegistrationRepository } from "../modules/authentication/registration.prismaRepository.js";
import { PrismaSessionsRepository } from "../modules/sessions/sessions.prismaRepository.js";
import { PrismaTwoFactorRepository } from "../modules/twoFactor/twoFactor.prismaRepository.js";
import { PrismaUsersRepository } from "../modules/users/users.prismaRepository.js";
import type { ApiKeysRepository } from "../modules/apiKeys/apiKeys.repository.js";
import type { AuthenticationRepository } from "../modules/authentication/authentication.repository.js";
import type { BoardsRepository } from "../modules/boards/boards.repository.js";
import type { CardsRepository } from "../modules/cards/cards.repository.js";
import type { LabelsRepository } from "../modules/labels/labels.repository.js";
import type { ListsRepository } from "../modules/lists/lists.repository.js";
import type { NotificationsRepository } from "../modules/notifications/notifications.repository.js";
import type { OrganizationsRepository } from "../modules/organizations/organizations.repository.js";
import type { PrismaClient } from "@prisma/client";
import type { RegistrationRepository } from "../modules/authentication/registration.repository.js";
import type { SessionsRepository } from "../modules/sessions/sessions.repository.js";
import type { TwoFactorRepository } from "../modules/twoFactor/twoFactor.repository.js";
import type { UsersRepository } from "../modules/users/users.repository.js";

export	type	Repositories = 
{
	apiKeysRepository: ApiKeysRepository;
	authenticationRepository: AuthenticationRepository;
	boardsRepository: BoardsRepository;
	cardsRepository: CardsRepository;
	commentsRepository: CommentsRepository;
	friendsRepository: FriendsRepository;
	labelsRepository: LabelsRepository;
	listsRepository: ListsRepository;
	notificationsRepository: NotificationsRepository;
	organizationsRepository: OrganizationsRepository;
	registrationRepository: RegistrationRepository;
	sessionsRepository: SessionsRepository;
	twoFactorRepository: TwoFactorRepository;
	usersRepository: UsersRepository;
};

export	function	createRepositories(prismaClient: PrismaClient | null): Repositories
{
	let		apiKeysRepository: ApiKeysRepository;
	let		authenticationRepository: AuthenticationRepository;
	let		boardsRepository: BoardsRepository;
	let		cardsRepository: CardsRepository;
	let		commentsRepository: CommentsRepository;
	let		friendsRepository: FriendsRepository;
	let		labelsRepository: LabelsRepository;
	let		listsRepository: ListsRepository;
	let		notificationsRepository: NotificationsRepository;
	let		organizationsRepository: OrganizationsRepository;
	let		registrationRepository: RegistrationRepository;
	let		sessionsRepository: SessionsRepository;
	let		twoFactorRepository: TwoFactorRepository;
	let		usersRepository: UsersRepository;

	if (env.NODE_ENV == "test")
	{
		apiKeysRepository = new InMemoryApiKeysRepository();
		authenticationRepository = new InMemoryAuthenticationRepository();
		const inMemoryBoardsRepository = new InMemoryBoardsRepository();
		boardsRepository = inMemoryBoardsRepository;
		cardsRepository = new InMemoryCardsRepository();
		commentsRepository = new InMemoryCommentsRepository();
		friendsRepository = new InMemoryFriendsRepository();
		labelsRepository = new InMemoryLabelsRepository();
		listsRepository = new InMemoryListsRepository();
		notificationsRepository = new InMemoryNotificationsRepository();
		organizationsRepository = new InMemoryOrganizationsRepository((organizationId, userId) => inMemoryBoardsRepository.removeUserFromOrganization(organizationId, userId));
		sessionsRepository = new InMemorySessionsRepository();
		twoFactorRepository = new InMemoryTwoFactorRepository();
		usersRepository = new InMemoryUsersRepository();
		registrationRepository = new InMemoryRegistrationRepository(usersRepository, authenticationRepository);
	}
	else
	{
		if (!prismaClient) 
		{
			throw new Error(
				"Prisma client is not available. This is a fatal configuration error: " +
				"the application cannot run in development or production without a database. " +
				"Check DATABASE_URL and run \"prisma generate\"."
			);
		}
		apiKeysRepository = new PrismaApiKeysRepository(prismaClient);
		authenticationRepository = new PrismaAuthenticationRepository(prismaClient);
		boardsRepository = new PrismaBoardsRepository(prismaClient);
		cardsRepository = new PrismaCardsRepository(prismaClient);
		commentsRepository = new PrismaCommentsRepository(prismaClient);
		friendsRepository = new PrismaFriendsRepository(prismaClient);
		labelsRepository = new PrismaLabelsRepository(prismaClient);
		listsRepository = new PrismaListsRepository(prismaClient);
		notificationsRepository = new PrismaNotificationsRepository(prismaClient);
		organizationsRepository = new PrismaOrganizationsRepository(prismaClient);
		registrationRepository = new PrismaRegistrationRepository(prismaClient);
		sessionsRepository = new PrismaSessionsRepository(prismaClient);
		twoFactorRepository = new PrismaTwoFactorRepository(prismaClient);
		usersRepository = new PrismaUsersRepository(prismaClient);
	}
	return {

		apiKeysRepository,
		authenticationRepository,
		boardsRepository,
		cardsRepository,
		commentsRepository,
		friendsRepository,
		labelsRepository,
		listsRepository,
		notificationsRepository,
		organizationsRepository,
		registrationRepository,
		sessionsRepository,
		twoFactorRepository,
		usersRepository
	};
}
