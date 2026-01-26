// src/services/MeetingWsService.js

export const MEETING_EVENT = {
  // queue
  QUEUE_ADD: "QUEUE_ADD",
  QUEUE_SYNC: "QUEUE_SYNC",
  QUEUE_REMOVE: "QUEUE_REMOVE",

  // agenda
  AGENDA_SYNC: "AGENDA_SYNC",
  AGENDA_ADD: "AGENDA_ADD",
  AGENDA_UPDATE: "AGENDA_UPDATE",
  AGENDA_REMOVE: "AGENDA_REMOVE",
  AGENDA_CHECK: "AGENDA_CHECK",

  // meeting
  LEAVE: "LEAVE",
};

class MeetingWsService {
  constructor({ client, meetingId, onQueue, onAgendas }) {
    if (!client) {
      throw new Error("MeetingWsService requires a client instance");
    }
    this.client = client;
    this.meetingId = meetingId;
    this.onQueue = onQueue;
    this.onAgendas = onAgendas;

    this._topic = meetingId ? `/topic/meetings/${meetingId}` : null;
    this._appDestination = meetingId ? `/app/meetings/${meetingId}` : null;
    this._subscription = null;
  }

  setMeetingId(meetingId) {
    this.meetingId = meetingId;
    this._topic = meetingId ? `/topic/meetings/${meetingId}` : null;
    this._appDestination = meetingId ? `/app/meetings/${meetingId}` : null;
  }

  subscribe() {
    if (!this._topic) return null;
    if (this._subscription) return this._subscription;
    this._subscription = this.client.subscribe(this._topic, (msg) =>
      this._handleMessage(msg)
    );
    return this._subscription;
  }

  unsubscribe() {
    try {
      this._subscription?.unsubscribe?.();
    } finally {
      this._subscription = null;
    }
  }

  sendEvent(eventType, payload) {
    if (!this._appDestination) return false;
    const body =
      payload && typeof payload === "object" && !Array.isArray(payload)
        ? { eventType, ...payload }
        : payload !== undefined
          ? { eventType, payload }
          : { eventType };
    return this.client.send(this._appDestination, body);
  }

  // queue
  enqueue() {
    this.sendEvent(MEETING_EVENT.QUEUE_ADD, null);
  }

  getQueue() {
    this.sendEvent(MEETING_EVENT.QUEUE_SYNC, null);
  }

  // agenda
  agendaSync() {
    this.sendEvent(MEETING_EVENT.AGENDA_SYNC, null);
  }

  agendaAdd(payload) {
    this.sendEvent(MEETING_EVENT.AGENDA_ADD, payload);
  }

  agendaUpdate(payload) {
    this.sendEvent(MEETING_EVENT.AGENDA_UPDATE, payload);
  }

  agendaRemove(payload) {
    this.sendEvent(MEETING_EVENT.AGENDA_REMOVE, payload);
  }

  agendaCheck(payload) {
    this.sendEvent(MEETING_EVENT.AGENDA_CHECK, payload);
  }

  // leave
  leaveMeeting() {
    this.sendEvent(MEETING_EVENT.LEAVE, null);
  }

  _handleMessage(message) {
    if (!message) return;

    const eventType = message.eventType || message.type;
    const payload = message.payload ?? message.data ?? message.body ?? message;

    if (message?.agendas && Array.isArray(message.agendas)) {
      this.onAgendas?.(message.agendas);
    }
    if (message?.queueUsers && Array.isArray(message.queueUsers)) {
      this.onQueue?.(message.queueUsers);
    }

    if (!eventType) {
      if (Array.isArray(payload)) {
        const looksLikeAgenda = payload.some(
          (a) => a?.title || a?.estimatedMinutes || a?.sortOrder
        );
        const looksLikeQueue = payload.some(
          (u) => u?.order !== undefined || u?.enqueuedAt || u?.name
        );
        if (looksLikeAgenda) this.onAgendas?.(payload);
        if (looksLikeQueue) this.onQueue?.(payload);
      }
      return;
    }

    switch (eventType) {
      case MEETING_EVENT.QUEUE_ADD:
      case MEETING_EVENT.QUEUE_SYNC:
      case MEETING_EVENT.QUEUE_REMOVE: {
        const list =
          message.queueUsers ||
          message.queue ||
          message.users ||
          (Array.isArray(payload) ? payload : null);
        if (Array.isArray(list)) this.onQueue?.(list);
        break;
      }
      case MEETING_EVENT.AGENDA_SYNC:
      case MEETING_EVENT.AGENDA_ADD:
      case MEETING_EVENT.AGENDA_UPDATE:
      case MEETING_EVENT.AGENDA_REMOVE:
      case MEETING_EVENT.AGENDA_CHECK: {
        const list = message.agendas || (Array.isArray(payload) ? payload : null);
        if (Array.isArray(list)) this.onAgendas?.(list);
        break;
      }
      default:
        break;
    }
  }
}
export default MeetingWsService;
