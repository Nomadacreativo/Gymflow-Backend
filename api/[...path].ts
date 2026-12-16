import { createApp } from '../server';

// Reuse one initialized Express app per warm Vercel function instance.
// All /api/* requests are forwarded to the existing Express routes.
let appPromise: ReturnType<typeof createApp> | undefined;

export default async function handler(req: any, res: any) {
  try {
    appPromise ??= createApp();
    const app = await appPromise;
    return app(req, res);
  } catch (error) {
    console.error('Gymflow API initialization failed:', error);
    if (!res.headersSent) {
      return res.status(503).json({
        error: 'El servicio de autenticación no está disponible temporalmente.',
      });
    }
  }
}
