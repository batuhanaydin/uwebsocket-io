declare module 'uwebsocket-io' {
    import { TemplatedApp, WebSocket, HttpResponse, HttpRequest } from 'uWebSockets.js';

    interface SocketServerOptions {
        port?: number;
        compression?: boolean;
        maxCompressedSize?: number;
        maxBackpressure?: number;
    }

    interface ClusterOptions extends SocketServerOptions {
        workers?: number;
    }

    interface SocketData {
        [key: string]: any;
    }

    class SocketWrapper {
        id: string;
        rooms: Set<string>;
        data: SocketData;
        ws: WebSocket<any>;
        server: SocketServer;

        constructor(ws: WebSocket<any>, server: SocketServer);
        
        on(event: string, handler: (data?: any) => void): this;
        join(room: string): this;
        leave(room: string): this;
        emit(event: string, data?: any): this;
        broadcast(event: string, data?: any): this;
        to(room: string): { emit(event: string, data?: any): void };
        in(room: string): { emit(event: string, data?: any): void };
        disconnect(): this;
    }

    class SocketServer {
        port: number;
        compression: boolean;
        maxCompressedSize: number;
        maxBackpressure: number;
        app: TemplatedApp | null;

        constructor(options?: SocketServerOptions);
        
        use(middleware: (socket: SocketWrapper, next: () => void) => void): this;
        listen(port?: number, callback?: (error?: Error) => void): this;
        on(event: string, handler: (socket?: SocketWrapper, data?: any) => void): this;
        emit(event: string, data?: any): this;
        to(room: string): { emit(event: string, data?: any): void };
        in(room: string): { emit(event: string, data?: any): void };
        broadcast(event: string, data?: any, excludeSocket?: SocketWrapper): void;
        
        getRooms(): string[];
        getSocketsInRoom(room: string): SocketWrapper[];
        getSocketCount(): number;
        getRoomCount(room: string): number;
        
        get(path: string, handler: (res: HttpResponse, req: HttpRequest) => void): this;
        post(path: string, handler: (res: HttpResponse, req: HttpRequest) => void): this;
        
        static createCluster(options?: ClusterOptions): SocketServer | null;
    }

    function createServer(options?: SocketServerOptions): SocketServer;
    
    export = createServer;
    export { SocketServer, SocketWrapper, createServer };
    export function createCluster(options?: ClusterOptions): SocketServer | null;
}