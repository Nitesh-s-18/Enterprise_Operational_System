import dotenv from 'dotenv';
dotenv.config();

export const env = {
  port: Number(process.env.PORT || 5050),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/agentops',
  jwtSecret: process.env.JWT_SECRET || 'agentops-dev-secret-key',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
  groqApiKey: process.env.GROQ_API_KEY || '',
  groqModel: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
  corsOrigin: process.env.CORS_ORIGIN || 'https://enterprise-operational-system.vercel.app,http://localhost:5175',
  autoSeed: process.env.AUTO_SEED === 'true',
};

export function isOriginAllowed(origin) {
  if (!origin) return true;
  const cleanOrigin = origin.replace(/\/+$/, '');
  const configured = String(env.corsOrigin || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (configured.includes('*') || configured.includes(cleanOrigin)) return true;

  // Support wildcard patterns like https://*.vercel.app or https://*.netlify.app
  for (const pattern of configured) {
    if (pattern.includes('*')) {
      const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
      if (new RegExp(`^${escaped}$`, 'i').test(cleanOrigin)) return true;
    }
  }

  if (env.nodeEnv !== 'production') {
    if (/^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$/i.test(cleanOrigin)) {
      return true;
    }
  }
  return false;
}
