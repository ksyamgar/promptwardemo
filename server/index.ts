import 'dotenv/config';
import { createApp } from './app';
import { getConfiguredModel, isGeminiConfigured } from './gemini';

const PORT = Number(process.env.PORT || 8080);
const app = createApp();

app.listen(PORT, '0.0.0.0', () => {
  console.log(
    `Darpan AI listening on http://0.0.0.0:${PORT} (model=${getConfiguredModel()}, configured=${isGeminiConfigured()}, rateLimit=${String(app.locals.rateLimitStoreName)})`
  );
});
