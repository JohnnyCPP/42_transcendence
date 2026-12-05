/**
 * Eventos en tiempo real de un tablero (Story 5.3, Story 9.2).
 *
 * Los servicios de listas y tarjetas publican estos eventos después de
 * guardar cada cambio, con el usuario que lo hizo. Solo conocen la interfaz
 * BoardEventPublisher, no los WebSockets: BoardRooms la implementa enviando
 * el evento a la sala del tablero, y noopBoardEvents la implementa sin hacer
 * nada.
 */
import type { BoardList } from "../modules/lists/lists.types.js";
import type { Card } from "../modules/cards/cards.types.js";
import type { Label } from "../modules/labels/labels.types.js";

export	type	BoardEvent =
	| { type: "card:created"; card: Card }
	| { type: "card:updated"; card: Card }
	| { type: "card:moved"; card: Card; fromListId: string }
	| { type: "card:deleted"; cardId: string; listId: string }
	| { type: "card:labels-changed"; cardId: string; labels: Label[] }
	| { type: "label:created"; label: Label }
	| { type: "label:updated"; label: Label }
	| { type: "label:deleted"; labelId: string }
	| { type: "list:created"; list: BoardList }
	| { type: "list:updated"; list: BoardList }
	| { type: "list:deleted"; listId: string }
	// El tablero se ha borrado (archivado): quien lo tiene abierto debe salir.
	| { type: "board:deleted" };

export	interface	BoardEventPublisher
{
	publish(boardId: string, event: BoardEvent, actorUserId: string): void;
}

// Lo que recibe el cliente: el evento más los datos para reconciliar.
export	type	BoardEventMessage = BoardEvent & {
	boardId: string;
	entityId: string;
	actorUserId: string;
	timestamp: string;
};

export	function	toBoardEventMessage(boardId: string, event: BoardEvent, actorUserId: string): BoardEventMessage
{
	return { ...event, boardId, entityId: entityIdOf(boardId, event), actorUserId, timestamp: new Date().toISOString() };
}

// Id de la tarjeta, lista, etiqueta o tablero afectado, esté donde esté en cada tipo de evento.
function	entityIdOf(boardId: string, event: BoardEvent): string
{
	switch (event.type)
	{
		case "card:created":
		case "card:updated":
		case "card:moved":
			return event.card.id;
		case "card:deleted":
		case "card:labels-changed":
			return event.cardId;
		case "label:created":
		case "label:updated":
			return event.label.id;
		case "label:deleted":
			return event.labelId;
		case "list:created":
		case "list:updated":
			return event.list.id;
		case "list:deleted":
			return event.listId;
		case "board:deleted":
			return boardId;
	}
}

export	const	noopBoardEvents: BoardEventPublisher = { publish: () => {} };
