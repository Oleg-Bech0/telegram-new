const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
  },
});

app.use(express.static('public'));

const rooms = {
  general: {
    name: 'general',
    users: {},
    messages: [],
  },
};

function formatMessage(user, text) {
  return {
    user,
    text,
    time: new Date().toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' }),
  };
}

io.on('connection', (socket) => {
  let currentRoom = 'general';
  let currentUser = 'Anonymous';

  socket.emit('rooms', Object.keys(rooms));

  socket.on('setName', (name) => {
    currentUser = name && name.trim() ? name.trim() : 'Anonymous';
    socket.emit('nameSet', currentUser);
  });

  socket.on('joinRoom', (roomName) => {
    if (!roomName) return;
    if (!rooms[roomName]) {
      rooms[roomName] = { name: roomName, users: {}, messages: [] };
      io.emit('rooms', Object.keys(rooms));
    }

    socket.leave(currentRoom);
    if (rooms[currentRoom]) delete rooms[currentRoom].users[socket.id];

    currentRoom = roomName;
    socket.join(roomName);
    rooms[currentRoom].users[socket.id] = currentUser;

    io.to(currentRoom).emit('roomUsers', {
      room: currentRoom,
      users: Object.values(rooms[currentRoom].users),
    });

    socket.emit('chatHistory', rooms[currentRoom].messages);
    socket.emit('message', formatMessage('System', `Ви приєдналися до #${currentRoom}`));
    socket.to(currentRoom).emit('message', formatMessage('System', `${currentUser} приєднався`));
  });

  socket.on('createRoom', (roomName) => {
    if (!roomName) return;
    const name = roomName.trim().replace(/\s+/g, '-').toLowerCase();
    if (!name || rooms[name]) return;
    rooms[name] = { name, users: {}, messages: [] };
    io.emit('rooms', Object.keys(rooms));
  });

  socket.on('sendMessage', (text) => {
    if (!text || !rooms[currentRoom]) return;
    const message = formatMessage(currentUser, text);
    rooms[currentRoom].messages.push(message);
    io.to(currentRoom).emit('message', message);
  });

  socket.on('disconnect', () => {
    if (rooms[currentRoom]) {
      delete rooms[currentRoom].users[socket.id];
      io.to(currentRoom).emit('roomUsers', {
        room: currentRoom,
        users: Object.values(rooms[currentRoom].users),
      });
      socket.to(currentRoom).emit('message', formatMessage('System', `${currentUser} вийшов`));
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Messenger server working on http://localhost:${PORT}`);
});
