// src/services/MeetingWsService.js

export const MEETING_EVENT = {
  // queue
  QUEUE_ADD: "QUEUE_ADD",
  QUEUE_SYNC: "QUEUE_SYNC",
  QUEUE_REMOVE: "QUEUE_REMOVE",
  ENQUEUE: "ENQUEUE",
  GET_QUEUE: "GET_QUEUE",
  DEQUEUE: "DEQUEUE",

  // agenda
  AGENDA_SYNC: "AGENDA_SYNC",
  AGENDA_ADD: "AGENDA_ADD",
  AGENDA_UPDATE: "AGENDA_UPDATE",
  AGENDA_REMOVE: "AGENDA_REMOVE",
  AGENDA_CHECK: "AGENDA_CHECK",

  // meeting
  LEAVE: "LEAVE",
  MEETING_END: "MEETING_END",
  MEETING_INFO_SYNC: "MEETING_INFO_SYNC",

  // stt
  STT_LIVE: "STT_LIVE",
  STT_SYNC: "STT_SYNC",

  // timer
  TIMER_START: "TIMER_START",
  TIMER_SYNC: "TIMER_SYNC",
  TIMER_STOP: "TIMER_STOP",
  TIMER_END: "TIMER_END",

  // moderation
  OFF_AGENDA: "OFF_AGENDA",
};

class MeetingWsService {
  constructor({
    client,
    meetingId,
    onQueue,
    onAgendas,
    onErrorMessage,
    onMeetingEnd,
    onSttLive,
    onSttSync,
    onTimer,
    onOffAgenda,
    onMeetingInfo,
  }) {
    if (!client) {
      throw new Error("MeetingWsService requires a client instance");
    }
    this.client = client;
    this.meetingId = meetingId;
    this.onQueue = onQueue;
    this.onAgendas = onAgendas;
    this.onErrorMessage = onErrorMessage;
    this.onMeetingEnd = onMeetingEnd;
    this.onSttLive = onSttLive;
    this.onSttSync = onSttSync;
    this.onTimer = onTimer;
    this.onOffAgenda = onOffAgenda;
    this.onMeetingInfo = onMeetingInfo;

    this._publicTopic = meetingId ? `/topic/meetings/${meetingId}` : null;
    this._privateTopic = "/user/queue/meeting";
    this._errorTopic = "/user/queue/error";
    this._appDestination = meetingId ? `/app/meetings/${meetingId}` : null;
    this._subscriptions = {
      public: null,
      private: null,
      error: null,
    };
  }

  setMeetingId(meetingId) {
    this.meetingId = meetingId;
    if (this._subscriptions.public) {
      try {
        this._subscriptions.public.unsubscribe?.();
      } finally {
        this._subscriptions.public = null;
      }
    }
    this._publicTopic = meetingId ? `/topic/meetings/${meetingId}` : null;
    this._appDestination = meetingId ? `/app/meetings/${meetingId}` : null;
  }

  subscribe() {
    const next = { ...this._subscriptions };

    if (this._publicTopic && !next.public) {
      next.public = this.client.subscribe(this._publicTopic, (msg) =>
        this._handleMessage(msg),
      );
      console.info("[MeetingWsService] subscribed:", this._publicTopic);
    }

    if (!next.private) {
      next.private = this.client.subscribe(this._privateTopic, (msg) =>
        this._handleMessage(msg),
      );
      console.info("[MeetingWsService] subscribed:", this._privateTopic);
    }

    if (!next.error) {
      next.error = this.client.subscribe(this._errorTopic, (msg) =>
        this._handleErrorMessage(msg),
      );
      console.info("[MeetingWsService] subscribed:", this._errorTopic);
    }

    this._subscriptions = next;
    return this._subscriptions;
  }

  unsubscribe() {
    const subs = this._subscriptions;
    try {
      subs.public?.unsubscribe?.();
      subs.private?.unsubscribe?.();
      subs.error?.unsubscribe?.();
    } finally {
      this._subscriptions = {
        public: null,
        private: null,
        error: null,
      };
    }
  }

  sendEvent(eventType, payload) {
    if (!this._appDestination) return false;
    const body =
      payload === undefined ? { eventType } : { eventType, payload };
    return this.client.send(this._appDestination, body);
  }

  // queue
  enqueue() {
    this.sendEvent(MEETING_EVENT.QUEUE_ADD, null);
  }

  getQueue() {
    this.sendEvent(MEETING_EVENT.QUEUE_SYNC, null);
  }

  dequeue() {
    this.sendEvent(MEETING_EVENT.QUEUE_REMOVE, null);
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

  endMeeting() {
    return this.sendEvent(MEETING_EVENT.MEETING_END, null);
  }

  meetingInfoSync() {
    return this.sendEvent(MEETING_EVENT.MEETING_INFO_SYNC, null);
  }

  // stt
  sttSync() {
    return this.sendEvent(MEETING_EVENT.STT_SYNC, null);
  }

  // timer
  timerStart(durationSeconds) {
    if (!durationSeconds || Number(durationSeconds) <= 0) return false;
    return this.sendEvent(MEETING_EVENT.TIMER_START, { durationSeconds });
  }

  timerSync() {
    return this.sendEvent(MEETING_EVENT.TIMER_SYNC, null);
  }

  timerStop() {
    return this.sendEvent(MEETING_EVENT.TIMER_STOP, null);
  }

  _handleMessage(message) {
    if (!message) return;

    const eventType = message.eventType || message.type;
    const payload = message.payload ?? message.data ?? message.body ?? message;
    const payloadObject =
      payload && typeof payload === "object" && !Array.isArray(payload)
        ? payload
        : null;
    const payloadEventType = payloadObject?.eventType;

    if (!eventType && payloadEventType === MEETING_EVENT.MEETING_END) {
      this.onMeetingEnd?.();
      return;
    }

    if (message?.agendas && Array.isArray(message.agendas)) {
      this.onAgendas?.(message.agendas);
    }
    if (message?.queueUsers && Array.isArray(message.queueUsers)) {
      this.onQueue?.(message.queueUsers);
    }

    if (!eventType) {
      const agendaList = message?.agendas || payloadObject?.agendas;
      const queueList =
        message?.queueUsers ||
        message?.queue ||
        message?.users ||
        payloadObject?.queueUsers ||
        payloadObject?.queue ||
        payloadObject?.users;

      if (Array.isArray(agendaList)) this.onAgendas?.(agendaList);
      if (Array.isArray(queueList)) this.onQueue?.(queueList);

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
      case MEETING_EVENT.QUEUE_REMOVE:
      case MEETING_EVENT.ENQUEUE:
      case MEETING_EVENT.GET_QUEUE:
      case MEETING_EVENT.DEQUEUE: {
        const list =
          message.queueUsers ||
          message.queue ||
          message.users ||
          payloadObject?.queueUsers ||
          payloadObject?.queue ||
          payloadObject?.users ||
          (Array.isArray(payload) ? payload : null);
        if (Array.isArray(list)) this.onQueue?.(list);
        break;
      }
      case MEETING_EVENT.AGENDA_SYNC:
      case MEETING_EVENT.AGENDA_ADD:
      case MEETING_EVENT.AGENDA_UPDATE:
      case MEETING_EVENT.AGENDA_REMOVE:
      case MEETING_EVENT.AGENDA_CHECK: {
        const list =
          message.agendas ||
          payloadObject?.agendas ||
          (Array.isArray(payload) ? payload : null);
        if (Array.isArray(list)) this.onAgendas?.(list);
        break;
      }
      case MEETING_EVENT.MEETING_END: {
        this.onMeetingEnd?.();
        break;
      }
      case MEETING_EVENT.MEETING_INFO_SYNC: {
        const info =
          payloadObject ||
          (payload && typeof payload === "object" ? payload : null);
        if (info) this.onMeetingInfo?.(info);
        break;
      }
      case MEETING_EVENT.STT_LIVE: {
        const sttItem =
          payloadObject || (payload && typeof payload === "object" ? payload : null);
        if (sttItem) this.onSttLive?.(sttItem);
        break;
      }
      case MEETING_EVENT.STT_SYNC: {
        const list = Array.isArray(payload) ? payload : null;
        if (Array.isArray(list)) this.onSttSync?.(list);
        break;
      }
      case MEETING_EVENT.TIMER_START:
      case MEETING_EVENT.TIMER_SYNC:
      case MEETING_EVENT.TIMER_STOP:
      case MEETING_EVENT.TIMER_END: {
        const timerPayload =
          payloadObject ||
          (payload && typeof payload === "object" ? payload : null) ||
          null;
        this.onTimer?.({ eventType, payload: timerPayload });
        break;
      }
      case MEETING_EVENT.OFF_AGENDA: {
        const offAgendaPayload =
          payloadObject ||
          (payload && typeof payload === "object" ? payload : null) ||
          null;
        this.onOffAgenda?.(offAgendaPayload || payload || message);
        break;
      }
      default:
        break;
    }
  }

  _handleErrorMessage(message) {
    if (!message) return;

    const payload = message.payload ?? message.data ?? message.body ?? message;
    const errorMessage =
      message.message ||
      message.error ||
      message.detail ||
      (typeof payload === "string" ? payload : null) ||
      "WebSocket error";

    const error = new Error(errorMessage);
    const code = message.code ?? message.errorCode ?? message.status;
    if (code !== undefined) {
      error.code = code;
    }

    this.onErrorMessage?.(error, message);
  }
}
export default MeetingWsService;
