// src/services/meetingWsService.js
import { MeetingWsClient } from "./meetingWsClient";

export const MEETING_EVENT = {
  ENQUEUE: "ENQUEUE",
  GET_QUEUE: "GET_QUEUE",
  DEQUEUE: "DEQUEUE",

  AGENDA_SYNC: "AGENDA_SYNC",
  AGENDA_ADD: "AGENDA_ADD",
  AGENDA_UPDATE: "AGENDA_UPDATE",
  AGENDA_REMOVE: "AGENDA_REMOVE",
  AGENDA_CHECK: "AGENDA_CHECK",
};

const safeJsonParse = (str) => {
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
};

/**
 * MeetingWsService
 * - MeetingWsClient 위에서 "회의 이벤트" 전송/구독 규격만 제공
 */
export class MeetingWsService {
  /**
   * @param {object} opts
   * @param {string} opts.wsBaseUrl
   * @param {string} opts.joinCode
   * @param {string|number} opts.meetingId
   * @param {string} [opts.connectPath]
   * @param {string} [opts.topicBase] 기본 "/topic/meetings?joinCode="
   * @param {string} [opts.appBase] 기본 "/app/meeting/"
   */
  constructor({
    wsBaseUrl,
    joinCode,
    meetingId,
    connectPath = "/ws-connect",
    topicBase = "/topic/meetings?joinCode=",
    appBase = "/app/meeting/", // 필요하면 "/app/meetings/"로 바꿔치기
    debug = false,
  }) {
    this.joinCode = joinCode;
    this.meetingId = meetingId;

    this.topicDestination = `${topicBase}${encodeURIComponent(joinCode || "")}`;
    this.appDestination = `${appBase}${meetingId}`;

    this.client = new MeetingWsClient({
      wsBaseUrl,
      connectPath,
      debug,
    });
  }

  get isConnected() {
    return this.client.isConnected;
  }

  connect(handlers = {}) {
    this.client.connect(handlers);
  }

  disconnect() {
    this.client.disconnect();
  }

  /**
   * 회의 채널 구독
   * @param {(data: any) => void} onEvent 파싱된 메시지 전달
   */
  subscribeMeetingChannel(onEvent) {
    const key = `meeting-${this.joinCode}`;
    this.client.subscribe(key, this.topicDestination, (body) => {
      const data = safeJsonParse(body);
      if (!data) return;
      onEvent?.(data);
    });
  }

  sendEvent(eventType, payload = null) {
    this.client.publish(this.appDestination, { eventType, payload });
  }

  // ===== Queue =====
  enqueue() {
    this.sendEvent(MEETING_EVENT.ENQUEUE, null);
  }

  getQueue() {
    this.sendEvent(MEETING_EVENT.GET_QUEUE, null);
  }

  dequeue() {
    this.sendEvent(MEETING_EVENT.DEQUEUE, null);
  }

  // ===== Agenda =====
  agendaSync() {
    this.sendEvent(MEETING_EVENT.AGENDA_SYNC, null);
  }

  agendaAdd({ title, sortOrder, estimatedMinutes }) {
    this.sendEvent(MEETING_EVENT.AGENDA_ADD, {
      title,
      sortOrder,
      estimatedMinutes,
    });
  }

  agendaUpdate({ agendaId, title, estimatedMinutes }) {
    this.sendEvent(MEETING_EVENT.AGENDA_UPDATE, {
      agendaId,
      title,
      estimatedMinutes,
    });
  }

  agendaRemove({ agendaId }) {
    this.sendEvent(MEETING_EVENT.AGENDA_REMOVE, { agendaId });
  }

  agendaCheck({ agendaId, isChecked }) {
    this.sendEvent(MEETING_EVENT.AGENDA_CHECK, { agendaId, isChecked });
  }
}
