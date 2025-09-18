const uWS = require('uWebSockets.js');

class SocketWrapper {
    constructor(ws, server) {
        this.ws = ws;
        this.server = server;
        this.id = this.generateId();
        this.rooms = new Set();
        this.data = {};
        this.eventHandlers = new Map();
    }
    
    on(event, handler) {
        this.eventHandlers.set(event, handler);
        return this;
    }
    
    join(room) {
        this.rooms.add(room);
        this.server.addToRoom(room, this);
        return this;
    }
    
    leave(room) {
        this.rooms.delete(room);
        this.server.removeFromRoom(room, this);
        return this;
    }
    
    emit(event, data) {
        this.ws.send(JSON.stringify({ event, data }));
        return this;
    }
    
    broadcast(event, data) {
        this.server.broadcast(event, data, this);
        return this;
    }
    
    to(room) {
        return {
            emit: (event, data) => {
                this.server.toRoom(room, event, data, this);
            }
        };
    }
    
    in(room) {
        return this.to(room);
    }
    
    disconnect() {
        this.ws.close();
        return this;
    }
    
    generateId() {
        return 'socket_' + Math.random().toString(36).substr(2, 9) + '_' + Date.now();
    }
}

class SocketServer {
    constructor(options = {}) {
        this.port = options.port || 9001;
        this.compression = options.compression !== false;
        this.maxCompressedSize = options.maxCompressedSize || 64 * 1024;
        this.maxBackpressure = options.maxBackpressure || 64 * 1024;
        this.rooms = new Map(); // room -> Set of sockets
        this.sockets = new Map(); // socketId -> socket
        this.app = null;
        this.eventHandlers = new Map();
        this.middlewares = [];
    }
    
    use(middleware) {
        this.middlewares.push(middleware);
        return this;
    }
    
    listen(port = this.port, callback) {
        const appOptions = {
            maxCompressedSize: this.maxCompressedSize,
            maxBackpressure: this.maxBackpressure
        };
        
        if (this.compression) {
            appOptions.compression = uWS.SHARED_COMPRESSOR;
        }
        
        this.app = uWS.App(appOptions);
        
        const wsOptions = {
            maxCompressedSize: this.maxCompressedSize,
            maxBackpressure: this.maxBackpressure
        };
        
        if (this.compression) {
            wsOptions.compression = uWS.OPCODE_TEXT;
        }
        
        this.app.ws('/*', {
            ...wsOptions,
            
            open: (ws) => {
                const socket = new SocketWrapper(ws, this);
                ws.socket = socket;
                this.sockets.set(socket.id, socket);
                
                this.runMiddlewares(socket, () => {
                    // connection event
                    if (this.eventHandlers.has('connection')) {
                        this.eventHandlers.get('connection')(socket);
                    }
                });
            },
            
            message: (ws, message, opCode) => {
                try {
                    const data = JSON.parse(Buffer.from(message).toString());
                    const socket = ws.socket;
                    
                    if (socket.eventHandlers.has(data.event)) {
                        socket.eventHandlers.get(data.event)(data.data);
                    }
                    else if (this.eventHandlers.has(data.event)) {
                        this.eventHandlers.get(data.event)(socket, data.data);
                    }
                } catch (error) {
                    console.error('Message parse error:', error);
                }
            },
            
            close: (ws) => {
                const socket = ws.socket;
                if (socket) {
                    socket.rooms.forEach(room => {
                        this.removeFromRoom(room, socket);
                    });
                    
                    this.sockets.delete(socket.id);
                    
                    if (this.eventHandlers.has('disconnect')) {
                        this.eventHandlers.get(data.event)(socket);
                    }
                }
            }
        });
        
        this.app.listen(port, (token) => {
            if (token) {
                console.log(`uWebSocket.io server listening on port ${port}`);
                if (callback) callback();
            } else {
                console.log(`Failed to listen on port ${port}`);
                if (callback) callback(new Error(`Port ${port} is not available`));
            }
        });
        
        return this;
    }
    
    runMiddlewares(socket, callback) {
        let index = 0;
        
        const next = () => {
            if (index >= this.middlewares.length) {
                callback();
                return;
            }
            
            const middleware = this.middlewares[index++];
            middleware(socket, next);
        };
        
        next();
    }
    
    on(event, handler) {
        this.eventHandlers.set(event, handler);
        return this;
    }
    
    emit(event, data) {
        this.sockets.forEach(socket => {
            socket.emit(event, data);
        });
        return this;
    }
    
    to(room) {
        return {
            emit: (event, data) => {
                this.toRoom(room, event, data);
            }
        };
    }
    
    in(room) {
        return this.to(room);
    }
    
    addToRoom(room, socket) {
        if (!this.rooms.has(room)) {
            this.rooms.set(room, new Set());
        }
        this.rooms.get(room).add(socket);
    }
    
    removeFromRoom(room, socket) {
        if (this.rooms.has(room)) {
            this.rooms.get(room).delete(socket);
            if (this.rooms.get(room).size === 0) {
                this.rooms.delete(room);
            }
        }
    }
    
    toRoom(room, event, data, excludeSocket = null) {
        if (this.rooms.has(room)) {
            this.rooms.get(room).forEach(socket => {
                if (socket !== excludeSocket) {
                    socket.emit(event, data);
                }
            });
        }
    }
    
    broadcast(event, data, excludeSocket = null) {
        this.sockets.forEach(socket => {
            if (socket !== excludeSocket) {
                socket.emit(event, data);
            }
        });
    }
    
    getRooms() {
        return Array.from(this.rooms.keys());
    }
    
    getSocketsInRoom(room) {
        return this.rooms.has(room) ? Array.from(this.rooms.get(room)) : [];
    }
    
    getSocketCount() {
        return this.sockets.size;
    }
    
    getRoomCount(room) {
        return this.rooms.has(room) ? this.rooms.get(room).size : 0;
    }
    
    get(path, handler) {
        if (this.app) {
            this.app.get(path, handler);
        }
        return this;
    }
    
    post(path, handler) {
        if (this.app) {
            this.app.post(path, handler);
        }
        return this;
    }
    
    static createCluster(options = {}) {
        const cluster = require('cluster');
        const os = require('os');
        
        const numCPUs = options.workers || os.cpus().length;
        const port = options.port || 9001;
        
        if (cluster.isMaster) {
            console.log(`Master ${process.pid} starting`);
            console.log(`Creating ${numCPUs} workers...`);
            
            for (let i = 0; i < numCPUs; i++) {
                cluster.fork();
            }
            
            cluster.on('exit', (worker, code, signal) => {
                console.log(`Worker ${worker.process.pid} died`);
                console.log('Starting new worker...');
                cluster.fork();
            });
            
            return null; 
        } else {
            const server = new SocketServer({ port, ...options });
            return server;
        }
    }
}

function createServer(options = {}) {
    return new SocketServer(options);
}

// Export
module.exports = createServer;
module.exports.SocketServer = SocketServer;
module.exports.SocketWrapper = SocketWrapper;
module.exports.createCluster = SocketServer.createCluster;