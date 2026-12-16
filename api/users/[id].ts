import { createApp } from '../../server.js';

let appPromise: ReturnType<typeof createApp> | undefined;

export default async function handler(req: any, res: any) {
  try {
    appPromise ??= createApp();
    const app = await appPromise;
    return app(req, res);
  } catch (error) {
    console.error(
      'Gymflow API initialization failed:',
      error instanceof Error ? error.stack || error.message : error
    );
    if (!res.headersSent) {
      return res.status(503).json({
        error: 'El servicio de autenticación no está disponible temporalmente.',
      });
    }
  }
}
