// reconnectManager.js
// Exponential Backoff 재연결 관리 유틸리티

export class ReconnectManager {
  constructor(options = {}) {
    this.baseDelay = options.baseDelay || 1000;      // 초기 1초
    this.maxDelay = options.maxDelay || 30000;       // 최대 30초
    this.maxRetries = options.maxRetries || 10;      // 최대 10회
    this.jitterFactor = options.jitterFactor || 0.3; // 30% jitter

    this.retryCount = 0;
    this.timer = null;
    this._onMaxRetriesReached = options.onMaxRetriesReached || null;
  }

  getNextDelay() {
    // Exponential backoff: 1s, 2s, 4s, 8s, 16s, 30s, 30s...
    const exponentialDelay = Math.min(
      this.maxDelay,
      this.baseDelay * Math.pow(2, this.retryCount)
    );

    // Jitter 추가 (+-jitterFactor%)
    const jitter = exponentialDelay * this.jitterFactor * (Math.random() * 2 - 1);

    return Math.round(exponentialDelay + jitter);
  }

  scheduleReconnect(callback) {
    if (this.retryCount >= this.maxRetries) {
      console.error(`[ReconnectManager] Max retries (${this.maxRetries}) reached`);
      this._onMaxRetriesReached?.();
      return false;
    }

    const delay = this.getNextDelay();
    this.retryCount++;

    console.log(`[ReconnectManager] Attempt ${this.retryCount}/${this.maxRetries} in ${delay}ms`);

    this.timer = setTimeout(() => {
      this.timer = null;
      callback();
    }, delay);

    return true;
  }

  reset() {
    this.retryCount = 0;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  cancel() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  getRetryCount() {
    return this.retryCount;
  }

  isMaxRetriesReached() {
    return this.retryCount >= this.maxRetries;
  }
}
