import { notFound } from '../../shared/errors/httpErrors.js';
import { NOTIFICATION_TYPES } from '../notifications/notifications.types.js';
import type { CardsService } from '../cards/cards.service.js';
import type { CommentsRepository } from './comments.repository.js';
import type { NotificationsService } from "../notifications/notifications.service.js";

export class CommentsService {

  constructor(private readonly repository: CommentsRepository, 
			  private readonly cardsService: CardsService, 
			  private readonly notificationsService: NotificationsService) 
  {}

  async list(cardId: string, actorUserId: string) {
    await this.cardsService.getCardForUser(cardId, actorUserId);
    return this.repository.list(cardId);
  }

	async	create(cardId: string, actorUserId: string, content: string, actorInfo?: { username: string; displayName: string })
	{
		const card = await this.cardsService.getCardForUser(cardId, actorUserId, 'write');
		const comment = await this.repository.create(cardId, actorUserId, content);
		const recipientIds = new Set<string>([
			...card.assigneeIds,
			card.createdById
		]);

		recipientIds.delete(actorUserId);
		for (const userId of recipientIds)
		{
			void this.notificationsService.notify({
				userId,
				actorId: actorUserId,
				type: NOTIFICATION_TYPES.COMMENT_ADDED,
				entityType: 'card',
				entityId: cardId,
				payload: {
					cardId,
					cardTitle: card.title,
					boardId: undefined,
					commentId: comment.id,
					commentPreview: content.trim().slice(0, 120),
					actorUsername: actorInfo?.username,
					actorDisplayName: actorInfo?.displayName,
				}
			});
		}
		return comment;
	}

  async update(cardId: string, id: string, actorUserId: string, content: string) {
    await this.cardsService.getCardForUser(cardId, actorUserId, 'write');
    const item = await this.repository.findById(id);
    if (!item || item.cardId !== cardId) throw notFound('Comment not found', 'COMMENT_NOT_FOUND');
    const updated = await this.repository.update(id, content);
    if (!updated) throw notFound('Comment not found', 'COMMENT_NOT_FOUND');
    return updated;
  }
  async delete(cardId: string, id: string, actorUserId: string) {
    await this.cardsService.getCardForUser(cardId, actorUserId, 'write');
    const item = await this.repository.findById(id);
    if (!item || item.cardId !== cardId || !(await this.repository.delete(id)))
      throw notFound('Comment not found', 'COMMENT_NOT_FOUND');
  }
}
