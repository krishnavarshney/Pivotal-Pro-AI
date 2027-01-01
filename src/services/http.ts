/** Fired when the server says the session is gone, so the app can return to the sign-in screen. */
export const SESSION_EXPIRED = 'session-expired';

export class ApiError extends Error {
    constructor(message: string, public status: number) {
        super(message);
    }
}

export interface RequestOptions {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    /** Sent as JSON, unless it is a Blob. */
    body?: unknown;
    headers?: Record<string, string>;
}

/** Answers in place of the server, for the trial and for a shared page. Accounts and links stay with the real one. */
let localServer: ((path: string, options: RequestOptions) => Promise<Response>) | null = null;
export const setLocalServer = (server: typeof localServer) => { localServer = server; };
const isForServer = (path: string) => /^\/(auth|config|shared)\b/.test(path);

// Browsers refuse a keepalive request with more than 64 KB in flight
const KEEPALIVE_LIMIT = 60_000;

export const request = async (path: string, { method = 'GET', body, headers }: RequestOptions = {}): Promise<Response> => {
    if (localServer && !isForServer(path)) return localServer(path, { method, body, headers });
    const isBlob = body instanceof Blob;
    const payload = body === undefined ? undefined : isBlob ? body : JSON.stringify(body);
    const response = await fetch(`/api${path}`, {
        method,
        credentials: 'include',
        headers: { ...(payload !== undefined && !isBlob && { 'Content-Type': 'application/json' }), ...headers },
        body: payload,
        // Lets the last save finish when the tab is closed
        keepalive: typeof payload === 'string' && payload.length < KEEPALIVE_LIMIT,
    }).catch(() => {
        throw new ApiError('Could not reach the server. Check your connection.', 0);
    });
    if (response.ok) return response;

    if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event(SESSION_EXPIRED));
    const details = await response.json().catch(() => null);
    const message = Array.isArray(details?.message) ? details.message.join(' ') : details?.message;
    throw new ApiError(message || `The server answered with an error (${response.status}).`, response.status);
};

export const api = async <T = void>(path: string, options?: RequestOptions): Promise<T> => {
    const text = await (await request(path, options)).text();
    return (text ? JSON.parse(text) : undefined) as T;
};
