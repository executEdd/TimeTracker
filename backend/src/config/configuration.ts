// Configuración tipada a partir de las variables de entorno (ver .env.example).
export default () => ({
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  telegram: { botToken: process.env.TELEGRAM_BOT_TOKEN },
  gemini: {
    apiKey: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL ?? 'gemini-2.5-flash',
  },
});
