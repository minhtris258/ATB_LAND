import 'dotenv/config';
import { createServer } from 'http';
import app from './src/index.js';
import { connectDatabase } from './src/config/db.js';

const PORT = process.env.PORT;
const MONGO_URI = process.env.MONGO_URI ;

// Khi chạy trực tiếp (không qua Vercel), khởi tạo HTTP server và listen
if (!process.env.VERCEL) {
  const httpServer = createServer(app);

  const start = async () => {
    await connectDatabase(MONGO_URI);
    httpServer.listen(PORT, () => {
      console.log(`🚀 Server running at http://localhost:${PORT}`);
    });
  };

  start().catch((err) => {
    console.error('[ATB LAND] Lỗi khởi động server:', err.message);
    process.exit(1);
  });
}

export default app;