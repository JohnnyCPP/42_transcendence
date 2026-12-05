import { ApiKeysService } from "../modules/apiKeys/apiKeys.service.js";
import { AuthenticationService } from "../modules/authentication/authentication.service.js";
import { BoardsService } from "../modules/boards/boards.service.js";
import { CardsService } from "../modules/cards/cards.service.js";
import { CommentsService } from "../modules/comments/comments.service.js";
import { FriendsService } from "../modules/friends/friends.service.js";
import { LabelsService } from "../modules/labels/labels.service.js";
import { ListsService } from "../modules/lists/lists.service.js";
import { NotificationsService } from "../modules/notifications/notifications.service.js";
import { OrganizationsService } from "../modules/organizations/organizations.service.js";
import { PublicApiService } from "../modules/publicApi/publicApi.service.js";
import { RecoveryCodesService } from "../modules/twoFactor/recoveryCodes.service.js";
import { ScryptPasswordHasher } from "../shared/crypto/passwordHasher.js";
import { SecretBox } from "../shared/crypto/encryption.js";
import { securityConfig } from "../config/security.js";
import { SessionsService } from "../modules/sessions/sessions.service.js";
import { TotpService } from "../modules/twoFactor/totp.service.js";
import { TwoFactorService } from "../modules/twoFactor/twoFactor.service.js";
import { UsersService } from "../modules/users/users.service.js";
import { noopBoardEvents } from "../ws/boardEvents.js";
import { noopPresenceService, type PresenceService } from "../ws/presenceService.js";
import { WebSocketNotificationDispatcher } from "../ws/notificationRooms.js";
import { WebSocketOrganizationEvents } from "../ws/organizationEvents.js";
import type { BoardEventPublisher } from "../ws/boardEvents.js";
import type { Repositories } from "./createRepositories.js";

export	type	Services = 
{
	apiKeysService: ApiKeysService;
	authenticationService: AuthenticationService;
	boardsService: BoardsService;
	cardsService: CardsService;
	commentsService: CommentsService;
	friendsService: FriendsService;
	labelsService: LabelsService;
	listsService: ListsService;
	notificationsService: NotificationsService;
	organizationsService: OrganizationsService;
	publicApiService: PublicApiService;
	recoveryCodesService: RecoveryCodesService;
	sessionsService: SessionsService;
	totpService: TotpService;
	twoFactorService: TwoFactorService;
	usersService: UsersService;
};

export	function	createServices(repositories: Repositories,
								   boardEvents: BoardEventPublisher = noopBoardEvents,
								   presence: PresenceService = noopPresenceService, 
								   logError: (error: unknown, context: string) => void = () => {}): Services
{
	let	apiKeysService;
	let	authenticationService;
	let	boardsService;
	let	cardsService;
	let	commentsService;
	let	friendsService;
	let	labelsService;
	let	listsService;
	let	notificationDispatcher;
	let	notificationsService;
	let	organizationsService;
	let	publicApiService;
	let	recoveryCodesService;
	let	sessionsService;
	let	totpService;
	let	twoFactorService;
	let	usersService;

	apiKeysService = new ApiKeysService(repositories.apiKeysRepository);
	usersService = new UsersService(repositories.usersRepository, presence);
	sessionsService = new SessionsService(repositories.sessionsRepository, usersService);
	totpService = new TotpService(new SecretBox(securityConfig.totpEncryptionKeyBase64));
	recoveryCodesService = new RecoveryCodesService(repositories.twoFactorRepository);
	twoFactorService = new TwoFactorService(repositories.twoFactorRepository, 
											usersService,
											totpService, 
											recoveryCodesService);
	authenticationService = new AuthenticationService(usersService, 
								  repositories.authenticationRepository, 
								  repositories.registrationRepository,
								  new ScryptPasswordHasher(), 
								  sessionsService,
								  twoFactorService);
	notificationDispatcher = new WebSocketNotificationDispatcher(presence);
	notificationsService = new NotificationsService(repositories.notificationsRepository, notificationDispatcher, logError);
	organizationsService = new OrganizationsService(repositories.organizationsRepository, usersService, notificationsService);
	boardsService = new BoardsService(repositories.boardsRepository, organizationsService, notificationsService, boardEvents,
		new WebSocketOrganizationEvents(repositories.organizationsRepository, presence,
			(error) => logError(error, "organization events")));
	listsService = new ListsService(repositories.listsRepository, boardsService, boardEvents);
	cardsService = new CardsService(repositories.cardsRepository, listsService, boardEvents, notificationsService);
	labelsService = new LabelsService(repositories.labelsRepository, boardsService, cardsService, boardEvents);
	commentsService = new CommentsService(repositories.commentsRepository, cardsService, notificationsService);
	friendsService = new FriendsService(repositories.friendsRepository, usersService, presence);
	publicApiService = new PublicApiService(boardsService, listsService, cardsService);
	return {

		apiKeysService,
		authenticationService,
		boardsService,
		cardsService,
		commentsService,
		friendsService,
		labelsService,
		listsService,
		notificationsService,
		organizationsService,
		publicApiService,
		recoveryCodesService,
		sessionsService,
		totpService,
		twoFactorService,
		usersService
	};
}
