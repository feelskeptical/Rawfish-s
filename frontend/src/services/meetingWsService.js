// src/services/MeetingWsService.js

import { MeetingWsClient } from "./meetingWsClient";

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
  LEAVE: "LEAVE", // 회의 나가기(명세엔 eventType이 없지만, 프론트 표준 이벤트로 두는 걸 추천)
};

class MeetingWsService {
  constructor({ wsBaseUrl, meetingId, onMessage, onConnected, onError }) {
    this.client = new MeetingWsClient({
      wsBaseUrl,
      meetingId,
      onMessage,
      onConnected,
      onError,
    });
  }

  connect() {
    this.client.connect();
  }

  disconnect() {
    this.client.disconnect();
  }

  // queue
  enqueue() {
    this.client.sendEvent(MEETING_EVENT.QUEUE_ADD, null);
  }

  syncQueue() {
    this.client.sendEvent(MEETING_EVENT.QUEUE_SYNC, null);
  }

  dequeue() {
    this.client.sendEvent(MEETING_EVENT.QUEUE_REMOVE, null);
  }

  // agenda
  syncAgenda() {
    this.client.sendEvent(MEETING_EVENT.AGENDA_SYNC, null);
  }

  addAgenda(payload) {
    this.client.sendEvent(MEETING_EVENT.AGENDA_ADD, payload);
  }

  updateAgenda(payload) {
    this.client.sendEvent(MEETING_EVENT.AGENDA_UPDATE, payload);
  }

  removeAgenda(payload) {
    this.client.sendEvent(MEETING_EVENT.AGENDA_REMOVE, payload);
  }

  checkAgenda(payload) {
    this.client.sendEvent(MEETING_EVENT.AGENDA_CHECK, payload);
  }

  // leave
  leaveMeeting() {
    this.client.sendEvent(MEETING_EVENT.LEAVE, null);
  }
}
export default MeetingWsService;
