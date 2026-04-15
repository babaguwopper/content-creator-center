const { startServer } = require('./app');

startServer().catch((error) => {
  console.error('[content-creator-center] Failed to start server:', error);
  process.exit(1);
});
