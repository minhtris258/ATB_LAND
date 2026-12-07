import 'dotenv/config';
import { createServer } from 'http';
import app from './src/index.js';
import { connectDatabase } from './src/config/db.js';

const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/atb_land';

if (!process.env.VERCEL) {
  const httpServer = createServer(app);

  const start = async () => {
    await connectDatabase(MONGO_URI);
    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 Server running at http://localhost:${PORT}`);
    });
  };

  start().catch((err) => {
    console.error('[ATB LAND] Lỗi khởi động server:', err.message);
    process.exit(1);
  });
}

export default app;