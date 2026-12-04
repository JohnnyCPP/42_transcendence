import { badRequest, unauthorized } from "../../shared/errors/httpErrors.js";
import { passwordPolicyMessage, passwordSchema } from "./passwordPolicy.js";
import { createRandomToken } from "../../shared/crypto/createRandomToken.js";
import { hashToken } from "../../shared/crypto/hashToken.js";
import { InMemoryRateLimiter, getRateLimitKey } from "../../shared/http/rateLimit.js";
import { securityConfig } from "../../config/security.js";
import type { AuthenticationRepository } from "./authentication.repository.js";
import type { LoginResult } from "./authentication.types.js";
import type { PasswordHasher } from "../../shared/crypto/passwordHasher.js";
import type { RegistrationRepository } from "./registration.repository.js";
import type { SessionsService } from "../sessions/sessions.service.js";
import type { TwoFactorService } from "../twoFactor/twoFactor.service.js";
import type { UsersService } from "../users/users.service.js";

export	class	AuthenticationService
{
	private	readonly	registrationLimiter = new InMemoryRateLimiter(5, 15 * 60 * 1000);
	private	readonly	passwordIdentityLimiter = new InMemoryRateLimiter(5, 15 * 60 * 1000);
	private	readonly	passwordIpLimiter = new InMemoryRateLimiter(30, 15 * 60 * 1000);
	private	readonly	secondFactorChallengeLimiter = new InMemoryRateLimiter(5, 5 * 60 * 1000);
	private	readonly	secondFactorIpLimiter = new InMemoryRateLimiter(30, 5 * 60 * 1000);
	private	readonly	reauthenticationLimiter = new InMemoryRateLimiter(5, 15 * 60 * 1000);

	constructor(private readonly usersService: UsersService,
				private readonly authenticationRepository: AuthenticationRepository,
				private readonly registrationRepository: RegistrationRepository,
				private readonly passwordHasher: PasswordHasher,
				private readonly sessionsService: SessionsService,
				private readonly twoFactorService: TwoFactorService) {}

	async	register(input: {

		username: string;
		email: string;
		password: string;
		ipAddress?: string | null;
		userAgent?: string | null; }): Promise<LoginResult>
	{
		if (!passwordSchema.safeParse(input.password).success)
			throw badRequest(passwordPolicyMessage);
		this.registrationLimiter.consume(getRateLimitKey("register-ip", input.ipAddress));
		const	passwordHash = await this.passwordHasher.hash(input.password);
		const	user = await this.registrationRepository.createUserWithCredential({

			username: input.username,
			email: input.email,
			passwordHash,
			passwordUpdatedAt: new Date()
		});
		const	createdSession = await this.sessionsService.createSession({

			userId: user.id,
			ipAddress: input.ipAddress,
			userAgent: input.userAgent
		});
		return {
			status: "authenticated",
			user,
			sessionToken: createdSession.token,
			sessionExpiresAt: createdSession.session.expiresAt
		};
	}

	async	login(input: { email: string;
		password: string;
		ipAddress?: string | null;
		userAgent?: string | null; }): Promise<LoginResult>
	{
		const identity = input.email.trim().toLowerCase();
		const	identityKey = getRateLimitKey("login-identity", input.ipAddress, identity);
		const	ipKey = getRateLimitKey("login-ip", input.ipAddress);

		this.passwordIdentityLimiter.assertAllowed(identityKey);
		this.passwordIpLimiter.assertAllowed(ipKey);
		const user = await this.usersService.findByEmail(identity);
		if (!user || user.status !== "active")
		{
			this.passwordIdentityLimiter.recordFailure(identityKey);
			this.passwordIpLimiter.recordFailure(ipKey);
			throw unauthorized("Invalid credentials");
		}
		const	credential = await this.authenticationRepository.findPasswordCredential(user.id);
		if (!credential || !(await this.passwordHasher.verify(credential.passwordHash, input.password)))
		{
			this.passwordIdentityLimiter.recordFailure(identityKey);
			this.passwordIpLimiter.recordFailure(ipKey);
			throw unauthorized("Invalid credentials");
		}
		this.passwordIdentityLimiter.reset(identityKey);
		return this.completeTrustedLogin({

			userId: user.id,
			ipAddress: input.ipAddress,
			userAgent: input.userAgent
		});
	}

	async	completeTrustedLogin(input: {

		userId: string;
		ipAddress?: string | null;
		userAgent?: string | null; }): Promise<LoginResult>
	{
		const	user = await this.usersService.findById(input.userId);

		if (!user || user.status !== "active")
			throw unauthorized();
		if (await this.twoFactorService.isEnabled(user.id))
		{
			const	challengeToken = createRandomToken(32);
			const	challenge = await this.authenticationRepository.createLoginChallenge({

				userId: user.id,
				tokenHash: hashToken(challengeToken),
				expiresAt: new Date(Date.now() + securityConfig.loginChallengeTtlMs),
				ipAddress: input.ipAddress ?? null,
				userAgent: input.userAgent ?? null
			});
			return {
				status: "requires_2fa",
				challengeToken,
				expiresAt: challenge.expiresAt
			};
		}
		const	createdSession = await this.sessionsService.createSession({

			userId: user.id,
			ipAddress: input.ipAddress,
			userAgent: input.userAgent
		});
		return {
			status: "authenticated",
			user,
			sessionToken: createdSession.token,
			sessionExpiresAt: createdSession.session.expiresAt
		};
	}

	async	completeTwoFactorLogin(input: {

		challengeToken: string;
		code: string;
		method: "totp" | "recovery_code";
		ipAddress?: string | null;
		userAgent?: string | null; }): Promise<LoginResult>
	{
		const	challengeKey = getRateLimitKey("2fa-challenge", input.challengeToken);
		const	ipKey = getRateLimitKey("2fa-ip", input.ipAddress);

		this.secondFactorChallengeLimiter.assertAllowed(challengeKey);
		this.secondFactorIpLimiter.assertAllowed(ipKey);
		const	challenge = await this.authenticationRepository.findLoginChallengeByTokenHash(hashToken(input.challengeToken));
		if (!challenge || challenge.consumedAt || challenge.expiresAt <= new Date())
		{
			this.secondFactorChallengeLimiter.recordFailure(challengeKey);
			this.secondFactorIpLimiter.recordFailure(ipKey);
			throw unauthorized("Invalid or expired login challenge");
		}
		const	ok = input.method === "totp" ? await this.twoFactorService.verifyTotp(challenge.userId, input.code)
											 : await this.twoFactorService.consumeRecoveryCode(challenge.userId, input.code);
		if (!ok)
		{
			this.secondFactorChallengeLimiter.recordFailure(challengeKey);
			this.secondFactorIpLimiter.recordFailure(ipKey);
			throw unauthorized("Invalid second factor");
		}
		// Compare-and-set: only one concurrent request can claim this challenge.
		if (!(await this.authenticationRepository.claimLoginChallenge(challenge.id, new Date())))
			throw unauthorized("Invalid or expired login challenge");
		this.secondFactorChallengeLimiter.reset(challengeKey);
		const	user = await this.usersService.findById(challenge.userId);
		if (!user || user.status !== "active")
			throw unauthorized();
		const	createdSession = await this.sessionsService.createSession({

			userId: user.id,
			ipAddress: input.ipAddress,
			userAgent: input.userAgent
		});
		return {
			status: "authenticated",
			user,
			sessionToken: createdSession.token,
			sessionExpiresAt: createdSession.session.expiresAt
		};
	}

	async	reauthenticate(input: {

		userId: string;
		password: string;
		sessionId: string;
		secondFactorCode?: string;
		secondFactorMethod?: "totp" | "recovery_code"; }): Promise<void>
	{
		const	{ 
			userId, 
			password, 
			sessionId, 
			secondFactorCode, 
			secondFactorMethod 
		} = input;
		const	limiterKey = getRateLimitKey("reauth-session", sessionId);

		this.reauthenticationLimiter.assertAllowed(limiterKey);
		const	credential = await this.authenticationRepository.findPasswordCredential(userId);
		if (!credential || !(await this.passwordHasher.verify(credential.passwordHash, password)))
		{
			this.reauthenticationLimiter.recordFailure(limiterKey);
			throw unauthorized("Invalid credentials");
		}
		if (await this.twoFactorService.isEnabled(userId))
		{
			if (!secondFactorCode || !secondFactorMethod)
			{
				this.reauthenticationLimiter.recordFailure(limiterKey);
				throw unauthorized("Second factor required");
			}
			const	secondFactorOk = secondFactorMethod === "totp" ? await this.twoFactorService.verifyTotp(userId, secondFactorCode)
																   : await this.twoFactorService.consumeRecoveryCode(userId, secondFactorCode);
			if (!secondFactorOk)
			{
				this.reauthenticationLimiter.recordFailure(limiterKey);
				throw unauthorized("Invalid second factor");
			}
		}
		this.reauthenticationLimiter.reset(limiterKey);
		await this.sessionsService.markReauthenticated(sessionId);
	}

	async	changePassword(userId: string, newPassword: string): Promise<void>
	{
		if (!passwordSchema.safeParse(newPassword).success)
			throw badRequest(passwordPolicyMessage);
		await this.authenticationRepository.updatePasswordCredential({

			userId,
			passwordHash: await this.passwordHasher.hash(newPassword),
			passwordUpdatedAt: new Date()
		});
	}
}
