import { appConfig } from './config';
import { createApp } from './create-app';

async function main() {
  const config = appConfig();
  const app = await createApp();
  try {
    await app.listen(config.port, config.host);
  } catch (error) {
    await app.close();
    throw error;
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
