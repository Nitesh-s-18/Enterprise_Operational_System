import dotenv from 'dotenv';
dotenv.config();

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/agentops',
  jwtSecret: process.env.JWT_SECRET || 'agentops-dev-secret-key',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  autoSeed: process.env.AUTO_SEED === 'true',
};
