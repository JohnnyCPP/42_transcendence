import { createRandomToken } from '../../shared/crypto/createRandomToken.js';
import { conflict } from '../../shared/errors/httpErrors.js';
import { ORG_ROLE } from '../authorization/roles.js';
import type {
  CreateOrganizationInput,
  Organization,
  OrganizationMember,
  OrganizationRole,
  OrganizationWithRole,
  SetOrganizationMemberInput,
  UpdateOrganizationInput
} from './organizations.types.js';
import { paginateArray, type Page, type PaginationInput } from '../../shared/pagination.js';

export interface OrganizationsRepository 
{
  createWithOwner(input: CreateOrganizationInput): Promise<OrganizationWithRole>;
  listForUser(userId: string, pagination: PaginationInput): Promise<Page<OrganizationWithRole>>;
  listOrganizationIds(userId: string): Promise<string[]>;
  findForUser(organizationId: string, userId: string): Promise<OrganizationWithRole | null>;
  findMember(organizationId: string, userId: string): Promise<OrganizationMember | null>;
  listMembers(organizationId: string): Promise<OrganizationMember[]>;
  createMember(input: SetOrganizationMemberInput): Promise<OrganizationMember>;
  upsertMember(input: SetOrganizationMemberInput): Promise<OrganizationMember>;
  update(input: UpdateOrganizationInput): Promise<Organization>;
  archive(organizationId: string): Promise<void>;
  removeMember(organizationId: string, userId: string): Promise<void>;
}

export class InMemoryOrganizationsRepository implements OrganizationsRepository 
{
  constructor(private readonly removeBoardMemberships?: (organizationId: string, userId: string) => Promise<void>) {}
  private readonly organizations = new Map<string, Organization>();
  private readonly members = new Map<string, OrganizationMember>();

  async listMembers(organizationId: string): Promise<OrganizationMember[]> {
    return [...this.members.values()].filter((member) => member.organizationId === organizationId).map((member) => ({ ...member }));
  }

  async createWithOwner(input: CreateOrganizationInput): Promise<OrganizationWithRole> 
  {
    const slug = normalizeSlug(input.slug ?? input.name);
    for (const organization of this.organizations.values())
    {
      if (organization.slug === slug) 
        throw conflict('Organization slug already exists', 'ORGANIZATION_SLUG_EXISTS');
    }

    const now = new Date();
    const organization: Organization = {
      id: createRandomToken(16),
      name: input.name.trim(),
      slug,
      description: input.description?.trim() || null,
      createdByUserId: input.createdByUserId,
      createdAt: now,
      updatedAt: now,
      archivedAt: null
    };
    this.organizations.set(organization.id, organization);
    this.members.set(memberKey(organization.id, input.createdByUserId), {
      organizationId: organization.id,
      userId: input.createdByUserId,
      role: 'owner',
      joinedAt: now
    });

    return { ...organization, role: 'owner' };
  }

  async listForUser(userId: string, pagination: PaginationInput): Promise<Page<OrganizationWithRole>>
  {
    const organizations = [...this.members.values()]
      .filter((member) => member.userId === userId)
      .map((member) => {
        const organization = this.organizations.get(member.organizationId)!;
        return { ...organization, role: member.role };
      })
      .filter((organization) => !organization.archivedAt)
      .sort((left, right) =>
        right.createdAt.getTime() - left.createdAt.getTime() || right.id.localeCompare(left.id)
      );
    return paginateArray(organizations, pagination);
  }

	async	listOrganizationIds(userId: string): Promise<string[]>
	{
		let	ids;
		let	organization;

		ids = [];
		for (const member of this.members.values())
		{
			if (member.userId !== userId)
				continue;
			organization = this.organizations.get(member.organizationId);
			if (organization && !organization.archivedAt)
				ids.push(organization.id);
		}
		return ids;
	}
  
  async findForUser(organizationId: string, userId: string): Promise<OrganizationWithRole | null> 
  {
    const organization = this.organizations.get(organizationId);
    const member = this.members.get(memberKey(organizationId, userId));
    if (!organization || !member || organization.archivedAt) 
      return null;
    return { ...organization, role: member.role };
  }

  async findMember(organizationId: string, userId: string): Promise<OrganizationMember | null> 
  {
    const member = this.members.get(memberKey(organizationId, userId));
    return member ? { ...member } : null;
  }

  async upsertMember(input: SetOrganizationMemberInput): Promise<OrganizationMember>
  {
    const key = memberKey(input.organizationId, input.userId);
    const current = this.members.get(key);
    const member: OrganizationMember = {
      organizationId: input.organizationId,
      userId: input.userId,
      role: input.role,
      joinedAt: current?.joinedAt ?? new Date()
    };
    this.members.set(key, member);
    return { ...member };
  }

  async createMember(input: SetOrganizationMemberInput): Promise<OrganizationMember>
  {
    const key = memberKey(input.organizationId, input.userId);
    if (this.members.has(key)) throw conflict('User is already a member', 'ORGANIZATION_MEMBER_EXISTS');
    const member = { organizationId: input.organizationId, userId: input.userId, role: input.role, joinedAt: new Date() };
    this.members.set(key, member);
    return { ...member };
  }

  async update(input: UpdateOrganizationInput): Promise<Organization> 
  {
    const organization = this.organizations.get(input.organizationId);
    if (!organization) 
      throw new Error('Organization not found');

    const nextSlug = input.slug ? normalizeSlug(input.slug) : organization.slug;
    for (const candidate of this.organizations.values()) 
    {
      if (candidate.id !== organization.id && candidate.slug === nextSlug) 
      {
        throw conflict('Organization slug already exists', 'ORGANIZATION_SLUG_EXISTS');
      }
    }
    const updated: Organization = {
      ...organization,
      name: input.name?.trim() ?? organization.name,
      slug: nextSlug,
      description: input.description === undefined ? organization.description : input.description?.trim() || null,
      updatedAt: new Date(),
    };
    this.organizations.set(input.organizationId, updated);
    return { ...updated };
  }

  async archive(organizationId: string): Promise<void> {
    const organization = this.organizations.get(organizationId);
    if (organization)
		this.organizations.set(organizationId, { ...organization, archivedAt: new Date() });
  }

  async removeMember(organizationId: string, userId: string): Promise<void> {
    await this.removeBoardMemberships?.(organizationId, userId);
    this.members.delete(memberKey(organizationId, userId));
  }
}

export function normalizeSlug(value: string): string 
{
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function canManageOrganization(role: OrganizationRole): boolean 
{
  return role === ORG_ROLE.OWNER || role === ORG_ROLE.ADMIN;
}

function memberKey(organizationId: string, userId: string): string 
{
  return `${organizationId}:${userId}`;
}
