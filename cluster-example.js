const { createCluster } = require('./lib/index');

const port = 3000;
// Create server with cluster
const io = createCluster({
    port,
    workers: 4 // 4 worker processes
});

// io returns null in master process
if (io) {
    // Code to run in worker process
    console.log(`Worker ${process.pid} started`);
    
    io.on('connection', (socket) => {
        console.log(`Worker ${process.pid} - New connection: ${socket.id}`);
        
        socket.on('message', (data) => {
            console.log(`Worker ${process.pid} - Message:`, data);
            
            // Broadcast to all clients across workers
            socket.broadcast('message', {
                from: socket.id,
                data: data,
                worker: process.pid
            });
        });
        
        socket.on('join-room', (room) => {
            socket.join(room);
            socket.to(room).emit('user-joined', {
                userId: socket.id,
                room: room,
                worker: process.pid
            });
        });
    });
    
    io.listen(port, () => {
        console.log(`Worker ${process.pid} - uWebSocket.io server listening on port ${port}`);
    });
}