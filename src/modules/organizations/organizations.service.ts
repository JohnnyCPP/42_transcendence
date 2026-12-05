import { badRequest, forbidden, notFound } from '../../shared/errors/httpErrors.js';
import { ORG_ROLE } from '../authorization/roles.js';
import {
  canManageOrganization,
  type OrganizationsRepository
} from './organizations.repository.js';
import { NOTIFICATION_TYPES } from '../notifications/notifications.types.js';
import type { CreateOrganizationInput, Organization, OrganizationWithRole, UpdateOrganizationInput } from './organizations.types.js';
import type { OrganizationMember, OrganizationRole } from './organizations.types.js';
import { defaultPagination, type Page, type PaginationInput } from '../../shared/pagination.js';
import type { UsersService } from '../users/users.service.js';
import type { NotificationsService } from "../notifications/notifications.service.js";

export class OrganizationsService 
{
  constructor(
    private readonly organizationsRepository: OrganizationsRepository,
    private readonly usersService: UsersService,
	private readonly notificationsService: NotificationsService
  ) {}

  createOrganization(input: CreateOrganizationInput): Promise<OrganizationWithRole> 
  {
    return this.organizationsRepository.createWithOwner(input);
  }

  listUserOrganizations(userId: string, pagination: PaginationInput = defaultPagination): Promise<Page<OrganizationWithRole>>
  {
    return this.organizationsRepository.listForUser(userId, pagination);
  }

	listOrganizationIds(userId: string): Promise<string[]>
	{
		return this.organizationsRepository.listOrganizationIds(userId);
	}

  async getOrganizationForUser(organizationId: string, userId: string): Promise<OrganizationWithRole>
   {
    const organization = await this.organizationsRepository.findForUser(organizationId, userId);
    if (!organization) 
      throw notFound('Organization not found', 'ORGANIZATION_NOT_FOUND');
    return organization;
  }

  async updateOrganization(input: UpdateOrganizationInput): Promise<Organization> 
  {
    const member = await this.getOrganizationForUser(input.organizationId, input.actorUserId);
    if (!canManageOrganization(member.role)) 
    {
      throw forbidden('Organization admin role required', 'ORGANIZATION_ADMIN_REQUIRED');
    }
    return this.organizationsRepository.update(input);
  }

	async	setOrganizationMemberRole(input: {
		organizationId: string;
		actorUserId: string;
		userId: string;
		role: Exclude<OrganizationRole, "owner">;
	}): Promise<OrganizationMember>
	{
		let	actor;
		let	current;
		let	target;
		let	membership;

		if (!([ORG_ROLE.MEMBER, ORG_ROLE.ADMIN] as string[]).includes(input.role))
			throw badRequest("Invalid organization role", "INVALID_ROLE");
		actor = await this.getOrganizationForUser(input.organizationId, input.actorUserId);
		if (!canManageOrganization(actor.role))
			throw forbidden("Organization admin role required", "ORGANIZATION_ADMIN_REQUIRED");
		current = await this.organizationsRepository.findMember(input.organizationId, input.userId);
		if (current?.role === ORG_ROLE.OWNER)
			throw forbidden("The organization owner role cannot be changed", "ORGANIZATION_OWNER_IMMUTABLE");
		if (actor.role !== ORG_ROLE.OWNER && (input.role === ORG_ROLE.ADMIN || (current && current.role !== input.role)))
			throw forbidden("Only an organization owner can manage admins", "ORGANIZATION_OWNER_REQUIRED");
		target = await this.usersService.findById(input.userId);
		if (!target || target.status !== "active")
			throw notFound("User not found", "USER_NOT_FOUND");
		membership = await this.organizationsRepository.upsertMember(input);
		if (current?.role !== input.role)
		{
			void this.notificationsService.notify({
				userId: input.userId,
				actorId: input.actorUserId,
				type: NOTIFICATION_TYPES.ORG_ROLE_CHANGED,
				entityType: "organization",
				entityId: input.organizationId,
				payload: {
					organizationId: input.organizationId,
					organizationName: actor.name,
					previousRole: current?.role ?? null,
					role: input.role,
				},
			});
		}
		return membership;
	}

	async	addOrganizationMember(input: {
		organizationId: string;
		actorUserId: string;
		username: string;
		role: "member" | "admin";
	}): Promise<OrganizationMember>
	{
		let	actor;
		let	target;
		let	membership;

		actor = await this.getOrganizationForUser(input.organizationId, input.actorUserId);
		if (!canManageOrganization(actor.role))
			throw forbidden("Organization admin role required", "ORGANIZATION_ADMIN_REQUIRED");
		if (input.role === ORG_ROLE.ADMIN && actor.role !== ORG_ROLE.OWNER)
			throw forbidden("Only an organization owner can manage admins", "ORGANIZATION_OWNER_REQUIRED");
		target = await this.usersService.findByUsername(input.username);
		if (!target || target.status !== "active")
			throw notFound("User not found", "USER_NOT_FOUND");
		membership = await this.organizationsRepository.createMember({
			organizationId: input.organizationId,
			userId: target.id,
			role: input.role,
		});
		void this.notificationsService.notify({
			userId: target.id,
			actorId: input.actorUserId,
			type: NOTIFICATION_TYPES.ORG_MEMBER_ADDED,
			entityType: "organization",
			entityId: input.organizationId,
			payload: {
				organizationId: input.organizationId,
				organizationName: actor.name,
				role: input.role,
			},
		});
		return membership;
	}

  async archiveOrganization(organizationId: string, actorUserId: string): Promise<void> {
    const organization = await this.getOrganizationForUser(organizationId, actorUserId);
    if (organization.role !== ORG_ROLE.OWNER)
      throw forbidden('Organization owner role required', 'INSUFFICIENT_ORG_ROLE');
    await this.organizationsRepository.archive(organizationId);
  }

  async listMembers(organizationId: string, actorUserId: string) {
    await this.getOrganizationForUser(organizationId, actorUserId);
    const members = await this.organizationsRepository.listMembers(organizationId);
    return Promise.all(members.map(async (member) => {
      const user = await this.usersService.findById(member.userId);
      return { ...member, user: user ? { id: user.id, username: user.username, displayName: user.displayName } : null };
    }));
  }

	async	removeOrganizationMember(organizationId: string, actorUserId: string, userId: string): Promise<void>
	{
		let	actor;
		let	target;

		actor = await this.getOrganizationForUser(organizationId, actorUserId);
		if (!canManageOrganization(actor.role))
			throw forbidden("Organization admin role required", "INSUFFICIENT_ORG_ROLE");
		target = await this.organizationsRepository.findMember(organizationId, userId);
		if (!target)
			throw notFound("Organization member not found", "ORGANIZATION_MEMBER_NOT_FOUND");
		if (target.role === ORG_ROLE.OWNER)
			throw forbidden("Organization owners cannot be removed", "ORGANIZATION_OWNER_IMMUTABLE");
		if (target.role === ORG_ROLE.ADMIN && actor.role !== ORG_ROLE.OWNER)
			throw forbidden("Only the owner can remove an admin", "ORGANIZATION_OWNER_REQUIRED");
		// Borrar antes de avisar: al recibir el aviso el frontend recarga sus
		// workspaces, y si la fila sigue ahí el workspace no desaparece.
		await this.organizationsRepository.removeMember(organizationId, userId);
		void this.notificationsService.notify({
			userId,
			actorId: actorUserId,
			type: NOTIFICATION_TYPES.ORG_MEMBER_REMOVED,
			entityType: "organization",
			entityId: organizationId,
			payload: {
				organizationId,
				organizationName: actor.name,
				previousRole: target.role,
			},
		});
	}
}
