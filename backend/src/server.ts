import http from "http";
import { env, missingExternalEnv } from "./config/env";
import { createApp } from "./app";
import { createSocketServer } from "./socket";

const app = createApp();
const httpServer = http.createServer(app);

createSocketServer(httpServer);

if (missingExternalEnv.length > 0) {
  console.warn(`Missing optional backend env: ${missingExternalEnv.join(", ")}`);
}

httpServer.listen(env.PORT, () => {
  console.log(`SportsMatch backend running on http://localhost:${env.PORT}`);
});
