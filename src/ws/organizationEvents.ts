/**
 * Avisos en tiempo real a todos los miembros de una organización (workspace).
 *
 * Cuando cambia la lista de tableros (crear, renombrar o borrar uno), cada
 * miembro conectado recibe `organization:boards:changed` en su socket de
 * usuario y su frontend recarga la lista por REST. El mensaje no lleva el
 * tablero: el REST ya aplica los permisos de cada uno.
 *
 * BoardsService solo conoce la interfaz; noopOrganizationEvents no hace nada
 * (tests o servidor sin WebSockets).
 */
import type { OrganizationsRepository } from "../modules/organizations/organizations.repository.js";
import type { PresenceService } from "./presenceService.js";

export	interface	OrganizationEventPublisher
{
	boardsChanged(organizationId: string, actorUserId: string): void;
}

export	type	OrganizationBoardsChangedMessage = {
	type: "organization:boards:changed";
	organizationId: string;
	actorUserId: string;
	timestamp: string;
};

export	class	WebSocketOrganizationEvents implements OrganizationEventPublisher
{
	constructor(private readonly organizations: Pick<OrganizationsRepository, "listMembers">,
				private readonly presence: Pick<PresenceService, "sendToUser">,
				private readonly logError: (error: unknown) => void)
	{}

	// No espera: el cambio ya está guardado y un fallo al avisar no debe
	// cambiar la respuesta HTTP.
	boardsChanged(organizationId: string, actorUserId: string): void
	{
		const	message: OrganizationBoardsChangedMessage = {
			type: "organization:boards:changed",
			organizationId,
			actorUserId,
			timestamp: new Date().toISOString()
		};

		void this.organizations.listMembers(organizationId)
			.then((members) => {
				for (const member of members)
					this.presence.sendToUser(member.userId, message);
			})
			.catch(this.logError);
	}
}

export	const	noopOrganizationEvents: OrganizationEventPublisher = { boardsChanged: () => {} };
