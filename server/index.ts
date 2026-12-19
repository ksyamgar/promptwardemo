import 'dotenv/config';
import { createApp } from './app';
import { seedDemoUserFromEnv, type UserStore } from './auth';
import { getConfiguredModel, isGeminiConfigured } from './gemini';

const PORT = Number(process.env.PORT || 8080);

async function bootstrap(): Promise<void> {
  const app = createApp();
  const userStore = app.locals.userStore as UserStore;
  const seeded = await seedDemoUserFromEnv(userStore, process.env);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Darpan AI listening on http://0.0.0.0:${PORT} (model=${getConfiguredModel()}, configured=${isGeminiConfigured()}, rateLimit=${String(app.locals.rateLimitStoreName)}, userStore=${String(app.locals.userStoreName)}, demoSeeded=${seeded})`
    );
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start Darpan AI server:', err instanceof Error ? err.message : 'unknown error');
  process.exit(1);
});
