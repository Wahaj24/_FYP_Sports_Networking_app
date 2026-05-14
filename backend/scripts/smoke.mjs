import app from "../src/app.js";

const server = app.listen(0, async () => {
  const { port } = server.address();
  try {
    const response = await fetch(`http://127.0.0.1:${port}/health`);
    if (!response.ok) {
      throw new Error(`Health check failed: ${response.status}`);
    }
    const payload = await response.json();
    console.log("Smoke test ok", payload);
  } catch (err) {
    console.error("Smoke test failed", err.message || err);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});
