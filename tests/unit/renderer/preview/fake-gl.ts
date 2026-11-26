// A stand-in for a WebGL2 context and its canvas: records every call, hands out numbered objects, never draws. Enough to
// test the compositor's texture and context-loss bookkeeping in node.
export interface FakeCall {
  name: string;
  args: unknown[];
}

export function createFakeGl() {
  const calls: FakeCall[] = [];
  const constants = new Map<string, number>();
  const constant = (name: string): number => {
    if (!constants.has(name)) constants.set(name, constants.size + 1);
    return constants.get(name) ?? 0;
  };
  let nextId = 1;
  // Like a browser: once the context is lost, create*() hands out null and getExtension() returns null, and the canvas keeps
  // returning this same lost context from getContext() until something restores it.
  let lost = false;
  const extension = {
    loseContext: () => {
      lost = true;
      calls.push({ name: 'loseContext', args: [] });
    },
  };
  const handler: ProxyHandler<object> = {
    get(_target, prop) {
      if (typeof prop !== 'string') return undefined;
      if (/^[A-Z][A-Z0-9_]*$/.test(prop)) return constant(prop);
      return (...args: unknown[]): unknown => {
        calls.push({ name: prop, args });
        if (prop.startsWith('create')) return lost ? null : { id: nextId++, kind: prop };
        if (prop === 'getShaderParameter' || prop === 'getProgramParameter') return true;
        if (prop === 'getError') return constant('NO_ERROR');
        if (prop === 'getParameter') return 16_384;
        if (prop === 'getUniformLocation') return { name: args[1] };
        if (prop === 'getExtension') return args[0] === 'WEBGL_lose_context' && !lost ? extension : null;
        return undefined;
      };
    },
  };
  const gl = new Proxy({}, handler) as WebGL2RenderingContext;
  return {
    gl,
    calls,
    isLostByDispose: (): boolean => lost,
    count: (name: string): number => calls.filter((c) => c.name === name).length,
    uploads: (): number => calls.filter((c) => c.name === 'texImage2D' || c.name === 'texSubImage2D').length,
  };
}

export type FakeGl = ReturnType<typeof createFakeGl>;

/** The slice of HTMLCanvasElement the compositor uses, with events you can fire. */
export function createFakeCanvas(contexts: (WebGL2RenderingContext | null)[]) {
  const listeners = new Map<string, Set<(e: Event) => void>>();
  let requested = 0;
  return {
    width: 1920,
    height: 1080,
    getContext(_type: 'webgl2'): WebGL2RenderingContext | null {
      const ctx = contexts[Math.min(requested, contexts.length - 1)] ?? null;
      requested += 1;
      return ctx;
    },
    addEventListener(type: string, fn: (e: Event) => void): void {
      listeners.set(type, (listeners.get(type) ?? new Set()).add(fn));
    },
    removeEventListener(type: string, fn: (e: Event) => void): void {
      listeners.get(type)?.delete(fn);
    },
    fire(type: string): void {
      for (const fn of [...(listeners.get(type) ?? [])]) fn({ preventDefault: () => undefined } as Event);
    },
    contextRequests: (): number => requested,
    listenerCount: (): number => [...listeners.values()].reduce((n, s) => n + s.size, 0),
  };
}
