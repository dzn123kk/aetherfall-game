type Handler = (...args: any[]) => void;
class Bus {
  private map = new Map<string, Set<Handler>>();
  on(ev: string, h: Handler) { if (!this.map.has(ev)) this.map.set(ev, new Set()); this.map.get(ev)!.add(h); return () => this.off(ev, h); }
  off(ev: string, h: Handler) { this.map.get(ev)?.delete(h); }
  emit(ev: string, ...args: any[]) { this.map.get(ev)?.forEach((h) => { try { h(...args); } catch (e) { console.error('event', ev, e); } }); }
}
export const events = new Bus();
