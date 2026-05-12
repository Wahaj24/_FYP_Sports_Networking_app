require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");
const aiRoutes = require("./routes/aiRoutes");
const chatRoutes = require("./routes/chatRoutes");
const registerChatSocket = require("./socket/chatSocket");

const app = express();
const server = http.createServer(app);
const port = process.env.PORT || 4000;

const io = new Server(server, {
  cors: {
    origin: process.env.CORS_ORIGIN || "*",
    methods: ["GET", "POST"],
  },
});

app.use(cors({ origin: process.env.CORS_ORIGIN || "*" }));
app.use(express.json());

app.get("/", (_req, res) => {
  res.json({
    status: "ok",
    service: "sportsmatch-chat-backend",
    socket: "enabled",
  });
});

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "sportsmatch-chat-backend",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api", chatRoutes);
app.use("/api/ai", aiRoutes);

registerChatSocket(io);

app.use((_req, res) => {
  res.status(404).json({ error: "Route not found" });
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: "Internal server error" });
});

server.listen(port, () => {
  console.log(`SportsMatch chat backend running on http://localhost:${port}`);
});
