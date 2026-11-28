export class MemoryCache implements Cache {
  private readonly store = new Map<string, Response>();

  async match(request: RequestInfo): Promise<Response | undefined> {
    const key = typeof request === "string" ? request : request.url;
    const hit = this.store.get(key);
    return hit ? hit.clone() : undefined;
  }

  async put(request: Request, response: Response): Promise<void> {
    this.store.set(request.url, response.clone());
  }

  async delete(): Promise<boolean> {
    return false;
  }

  async keys(): Promise<IterableIterator<string>> {
    return this.store.keys();
  }
}

let defaultCache = new MemoryCache();

export function installMemoryCaches(): void {
  defaultCache = new MemoryCache();
  const globalCaches = {
    open: async (_name: string) => defaultCache,
    default: defaultCache,
    delete: async () => false,
    has: async () => true,
    keys: async () => [] as string[],
  };
  (globalThis as unknown as { caches: typeof caches }).caches =
    globalCaches as unknown as CacheStorage;
}

export function resetMemoryCache(): void {
  defaultCache = new MemoryCache();
}