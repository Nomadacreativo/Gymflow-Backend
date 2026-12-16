// Vercel catch-all API function. Import the Express app lazily so startup
// failures are returned as JSON and recorded with their actual stack trace.
let appPromise: Promise<any> | undefined;

export default async function handler(req: any, res: any) {
  try {
    appPromise ??= import('../server.ts').then((module) => module.createApp());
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
