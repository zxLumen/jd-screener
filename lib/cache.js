/** 有上限的 TTL 缓存（进程内，重启即失效） */
export class TTLCache {
  constructor({ max = 200, ttl = 10 * 60 * 1000 } = {}) {
    this.max = max
    this.ttl = ttl
    this.map = new Map()
  }

  get(key) {
    const hit = this.map.get(key)
    if (!hit) return null
    if (hit.exp <= Date.now()) {
      this.map.delete(key)
      return null
    }
    // 命中后挪到队尾，近似 LRU
    this.map.delete(key)
    this.map.set(key, hit)
    return hit.value
  }

  /**
   * 取「新鲜 / 过期但还能兜底」的值。
   * maxStale 内过期的条目保留，用于慢源超时时的旧结果兜底；超过则丢弃。
   */
  lookup(key, maxStale = 30 * 60 * 1000) {
    const hit = this.map.get(key)
    if (!hit) return null
    const now = Date.now()
    if (now > hit.exp + maxStale) {
      this.map.delete(key)
      return null
    }
    const fresh = hit.exp > now
    if (fresh) {
      this.map.delete(key)
      this.map.set(key, hit)
    }
    return { value: hit.value, fresh, ageMs: Math.max(0, now - hit.setAt) }
  }

  set(key, value, ttl) {
    if (this.map.has(key)) this.map.delete(key)
    while (this.map.size >= this.max) {
      const oldest = this.map.keys().next().value
      if (oldest === undefined) break
      this.map.delete(oldest)
    }
    const now = Date.now()
    this.map.set(key, { value, exp: now + (ttl || this.ttl), setAt: now })
  }

  get size() {
    return this.map.size
  }
}
