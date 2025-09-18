const createServer = require('./lib/index');

// Basic usage
const io = createServer({ port: 3000 });

// Connection event
io.on('connection', (socket) => {
    console.log('New connection:', socket.id);
    
    // Socket events
    socket.on('message', (data) => {
        console.log('Message received:', data);
        
        // Send back to sender
        socket.emit('response', { message: 'Your message was received', data });
        
        // Broadcast to everyone
        socket.broadcast('broadcast', { from: socket.id, message: data });
    });
    
    socket.on('join-room', (room) => {
        socket.join(room);
        console.log(`${socket.id} joined room ${room}`);
        
        // Notify others in the room
        socket.to(room).emit('user-joined', { userId: socket.id, room });
    });
    
    socket.on('room-message', (data) => {
        // Send message to specific room
        socket.to(data.room).emit('room-message', {
            from: socket.id,
            message: data.message,
            room: data.room
        });
    });
    
    socket.on('disconnect', () => {
        console.log('Connection closed:', socket.id);
    });
});

// Start server
io.listen(3000, () => {
    console.log('uWebSocket.io server running on port 3000');
});

// HTTP endpoint example
io.get('/status', (res, req) => {
    res.writeStatus('200 OK')
       .writeHeader('Content-Type', 'application/json')
       .end(JSON.stringify({
           sockets: io.getSocketCount(),
           rooms: io.getRooms()
       }));
});

// Middleware example
io.use((socket, next) => {
    console.log('Middleware executed:', socket.id);
    // Auth check etc. can be done here
    next();
});